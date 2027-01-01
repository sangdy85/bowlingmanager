import { redirect } from "next/navigation";
import Link from "next/link";
import { DashboardShell } from "@/components/dashboard/DashboardUI";
import ClubEventForm from "@/components/club/events/ClubEventForm";
import styles from "@/components/club/club.module.css";
import { requireTeamMemberPage } from "@/lib/club-web/team-access";
import { canManage } from "@/lib/club-web/event-types";
import prisma from "@/lib/prisma";

export const metadata = { title: "일정 추가 | 볼링매니저" };

export default async function NewTeamEventPage({ params }: { params: Promise<{ teamId: string }> }) {
    const { teamId } = await params;
    const access = await requireTeamMemberPage(teamId, `/team/${teamId}/events/new`);
    if (!canManage(access.role)) redirect(`/team/${teamId}/events`);
    const team = await prisma.team.findUnique({ where: { id: teamId }, select: { bowlerHiddenEnabled: true } });
    return (
        <DashboardShell current="team">
            <div className={styles.page} style={{ maxWidth: 640 }}>
                <Link href={`/team/${teamId}/events`} className={styles.backLink}>← 일정 목록</Link>
                <h1 className={styles.title}>일정 추가</h1>
                <ClubEventForm teamId={teamId} bowlerHiddenEnabled={team?.bowlerHiddenEnabled ?? false} />
            </div>
        </DashboardShell>
    );
}
