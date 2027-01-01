import { DashboardShell } from "@/components/dashboard/DashboardUI";
import ClubNav from "@/components/club/ClubNav";
import SeasonRankingView from "@/components/club/season/SeasonRankingView";
import styles from "@/components/club/club.module.css";
import { requireTeamMemberPage } from "@/lib/club-web/team-access";

export const metadata = { title: "시즌 순위 | 볼링매니저" };

export default async function TeamSeasonPage({ params, searchParams }: {
    params: Promise<{ teamId: string }>; searchParams: Promise<{ seasonId?: string }>;
}) {
    const { teamId } = await params;
    const { seasonId } = await searchParams;
    const access = await requireTeamMemberPage(teamId, `/team/${teamId}/season`);
    return (
        <DashboardShell current="team">
            <div className={styles.page}>
                <header>
                    <p className={styles.eyebrow}>{access.teamName}</p>
                    <h1 className={styles.title}>시즌 순위</h1>
                </header>
                <ClubNav teamId={teamId} current="season" manager={access.role !== "MEMBER"} />
                <SeasonRankingView teamId={teamId} teamName={access.teamName} manager={access.role !== "MEMBER"} initialSeasonId={seasonId} />
            </div>
        </DashboardShell>
    );
}
