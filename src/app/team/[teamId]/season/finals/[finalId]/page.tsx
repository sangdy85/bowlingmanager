import Link from "next/link";
import { DashboardShell } from "@/components/dashboard/DashboardUI";
import ClubNav from "@/components/club/ClubNav";
import { SeasonFinalView } from "@/components/club/season/SeasonFinals";
import styles from "@/components/club/club.module.css";
import { requireTeamMemberPage } from "@/lib/club-web/team-access";

export const metadata = { title: "최종전 진행 | 볼링매니저" };

export default async function SeasonFinalPage({ params }: { params: Promise<{ teamId: string; finalId: string }> }) {
    const { teamId, finalId } = await params;
    const access = await requireTeamMemberPage(teamId, `/team/${teamId}/season/finals/${finalId}`);
    return (
        <DashboardShell current="team">
            <div className={styles.page} style={{ maxWidth: 760 }}>
                <ClubNav teamId={teamId} current="season" manager={access.role !== "MEMBER"} />
                <Link href={`/team/${teamId}/season/finals`} className={styles.backLink}>← 최종전 목록</Link>
                <SeasonFinalView teamId={teamId} finalId={finalId} />
            </div>
        </DashboardShell>
    );
}
