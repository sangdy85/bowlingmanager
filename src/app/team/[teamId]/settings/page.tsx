import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/DashboardUI";
import ClubNav from "@/components/club/ClubNav";
import TeamSettings from "@/components/club/settings/TeamSettings";
import styles from "@/components/club/club.module.css";
import { requireTeamMemberPage } from "@/lib/club-web/team-access";

export const metadata = { title: "운영 설정 | 볼링매니저" };

export default async function TeamSettingsPage({ params, searchParams }: {
    params: Promise<{ teamId: string }>; searchParams: Promise<{ seasonId?: string }>;
}) {
    const { teamId } = await params;
    const { seasonId } = await searchParams;
    const access = await requireTeamMemberPage(teamId, `/team/${teamId}/settings`);
    if (access.role === "MEMBER") redirect(`/team/${teamId}`);
    return (
        <DashboardShell current="team">
            <div className={styles.page} style={{ maxWidth: 760 }}>
                <header>
                    <p className={styles.eyebrow}>{access.teamName}</p>
                    <h1 className={styles.title}>운영 설정</h1>
                </header>
                <ClubNav teamId={teamId} current="settings" manager />
                <TeamSettings teamId={teamId} initialSeasonId={seasonId} />
            </div>
        </DashboardShell>
    );
}
