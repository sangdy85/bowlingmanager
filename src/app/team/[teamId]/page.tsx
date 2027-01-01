import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import Link from "next/link";
import { redirect } from "next/navigation";
import YearSelector from "@/components/YearSelector";
import CopyButton from "@/components/CopyButton";
import KakaoShareButton from "@/components/share/KakaoShareButton";
import { toSiteUrl } from "@/lib/site-url";
import LeaveTeamButton from "@/components/LeaveTeamButton";
import { leaveTeam } from "@/app/actions/team";
import TeamBoardSection from "@/components/board/TeamBoardSection";
import { getRecentPosts } from "@/app/actions/board";
import TeamStatsContainer from "@/components/TeamStatsContainer";

import TeamMemberManager from "@/components/TeamMemberManager";
import TeamGuestManager from "@/components/TeamGuestManager";
import styles from "./TeamDetail.module.css";
import { DashboardShell } from "@/components/dashboard/DashboardUI";
import { getRegularAttendanceStarts, teamActivityDateKey } from "@/lib/team-records";
import ClubNav from "@/components/club/ClubNav";
import UpcomingEventCard from "@/components/club/events/UpcomingEventCard";
import PushToggleCard from "@/components/notifications/PushToggleCard";

interface TeamPageProps {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
    params: Promise<{ teamId: string }>;
}

export default async function TeamDetailPage({ searchParams, params }: TeamPageProps) {
    const session = await auth();
    if (!session?.user?.id) {
        redirect("/login");
    }

    const { teamId } = await params;
    const isSuperAdmin = session.user.role === "SUPER_ADMIN";

    // Verify user membership in this specific team (or bypass if SUPER_ADMIN)
    const teamRaw = await prisma.team.findFirst({
        where: isSuperAdmin
            ? { id: teamId }
            : {
                id: teamId,
                members: { some: { userId: session.user.id } }
              },
        include: {
            members: {
                include: { user: true },
                orderBy: { joinedAt: 'asc' }
            },
            User: true // Relation name is User
        }
    });

    if (!teamRaw) {
        redirect("/team"); // Redirect to team selection if not a member or team doesn't exist
    }

    // Map User relation to managers property for compatibility
    const team = {
        ...teamRaw,
        managers: teamRaw.User
    };

    const resolvedSearchParams = await searchParams;
    const currentYear = resolvedSearchParams.year
        ? parseInt(resolvedSearchParams.year as string)
        : Number(teamActivityDateKey(new Date()).slice(0, 4));

    // available years logic
    const allTeamScores = await prisma.score.findMany({
        where: { teamId: teamId },
        select: { gameDate: true, userId: true, gameType: true }
    });
    const distinctYears = Array.from(new Set(allTeamScores.map(s => Number(teamActivityDateKey(s.gameDate).slice(0, 4)))));
    const regularAttendanceStarts = [...getRegularAttendanceStarts(allTeamScores)];

    // Team Stats Logic
    const startOfYear = new Date(`${currentYear}-01-01T00:00:00+09:00`);
    const endOfYear = new Date(`${currentYear}-12-31T23:59:59.999+09:00`);

    const scoresRaw = await prisma.score.findMany({
        where: {
            teamId: teamId,
            gameDate: {
                gte: startOfYear,
                lte: endOfYear
            }
        },
        orderBy: {
            gameDate: 'desc'
        },
        include: {
            User: true
        }
    });

    // Map User to user for component compatibility
    const scores = scoresRaw.map(s => ({
        ...s,
        user: s.User
    }));

    // Fetch guest names for management (distinct guestNames where userId is null)
    const guestScores = await prisma.score.findMany({
        where: {
            teamId: teamId,
            userId: null,
            NOT: {
                guestName: null
            }
        },
        distinct: ['guestName'],
        select: {
            guestName: true
        }
    });
    const guestNames = guestScores
        .map(s => s.guestName!)
        .filter(Boolean)
        .sort((a, b) => a.localeCompare(b, 'ko'));

    // Sort members alphabetically for management/stats
    const sortedMembers = [...team.members].sort((a, b) => {
        const nameA = a.alias || a.user.name;
        const nameB = b.alias || b.user.name;
        return nameA.localeCompare(nameB, 'ko');
    });

    // Fetch recent posts for the board
    const recentPosts = await getRecentPosts(teamId);

    const isOwner = team.ownerId === session.user.id;
    const isManager = team.managers.some(m => m.id === session.user.id);
    const isManageMode = resolvedSearchParams.view === 'manage';
    const manageTab = resolvedSearchParams.tab || 'members'; // 'members' or 'guests'

    return (
        <DashboardShell current="team">
        <div className={styles.page}>
            <header className={styles.hero}>
                <div className={styles.heroMain}>
                    <h1 className={styles.title}>{team.name} 팀 관리</h1>
                    <div className={styles.codeRow}>
                        <span>초대 코드: <code className={styles.code}>{team.code}</code></span>
                        <CopyButton text={team.code} />
                        <KakaoShareButton
                            label="카카오톡으로 초대"
                            title={`${team.name} 동호회에 초대합니다`}
                            description="BowlingManager에서 정모 일정, 점수 기록, 시즌 순위를 함께 확인하세요."
                            url={toSiteUrl(`/invite/team/${encodeURIComponent(team.code)}`)}
                            buttonTitle="동호회 가입하기"
                        />
                    </div>
                </div>

                <div className={styles.actions}>
                    <Link
                        href={isSuperAdmin ? "/admin/teams" : "/team"}
                        className={`btn btn-secondary ${styles.actionButton}`}
                    >
                        ← 팀 목록
                    </Link>
                    {(isOwner || isManager) && (
                        <>
                            <Link
                                href={`/score/add?teamId=${teamId}`}
                                className={`btn btn-primary ${styles.actionButton}`}
                            >
                                점수 기록하기
                            </Link>
                            <Link
                                href={isManageMode ? `/team/${teamId}` : `/team/${teamId}?view=manage`}
                                className={`btn btn-secondary ${styles.actionButton}`}
                            >
                                {isManageMode ? '대시보드' : '팀원 관리'}
                            </Link>
                        </>
                    )}
                    <LeaveTeamButton onLeave={leaveTeam.bind(null, teamId)} />
                </div>
            </header>

            <div style={{ marginBottom: '1rem' }}>
                <ClubNav teamId={teamId} current="home" manager={isManager || team.ownerId === session.user.id} />
            </div>

            {(teamRaw.notice || teamRaw.description) && !isManageMode && (
                <div className="card" style={{ marginBottom: '1rem', padding: '1rem 1.1rem', whiteSpace: 'pre-wrap' }}>
                    {teamRaw.notice && <p style={{ margin: 0, fontWeight: 700 }}>📢 공지 · {teamRaw.notice}</p>}
                    {teamRaw.description && <p style={{ margin: teamRaw.notice ? '0.5rem 0 0' : 0, color: 'var(--muted-foreground)' }}>{teamRaw.description}</p>}
                </div>
            )}

            {isManageMode ? (
                <div className={styles.manageContent}>
                    <div className={styles.manageTabs}>
                        <Link
                            href={`/team/${teamId}?view=manage&tab=members`}
                            className={`btn ${styles.tab} ${manageTab === 'members' ? 'btn-primary' : 'btn-secondary'}`}
                        >
                            팀원 목록
                        </Link>
                        <Link
                            href={`/team/${teamId}?view=manage&tab=guests`}
                            className={`btn ${styles.tab} ${manageTab === 'guests' ? 'btn-primary' : 'btn-secondary'}`}
                        >
                            기록 관리 (비회원/탈퇴)
                        </Link>
                    </div>

                    {manageTab === 'members' ? (
                        <TeamMemberManager
                            teamId={teamId}
                            members={sortedMembers.map(m => ({
                                id: m.userId,
                                name: m.alias || m.user.name,
                                email: m.user.email,
                                alias: m.alias
                            }))}
                            managers={team.managers}
                            ownerId={team.ownerId}
                            currentUserId={session.user.id}
                        />
                    ) : (
                        <TeamGuestManager
                            teamId={teamId}
                            guests={guestNames}
                            ownerId={team.ownerId}
                            currentUserId={session.user.id}
                            members={sortedMembers.map(m => ({
                                id: m.userId,
                                name: m.alias || m.user.name, // Display name
                                realName: m.user.name, // Original name for matching
                                email: m.user.email,
                                alias: m.alias
                            }))}
                            managers={team.managers}
                        />
                    )}
                </div>
            ) : (
                <>
                    {!isSuperAdmin || team.members.some(m => m.userId === session.user.id) ? (
                        <>
                            <UpcomingEventCard teamId={teamId} />
                            <PushToggleCard compact />
                        </>
                    ) : null}

                    {/* Team Board Section */}
                    <TeamBoardSection teamId={teamId} recentPosts={recentPosts} />

                    <YearSelector currentYear={currentYear} activeYears={distinctYears} />

                    <TeamStatsContainer
                        scores={scores}
                        regularAttendanceStarts={regularAttendanceStarts}
                        ownerId={team.ownerId}
                        managerIds={team.managers.map(m => m.id)}
                        teamName={team.name}
                        currentYear={currentYear}
                        isOwner={isOwner}
                        isManager={isManager}
                        teamId={teamId}
                        members={sortedMembers.map(m => ({ id: m.userId, name: m.alias || m.user.name }))}
                    />
                </>
            )}
        </div>
        </DashboardShell>
    );
}
