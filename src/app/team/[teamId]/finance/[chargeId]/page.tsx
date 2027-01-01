import Link from "next/link";
import { DashboardShell } from "@/components/dashboard/DashboardUI";
import ClubNav from "@/components/club/ClubNav";
import ChargeDetail from "@/components/club/finance/ChargeDetail";
import styles from "@/components/club/club.module.css";
import { requireTeamMemberPage } from "@/lib/club-web/team-access";

export const metadata = { title: "회비 상세 | 볼링매니저" };

export default async function TeamChargePage({ params }: { params: Promise<{ teamId: string; chargeId: string }> }) {
    const { teamId, chargeId } = await params;
    const access = await requireTeamMemberPage(teamId, `/team/${teamId}/finance/${chargeId}`);
    return (
        <DashboardShell current="team">
            <div className={styles.page} style={{ maxWidth: 760 }}>
                <ClubNav teamId={teamId} current="finance" manager={access.role !== "MEMBER"} />
                <Link href={`/team/${teamId}/finance`} className={styles.backLink}>← 회비 목록</Link>
                <ChargeDetail teamId={teamId} chargeId={chargeId} />
            </div>
        </DashboardShell>
    );
}
