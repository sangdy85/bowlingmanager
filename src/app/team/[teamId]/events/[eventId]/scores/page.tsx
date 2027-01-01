import Link from "next/link";
import { DashboardShell } from "@/components/dashboard/DashboardUI";
import ClubNav from "@/components/club/ClubNav";
import CompetitionScoreEntry from "@/components/club/events/CompetitionScoreEntry";
import styles from "@/components/club/club.module.css";
import { requireTeamMemberPage } from "@/lib/club-web/team-access";

export const metadata = { title: "경기 점수 입력 | 볼링매니저" };

export default async function CompetitionScoresPage({ params }: { params: Promise<{ teamId: string; eventId: string }> }) {
    const { teamId, eventId } = await params;
    const access = await requireTeamMemberPage(teamId, `/team/${teamId}/events/${eventId}/scores`);
    return (
        <DashboardShell current="team">
            <div className={styles.page} style={{ maxWidth: 860 }}>
                <ClubNav teamId={teamId} current="events" manager={access.role !== "MEMBER"} />
                <Link href={`/team/${teamId}/events/${eventId}`} className={styles.backLink}>← 일정 상세</Link>
                <CompetitionScoreEntry teamId={teamId} eventId={eventId} />
            </div>
        </DashboardShell>
    );
}
