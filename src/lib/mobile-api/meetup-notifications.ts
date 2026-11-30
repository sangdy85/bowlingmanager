import { Prisma, PrismaClient } from "@prisma/client";

import prisma from "@/lib/prisma";
import {
    enqueueMobileNotifications,
    MOBILE_NOTIFICATION_TYPES,
    type NotificationInput,
} from "@/lib/mobile-api/notifications";

type DbClient = Prisma.TransactionClient | PrismaClient;

const HOUR_MS = 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * HOUR_MS;

/** The reminder opens this long before the meetup starts. */
export const ATTENDANCE_REMINDER_LEAD_MS = 24 * HOUR_MS;
/** No reminder this close to the start; the club already knows who is coming. */
export const ATTENDANCE_REMINDER_CUTOFF_MS = 1 * HOUR_MS;
/** Reminders wait until morning instead of waking members at night (KST hours). */
export const ATTENDANCE_REMINDER_QUIET_HOURS = { start: 22, end: 9 } as const;

export type AttendanceReminderEvent = {
    id: string;
    teamId: string;
    title: string;
    eventDate: Date;
    eventTime: string;
    location: string;
    attendanceEnabled: boolean;
    laneDrawStatus: string;
    competitionEnabled: boolean;
    competitionType: string | null;
    competitionStatus: string;
    team: { isActive: boolean; members: Array<{ id: string; userId: string; blindAt: Date | null }> };
    attendances: Array<{ memberId: string | null; status: string }>;
};

/** Start of the meetup as an instant. eventDate is stored as KST midnight and eventTime as "HH:mm" (KST). */
export function meetupStartAt(eventDate: Date, eventTime: string): Date | null {
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(eventTime)) return null;
    const dateKey = kstDateKey(eventDate);
    const start = new Date(`${dateKey}T${eventTime}:00+09:00`);
    return Number.isNaN(start.getTime()) ? null : start;
}

export function isAttendanceQuietHour(now: Date) {
    const hour = new Date(now.getTime() + KST_OFFSET_MS).getUTCHours();
    return hour >= ATTENDANCE_REMINDER_QUIET_HOURS.start || hour < ATTENDANCE_REMINDER_QUIET_HOURS.end;
}

/** Whether members can still change their own attendance for this meetup. */
export function attendanceStillOpen(event: Pick<AttendanceReminderEvent,
    "attendanceEnabled" | "laneDrawStatus" | "competitionEnabled" | "competitionType" | "competitionStatus">) {
    if (!event.attendanceEnabled || event.laneDrawStatus !== "NOT_STARTED") return false;
    if (event.competitionEnabled && (event.competitionType === "TEAM" || event.competitionType === "EVENT")) {
        return event.competitionStatus === "ATTENDANCE_OPEN";
    }
    return true;
}

export function attendanceReminderInputs(events: readonly AttendanceReminderEvent[], now = new Date()): NotificationInput[] {
    if (isAttendanceQuietHour(now)) return [];
    return events.flatMap((event) => {
        if (!event.team.isActive || !attendanceStillOpen(event)) return [];
        const start = meetupStartAt(event.eventDate, event.eventTime);
        if (!start) return [];
        const untilStart = start.getTime() - now.getTime();
        if (untilStart > ATTENDANCE_REMINDER_LEAD_MS || untilStart <= ATTENDANCE_REMINDER_CUTOFF_MS) return [];
        const answered = new Set(event.attendances
            .filter((item) => item.memberId && item.status !== "UNANSWERED")
            .map((item) => item.memberId));
        const dateKey = kstDateKey(event.eventDate);
        const dayLabel = dateKey === kstDateKey(now) ? "오늘" : "내일";
        const recipients = new Map<string, NotificationInput>();
        for (const member of event.team.members) {
            if (member.blindAt || answered.has(member.id) || recipients.has(member.userId)) continue;
            recipients.set(member.userId, {
                userId: member.userId,
                dedupeKey: `attendance-reminder:${event.id}:${dateKey}:${member.userId}`,
                type: MOBILE_NOTIFICATION_TYPES.attendanceReminder,
                title: `${dayLabel} 모임 참석 여부를 알려주세요`,
                body: attendanceReminderBody(event, dateKey),
                teamId: event.teamId,
                eventId: event.id,
                target: "EVENT_DETAIL",
            });
        }
        return [...recipients.values()];
    });
}

export function attendanceReminderBody(event: Pick<AttendanceReminderEvent, "title" | "eventTime" | "location">, dateKey: string) {
    const [, month, day] = dateKey.split("-").map(Number);
    const place = event.location.trim();
    return `${event.title} · ${month}월 ${day}일 ${event.eventTime}${place ? ` · ${place}` : ""}`;
}

/**
 * Scheduled generator: members who have not answered a meetup that starts within the next 24 hours.
 * Each member gets one reminder per meetup date; FCM delivery stays with the delivery worker.
 */
export async function generateAttendanceReminderNotifications(now = new Date()) {
    // eventDate is KST midnight, so a two-day window always covers every start within the next 24 hours.
    const events = await prisma.teamEvent.findMany({
        where: {
            attendanceEnabled: true,
            laneDrawStatus: "NOT_STARTED",
            eventDate: { gte: new Date(now.getTime() - 24 * HOUR_MS), lte: new Date(now.getTime() + 48 * HOUR_MS) },
            team: { isActive: true },
        },
        orderBy: [{ eventDate: "asc" }, { eventTime: "asc" }],
        take: 500,
        select: {
            id: true, teamId: true, title: true, eventDate: true, eventTime: true, location: true,
            attendanceEnabled: true, laneDrawStatus: true,
            competitionEnabled: true, competitionType: true, competitionStatus: true,
            team: { select: { isActive: true, members: { select: { id: true, userId: true, blindAt: true } } } },
            attendances: { where: { memberId: { not: null } }, select: { memberId: true, status: true } },
        },
    });
    const inputs = attendanceReminderInputs(events, now);
    if (inputs.length > 0) {
        await prisma.$transaction(async (tx) => enqueueMobileNotifications(tx, inputs));
    }
    return { scannedEvents: events.length, eligibleMembers: inputs.length };
}

export type CompetitionResultEvent = {
    id: string;
    teamId: string;
    title: string;
    competitionMode: string | null;
    seasonPublicationRevision: number;
};

export function competitionResultInputs(event: CompetitionResultEvent, userIds: readonly string[]): NotificationInput[] {
    const body = event.competitionMode === "OFFICIAL"
        ? `${event.title} · 내 순위와 시즌 포인트를 확인해 보세요.`
        : `${event.title} · 내 순위를 확인해 보세요.`;
    return [...new Set(userIds)].map((userId) => ({
        userId,
        // A reopened and re-published result increments the revision, so members hear about the corrected result.
        dedupeKey: `competition-results:${event.id}:${event.seasonPublicationRevision}:${userId}`,
        type: MOBILE_NOTIFICATION_TYPES.competitionResultsPublished,
        title: "경기 결과와 순위가 발표되었습니다",
        body,
        teamId: event.teamId,
        eventId: event.id,
        target: "COMPETITION_RESULT" as const,
    }));
}

/** Adds "results are posted" notifications for every attending member to the publishing transaction. */
export async function enqueueCompetitionResultNotifications(tx: DbClient, event: CompetitionResultEvent) {
    const database = tx as DbClient & { teamEventAttendance?: Prisma.TransactionClient["teamEventAttendance"] };
    // Isolated service-test fakes do not implement attendance lookups.
    if (typeof database.teamEventAttendance?.findMany !== "function") return;
    const attendances = await database.teamEventAttendance.findMany({
        where: { eventId: event.id, status: "ATTENDING", memberId: { not: null } },
        select: { member: { select: { userId: true } } },
    });
    const userIds = attendances.flatMap((item) => item.member ? [item.member.userId] : []);
    if (userIds.length === 0) return;
    await enqueueMobileNotifications(tx, competitionResultInputs(event, userIds));
}

function kstDateKey(value: Date) {
    return new Date(value.getTime() + KST_OFFSET_MS).toISOString().slice(0, 10);
}
