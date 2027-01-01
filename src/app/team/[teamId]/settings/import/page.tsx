import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/DashboardUI";
import ClubNav from "@/components/club/ClubNav";
import LegacyImport from "@/components/club/settings/LegacyImport";
import styles from "@/components/club/club.module.css";
import { requireTeamMemberPage } from "@/lib/club-web/team-access";

export const metadata = { title: "과거 기록 가져오기 | 볼링매니저" };

export default async function LegacyImportPage({ params, searchParams }: {
    params: Promise<{ teamId: string }>; searchParams: Promise<{ seasonId?: string }>;
}) {
    const { teamId } = await params;
    const { seasonId } = await searchParams;
    const access = await requireTeamMemberPage(teamId, `/team/${teamId}/settings/import`);
    if (access.role === "MEMBER") redirect(`/team/${teamId}`);
    return (
        <DashboardShell current="team">
            <div className={styles.page} style={{ maxWidth: 760 }}>
                <ClubNav teamId={teamId} current="settings" manager />
                <LegacyImport teamId={teamId} seasonId={seasonId} />
            </div>
        </DashboardShell>
    );
}
