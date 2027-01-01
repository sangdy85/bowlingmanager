import { DashboardShell } from "@/components/dashboard/DashboardUI";
import ClubNav from "@/components/club/ClubNav";
import FinanceOverview from "@/components/club/finance/FinanceOverview";
import styles from "@/components/club/club.module.css";
import { requireTeamMemberPage } from "@/lib/club-web/team-access";

export const metadata = { title: "회비 | 볼링매니저" };

export default async function TeamFinancePage({ params }: { params: Promise<{ teamId: string }> }) {
    const { teamId } = await params;
    const access = await requireTeamMemberPage(teamId, `/team/${teamId}/finance`);
    return (
        <DashboardShell current="team">
            <div className={styles.page} style={{ maxWidth: 760 }}>
                <header>
                    <p className={styles.eyebrow}>{access.teamName}</p>
                    <h1 className={styles.title}>회비 · 정산</h1>
                </header>
                <ClubNav teamId={teamId} current="finance" manager={access.role !== "MEMBER"} />
                <FinanceOverview teamId={teamId} />
            </div>
        </DashboardShell>
    );
}
