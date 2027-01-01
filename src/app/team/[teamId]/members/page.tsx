import { DashboardShell } from "@/components/dashboard/DashboardUI";
import ClubNav from "@/components/club/ClubNav";
import ClubMembers from "@/components/club/members/ClubMembers";
import ClubActivities from "@/components/club/members/ClubActivities";
import styles from "@/components/club/club.module.css";
import { requireTeamMemberPage } from "@/lib/club-web/team-access";
import prisma from "@/lib/prisma";

export const metadata = { title: "회원 · 기록 | 볼링매니저" };

export default async function TeamMembersPage({ params }: { params: Promise<{ teamId: string }> }) {
    const { teamId } = await params;
    const access = await requireTeamMemberPage(teamId, `/team/${teamId}/members`);
    const me = await prisma.teamMember.findFirst({ where: { teamId, userId: access.userId }, select: { id: true } });
    const manager = access.role !== "MEMBER";
    return (
        <DashboardShell current="team">
            <div className={styles.page} style={{ maxWidth: 760 }}>
                <header>
                    <p className={styles.eyebrow}>{access.teamName}</p>
                    <h1 className={styles.title}>회원 · 기록</h1>
                </header>
                <ClubNav teamId={teamId} current="members" manager={manager} />
                <ClubMembers teamId={teamId} myRole={access.role} myMemberId={me?.id ?? null} />
                <ClubActivities teamId={teamId} manager={manager} />
            </div>
        </DashboardShell>
    );
}
