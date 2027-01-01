import Link from "next/link";
import { DashboardShell } from "@/components/dashboard/DashboardUI";
import ClubNav from "@/components/club/ClubNav";
import ClubEventDetail from "@/components/club/events/ClubEventDetail";
import styles from "@/components/club/club.module.css";
import { requireTeamMemberPage } from "@/lib/club-web/team-access";

export const metadata = { title: "일정 상세 | 볼링매니저" };

export default async function TeamEventDetailPage({ params }: { params: Promise<{ teamId: string; eventId: string }> }) {
    const { teamId, eventId } = await params;
    const access = await requireTeamMemberPage(teamId, `/team/${teamId}/events/${eventId}`);
    return (
        <DashboardShell current="team">
            <div className={styles.page} style={{ maxWidth: 760 }}>
                <ClubNav teamId={teamId} current="events" manager={access.role !== "MEMBER"} />
                <Link href={`/team/${teamId}/events`} className={styles.backLink}>← 일정 목록</Link>
                <ClubEventDetail teamId={teamId} eventId={eventId} />
            </div>
        </DashboardShell>
    );
}
