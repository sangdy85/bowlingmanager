import Link from "next/link";
import { redirect } from "next/navigation";
import { DashboardShell } from "@/components/dashboard/DashboardUI";
import PaymentAccountsForm from "@/components/club/finance/PaymentAccountsForm";
import styles from "@/components/club/club.module.css";
import { requireTeamMemberPage } from "@/lib/club-web/team-access";
import { canManage } from "@/lib/club-web/event-types";

export const metadata = { title: "입금 계좌 설정 | 볼링매니저" };

export default async function Page({ params }: { params: Promise<{ teamId: string }> }) {
    const { teamId } = await params;
    const access = await requireTeamMemberPage(teamId, `/team/${teamId}/finance/accounts`);
    if (!canManage(access.role)) redirect(`/team/${teamId}/finance`);
    return (
        <DashboardShell current="team">
            <div className={styles.page} style={{ maxWidth: 640 }}>
                <Link href={`/team/${teamId}/finance`} className={styles.backLink}>← 회비 목록</Link>
                <h1 className={styles.title}>입금 계좌 설정</h1>
                <PaymentAccountsForm teamId={teamId} />
            </div>
        </DashboardShell>
    );
}
