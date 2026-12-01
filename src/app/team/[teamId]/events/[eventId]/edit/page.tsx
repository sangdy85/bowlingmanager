import { redirect } from "next/navigation";
import Link from "next/link";
import { DashboardShell } from "@/components/dashboard/DashboardUI";
import ClubEventForm from "@/components/club/events/ClubEventForm";
import styles from "@/components/club/club.module.css";
import { requireTeamMemberPage } from "@/lib/club-web/team-access";
import { canManage } from "@/lib/club-web/event-types";

export const metadata = { title: "일정 수정 | 볼링매니저" };

export default async function EditTeamEventPage({ params }: { params: Promise<{ teamId: string; eventId: string }> }) {
    const { teamId, eventId } = await params;
    const access = await requireTeamMemberPage(teamId, `/team/${teamId}/events/${eventId}/edit`);
    if (!canManage(access.role)) redirect(`/team/${teamId}/events/${eventId}`);
    return (
        <DashboardShell current="team">
            <div className={styles.page} style={{ maxWidth: 640 }}>
                <Link href={`/team/${teamId}/events/${eventId}`} className={styles.backLink}>← 일정 상세</Link>
                <h1 className={styles.title}>일정 수정</h1>
                <ClubEventForm teamId={teamId} eventId={eventId} />
            </div>
        </DashboardShell>
    );
}
