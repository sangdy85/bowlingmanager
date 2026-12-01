import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/DashboardUI";
import ChargeForm from "@/components/club/finance/ChargeForm";
import styles from "@/components/club/club.module.css";
import { requireTeamMemberPage } from "@/lib/club-web/team-access";
import { canManage } from "@/lib/club-web/event-types";

export const metadata = { title: "회비 수정 | 볼링매니저" };

export default async function Page({ params }: { params: Promise<{ teamId: string; chargeId: string }> }) {
    const { teamId, chargeId } = await params;
    const access = await requireTeamMemberPage(teamId, `/team/${teamId}/finance/${chargeId}/edit`);
    if (!canManage(access.role)) redirect(`/team/${teamId}/finance`);
    return (
        <DashboardShell current="team">
            <div className={styles.page} style={{ maxWidth: 640 }}>
                <Link href={`/team/${teamId}/finance/${chargeId}`} className={styles.backLink}>← 회비 상세</Link>
                <h1 className={styles.title}>회비 수정</h1>
                <ChargeForm teamId={teamId} chargeId={chargeId} />
            </div>
        </DashboardShell>
    );
}
