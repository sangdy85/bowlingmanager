import Link from "next/link";
import { DashboardShell } from "@/components/dashboard/DashboardUI";
import ClubNav from "@/components/club/ClubNav";
import { SeasonFinalsList } from "@/components/club/season/SeasonFinals";
import styles from "@/components/club/club.module.css";
import { requireTeamMemberPage } from "@/lib/club-web/team-access";

export const metadata = { title: "시즌 최종전 | 볼링매니저" };

export default async function SeasonFinalsPage({ params }: { params: Promise<{ teamId: string }> }) {
    const { teamId } = await params;
    const access = await requireTeamMemberPage(teamId, `/team/${teamId}/season/finals`);
    return (
        <DashboardShell current="team">
            <div className={styles.page} style={{ maxWidth: 760 }}>
                <ClubNav teamId={teamId} current="season" manager={access.role !== "MEMBER"} />
                <Link href={`/team/${teamId}/season`} className={styles.backLink}>← 시즌 순위</Link>
                <h1 className={styles.title}>시즌 최종전</h1>
                <SeasonFinalsList teamId={teamId} />
            </div>
        </DashboardShell>
    );
}
