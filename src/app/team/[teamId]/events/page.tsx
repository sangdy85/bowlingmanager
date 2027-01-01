import { DashboardShell } from "@/components/dashboard/DashboardUI";
import ClubNav from "@/components/club/ClubNav";
import ClubEventList from "@/components/club/events/ClubEventList";
import styles from "@/components/club/club.module.css";
import { requireTeamMemberPage } from "@/lib/club-web/team-access";
import { canManage } from "@/lib/club-web/event-types";
import Link from "next/link";

export const metadata = { title: "일정 | 볼링매니저" };

export default async function TeamEventsPage({ params }: { params: Promise<{ teamId: string }> }) {
    const { teamId } = await params;
    const access = await requireTeamMemberPage(teamId, `/team/${teamId}/events`);
    return (
        <DashboardShell current="team">
            <div className={styles.page}>
                <header className={styles.header}>
                    <div>
                        <p className={styles.eyebrow}>{access.teamName}</p>
                        <h1 className={styles.title}>일정 · 참석</h1>
                    </div>
                    {canManage(access.role) && (
                        <Link href={`/team/${teamId}/events/new`} className={`${styles.button} ${styles.buttonPrimary}`}>+ 일정 추가</Link>
                    )}
                </header>
                <ClubNav teamId={teamId} current="events" manager={access.role !== "MEMBER"} />
                <ClubEventList teamId={teamId} />
            </div>
        </DashboardShell>
    );
}
