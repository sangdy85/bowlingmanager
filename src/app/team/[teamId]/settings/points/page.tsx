import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/DashboardUI";
import ClubNav from "@/components/club/ClubNav";
import SeasonPointsManager from "@/components/club/settings/SeasonPointsManager";
import styles from "@/components/club/club.module.css";
import { requireTeamMemberPage } from "@/lib/club-web/team-access";

export const metadata = { title: "시즌 포인트 조정 | 볼링매니저" };

export default async function SeasonPointsPage({ params, searchParams }: {
    params: Promise<{ teamId: string }>; searchParams: Promise<{ seasonId?: string }>;
}) {
    const { teamId } = await params;
    const { seasonId } = await searchParams;
    const access = await requireTeamMemberPage(teamId, `/team/${teamId}/settings/points`);
    if (access.role === "MEMBER") redirect(`/team/${teamId}`);
    return (
        <DashboardShell current="team">
            <div className={styles.page} style={{ maxWidth: 760 }}>
                <ClubNav teamId={teamId} current="settings" manager />
                <SeasonPointsManager teamId={teamId} seasonId={seasonId} />
            </div>
        </DashboardShell>
    );
}
