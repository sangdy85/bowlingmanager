import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";
import { Prisma, PrismaClient } from "@prisma/client";
import webpush from "web-push";

import prisma from "@/lib/prisma";

export const MOBILE_NOTIFICATION_TYPES = {
    laneDrawOpened: "LANE_DRAW_OPENED",
    laneAssigned: "LANE_ASSIGNED",
    individualGroupReady: "INDIVIDUAL_GROUP_READY",
    teamCaptainSelected: "TEAM_CAPTAIN_SELECTED",
    teamDraftTurn: "TEAM_DRAFT_TURN",
    teamMemberSelected: "TEAM_MEMBER_SELECTED",
    eventVotingOpened: "EVENT_VOTING_OPENED",
    eventVoteReminder: "EVENT_VOTE_REMINDER",
    financeDueReminder: "FINANCE_DUE_REMINDER",
    attendanceReminder: "ATTENDANCE_REMINDER",
    competitionResultsPublished: "COMPETITION_RESULTS_PUBLISHED",
} as const;

export type MobileNotificationType = typeof MOBILE_NOTIFICATION_TYPES[keyof typeof MOBILE_NOTIFICATION_TYPES];
export type MobileNotificationTarget =
    | "LANE_DRAW"
    | "EVENT_DETAIL"
    | "INDIVIDUAL_GROUP"
    | "TEAM_DRAFT"
    | "TEAM_DETAIL"
    | "EVENT_VOTING"
    | "COMPETITION_RESULT"
    | "FINANCE_CHARGE";

type DbClient = Prisma.TransactionClient | PrismaClient;
export type NotificationInput = {
    userId: string;
    dedupeKey: string;
    type: MobileNotificationType;
    title: string;
    body: string;
    teamId: string;
    eventId?: string | null;
    chargeId?: string | null;
    target: MobileNotificationTarget;
};

export class MobileNotificationError extends Error {
    constructor(public code: string, message: string, public status: number) {
        super(message);
    }
}

export async function registerMobilePushDevice(userId: string, value: unknown) {
    const input = asRecord(value);
    const platform = input.platform;
    const token = platform === "WEB" ? normalizeWebPushToken(input.token) : typeof input.token === "string" ? input.token.trim() : "";
    if (token.length < 20 || token.length > 4096 || !isMobilePushPlatform(platform)) {
        throw new MobileNotificationError("INVALID_DEVICE", "기기 알림 정보를 확인해주세요.", 400);
    }
    for (let attempt = 0; attempt < 3; attempt += 1) {
        const existing = await prisma.mobilePushDevice.findUnique({
            where: { token },
            select: { id: true, userId: true, enabled: true, revokedAt: true },
        });
        const now = new Date();
        if (!existing) {
            try {
                return await prisma.mobilePushDevice.create({
                    data: { userId, token, platform, lastSeenAt: now },
                    select: { id: true, platform: true, enabled: true, lastSeenAt: true },
                });
            } catch (error) {
                if (isUniqueConstraintError(error)) continue;
                throw error;
            }
        }
        if (existing.userId === userId) {
            const updated = await prisma.mobilePushDevice.updateMany({
                where: { id: existing.id, userId },
                data: { platform, enabled: true, revokedAt: null, lastSeenAt: now },
            });
            if (updated.count === 1) return registeredDevice(existing.id, platform, now);
            continue;
        }
        if (existing.enabled || existing.revokedAt === null) {
            throw deviceTokenConflict();
        }
        const reassigned = await prisma.$transaction(async (tx) => {
            const updated = await tx.mobilePushDevice.updateMany({
                where: {
                    id: existing.id,
                    userId: existing.userId,
                    enabled: false,
                    revokedAt: { not: null },
                },
                data: { userId, platform, enabled: true, revokedAt: null, lastSeenAt: now },
            });
            if (updated.count !== 1) return false;
            await tx.mobileNotificationDelivery.updateMany({
                where: { deviceId: existing.id, status: { in: ["PENDING", "PROCESSING", "FAILED"] } },
                data: {
                    status: "FAILED",
                    lastErrorCode: "device/reassigned",
                    nextAttemptAt: new Date("9999-12-31T00:00:00.000Z"),
                },
            });
            return true;
        });
        if (reassigned) return registeredDevice(existing.id, platform, now);
    }
    throw deviceTokenConflict();
}

export async function revokeMobilePushDevice(userId: string, value: unknown) {
    const input = asRecord(value);
    const token = input.platform === "WEB"
        ? normalizeWebPushToken(input.token)
        : typeof input.token === "string" ? input.token.trim() : "";
    if (!token) throw new MobileNotificationError("INVALID_DEVICE", "기기 알림 정보를 확인해주세요.", 400);
    const result = await prisma.mobilePushDevice.updateMany({
        where: { userId, token, enabled: true },
        data: { enabled: false, revokedAt: new Date() },
    });
    return { revoked: result.count > 0 };
}

export async function listMobileNotifications(userId: string, pageValue: string | null, limitValue: string | null) {
    const page = parsePositiveInt(pageValue, 1);
    const limit = Math.min(parsePositiveInt(limitValue, 20), 100);
    const where = { userId };
    const [total, rows] = await prisma.$transaction([
        prisma.mobileNotification.count({ where }),
        prisma.mobileNotification.findMany({
            where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip: (page - 1) * limit, take: limit,
            select: { id: true, type: true, title: true, body: true, teamId: true, eventId: true, data: true, createdAt: true, readAt: true },
        }),
    ]);
    return {
        items: rows.map((row) => ({ ...row, data: safeData(row.data) })),
        pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
}

export async function markMobileNotificationRead(userId: string, notificationId: string) {
    const result = await prisma.mobileNotification.updateMany({
        where: { id: notificationId, userId }, data: { readAt: new Date() },
    });
    if (result.count !== 1) throw new MobileNotificationError("NOTIFICATION_NOT_FOUND", "알림을 찾을 수 없습니다.", 404);
    return { read: true };
}

/** Adds the durable notification and device deliveries to the caller's transaction. */
export async function enqueueMobileNotifications(tx: DbClient, inputs: NotificationInput[]) {
    const database = tx as DbClient & {
        mobileNotification?: Prisma.TransactionClient["mobileNotification"];
        mobilePushDevice?: Prisma.TransactionClient["mobilePushDevice"];
        mobileNotificationDelivery?: Prisma.TransactionClient["mobileNotificationDelivery"];
    };
    // Older isolated service-test fakes intentionally do not implement the outbox delegates.
    if (!database.mobileNotification || !database.mobilePushDevice || !database.mobileNotificationDelivery) return;
    for (const input of inputs) {
        const notification = await database.mobileNotification.upsert({
            where: { dedupeKey: input.dedupeKey },
            create: {
                userId: input.userId, dedupeKey: input.dedupeKey, type: input.type,
                title: input.title, body: input.body, teamId: input.teamId,
                eventId: input.eventId ?? null,
                data: JSON.stringify({
                    type: input.type,
                    teamId: input.teamId,
                    eventId: input.eventId ?? null,
                    chargeId: input.chargeId ?? null,
                    target: input.target,
                }),
            },
            update: {}, select: { id: true, userId: true },
        });
        if (notification.userId !== input.userId) continue;
        const devices = await database.mobilePushDevice.findMany({
            where: { userId: input.userId, enabled: true }, select: { id: true },
        });
        if (devices.length > 0) {
            for (const device of devices) {
                await database.mobileNotificationDelivery.upsert({
                    where: { notificationId_deviceId: { notificationId: notification.id, deviceId: device.id } },
                    create: { notificationId: notification.id, deviceId: device.id }, update: {},
                });
            }
        }
    }
}

type EventVoteReminderEvent = {
    id: string;
    teamId: string;
    draftGeneration: number;
    competitionStartAt: Date | null;
    eventVotingDeadlineAt: Date | null;
    votingDurationMinutes: number;
    eventCompetitionParticipants: Array<{
        member: { userId: string } | null;
        ballot: { id: string } | null;
    }>;
};

export function eventVoteReminderInputs(events: readonly EventVoteReminderEvent[], now = new Date()): NotificationInput[] {
    return events.flatMap((event) => {
        if (!event.competitionStartAt) return [];
        const deadline = event.eventVotingDeadlineAt ?? new Date(event.competitionStartAt.getTime() + event.votingDurationMinutes * 60_000);
        if ((!event.eventVotingDeadlineAt && now < event.competitionStartAt) || now >= deadline) return [];
        return event.eventCompetitionParticipants.flatMap((participant) => participant.member && !participant.ballot ? [{
            userId: participant.member.userId,
            dedupeKey: `event-vote-reminder:${event.id}:${event.draftGeneration}:${participant.member.userId}`,
            type: MOBILE_NOTIFICATION_TYPES.eventVoteReminder,
            title: "투표 종료까지 30분 남았습니다",
            body: "이벤트전 투표할 3명을 선택해 주세요.",
            teamId: event.teamId,
            eventId: event.id,
            target: "EVENT_VOTING" as const,
        }] : []);
    });
}

/** Generates scheduled EVENT vote reminders; FCM delivery remains a separate worker responsibility. */
export async function generateEventVoteReminderNotifications(now = new Date()) {
    const events = await prisma.teamEvent.findMany({
        where: {
            competitionEnabled: true,
            competitionType: "EVENT",
            competitionStatus: "EVENT_READY",
            OR: [{ eventVotingDeadlineAt: { not: null } }, { competitionStartAt: { lte: now } }],
        },
        orderBy: { competitionStartAt: "asc" },
        take: 200,
        select: {
            id: true,
            teamId: true,
            draftGeneration: true,
            competitionStartAt: true,
            eventVotingDeadlineAt: true,
            votingDurationMinutes: true,
            eventCompetitionParticipants: {
                select: {
                    member: { select: { userId: true } },
                    ballot: { select: { id: true } },
                },
            },
        },
    });
    const inputs = eventVoteReminderInputs(events, now);
    if (inputs.length > 0) {
        await prisma.$transaction(async (tx) => enqueueMobileNotifications(tx, inputs));
    }
    return { scannedEvents: events.length, eligibleMembers: inputs.length };
}

type MessageSender = (message: {
    token: string;
    notification: { title: string; body: string };
    data: Record<string, string>;
    android: {
        priority: "high";
        notification: { channelId: "bowlingmanager_competition" | "bowlingmanager_finance"; sound: "default" };
    };
    apns: { payload: { aps: { sound: "default" } } };
}) => Promise<unknown>;

export type WebPushSender = (subscription: WebPushSubscription, payload: string) => Promise<unknown>;

export async function deliverPendingMobileNotifications(send?: MessageSender, now = new Date(), webSend?: WebPushSender | null) {
    const sender = send ?? configuredSender();
    const webSender = webSend === undefined ? configuredWebPushSender() : webSend;
    if (!sender && !webSender) return { configured: false, attempted: 0, sent: 0, failed: 0, disabled: 0 };
    const platforms = [...(sender ? ["ANDROID", "IOS"] : []), ...(webSender ? ["WEB"] : [])];
    const deviceFilter = platforms.length === MOBILE_PUSH_PLATFORMS.length
        ? { enabled: true }
        : { enabled: true, platform: { in: platforms } };
    const deliveries = await prisma.mobileNotificationDelivery.findMany({
        where: { status: { in: ["PENDING", "PROCESSING", "FAILED"] }, nextAttemptAt: { lte: now }, device: deviceFilter },
        orderBy: { createdAt: "asc" }, take: 100,
        include: { notification: true, device: true },
    });
    let attempted = 0; let sent = 0; let failed = 0; let disabled = 0;
    for (const delivery of deliveries) {
        const claimed = await prisma.mobileNotificationDelivery.updateMany({
            where: { id: delivery.id, status: delivery.status, nextAttemptAt: { lte: now } },
            data: { status: "PROCESSING", nextAttemptAt: new Date(now.getTime() + 5 * 60_000) },
        });
        if (claimed.count !== 1) continue;
        attempted += 1;
        try {
            const data = safeData(delivery.notification.data);
            if (delivery.device.platform === "WEB") {
                const subscription = parseWebPushToken(delivery.device.token);
                if (!subscription || !webSender) throw { code: "webpush/invalid-subscription" };
                await webSender(subscription, JSON.stringify({
                    title: delivery.notification.title,
                    body: delivery.notification.body,
                    url: webNotificationPath(data),
                    tag: delivery.notification.id,
                }));
                await prisma.mobileNotificationDelivery.update({ where: { id: delivery.id }, data: { status: "SENT", sentAt: now, lastErrorCode: null } });
                sent += 1;
                continue;
            }
            if (!sender) throw { code: "messaging/not-configured" };
            await sender({
                token: delivery.device.token,
                notification: { title: delivery.notification.title, body: delivery.notification.body },
                data: {
                    type: messageDataValue(data.type),
                    teamId: messageDataValue(data.teamId),
                    eventId: messageDataValue(data.eventId),
                    chargeId: messageDataValue(data.chargeId),
                    target: messageDataValue(data.target),
                },
                android: {
                    priority: "high",
                    notification: { channelId: notificationChannelId(data), sound: "default" },
                },
                apns: { payload: { aps: { sound: "default" } } },
            });
            await prisma.mobileNotificationDelivery.update({ where: { id: delivery.id }, data: { status: "SENT", sentAt: now, lastErrorCode: null } });
            sent += 1;
        } catch (error) {
            const code = providerErrorCode(error);
            const invalid = code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token" ||
                code === "webpush/gone" || code === "webpush/invalid-subscription";
            await prisma.$transaction(async (tx) => {
                await tx.mobileNotificationDelivery.update({ where: { id: delivery.id }, data: {
                    status: "FAILED", retryCount: { increment: 1 }, lastErrorCode: code,
                    nextAttemptAt: invalid ? new Date("9999-12-31T00:00:00.000Z") : retryAt(now, delivery.retryCount + 1),
                } });
                if (invalid) await tx.mobilePushDevice.update({ where: { id: delivery.deviceId }, data: { enabled: false, revokedAt: now } });
            });
            failed += 1; if (invalid) disabled += 1;
        }
    }
    return { configured: true, attempted, sent, failed, disabled };
}

function configuredSender(): MessageSender | null {
    const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    if (!raw) return null;
    let serviceAccount: object;
    try { serviceAccount = JSON.parse(raw) as object; }
    catch { throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON is not valid JSON."); }
    const app = getApps()[0] ?? initializeApp({ credential: cert(serviceAccount) });
    return (message) => getMessaging(app).send(message);
}

export type WebPushSubscription = { endpoint: string; keys: { p256dh: string; auth: string } };

/** Web push subscriptions are stored in the device token column as normalized JSON. */
export function normalizeWebPushToken(value: unknown): string {
    const parsed = typeof value === "string" ? parseWebPushToken(value) : parseWebPushSubscription(value);
    return parsed ? JSON.stringify(parsed) : "";
}

export function parseWebPushToken(token: string): WebPushSubscription | null {
    try { return parseWebPushSubscription(JSON.parse(token)); } catch { return null; }
}

function parseWebPushSubscription(value: unknown): WebPushSubscription | null {
    const record = asRecord(value);
    const keys = asRecord(record.keys);
    const endpoint = typeof record.endpoint === "string" ? record.endpoint.trim() : "";
    const p256dh = typeof keys.p256dh === "string" ? keys.p256dh.trim() : "";
    const auth = typeof keys.auth === "string" ? keys.auth.trim() : "";
    let secure = false;
    try { secure = new URL(endpoint).protocol === "https:"; } catch { secure = false; }
    if (!secure || !p256dh || !auth || endpoint.length > 2048 || p256dh.length > 512 || auth.length > 256) return null;
    return { endpoint, keys: { p256dh, auth } };
}

/** Where a tapped web notification should open. */
export function webNotificationPath(
    data: Record<string, unknown>,
    options = { finance: process.env.NEXT_PUBLIC_WEB_FINANCE_ENABLED === "true" },
): string {
    const teamId = typeof data.teamId === "string" && /^[A-Za-z0-9_-]+$/.test(data.teamId) ? data.teamId : null;
    const eventId = typeof data.eventId === "string" && /^[A-Za-z0-9_-]+$/.test(data.eventId) ? data.eventId : null;
    const chargeId = typeof data.chargeId === "string" && /^[A-Za-z0-9_-]+$/.test(data.chargeId) ? data.chargeId : null;
    if (!teamId) return "/notifications";
    if (chargeId && options.finance) return `/team/${teamId}/finance/${chargeId}`;
    if (eventId) return `/team/${teamId}/events/${eventId}`;
    return `/team/${teamId}`;
}

export function webPushPublicKey(): string | null {
    return process.env.WEB_PUSH_VAPID_PUBLIC_KEY?.trim() || null;
}

function configuredWebPushSender(): WebPushSender | null {
    const publicKey = webPushPublicKey();
    const privateKey = process.env.WEB_PUSH_VAPID_PRIVATE_KEY?.trim();
    if (!publicKey || !privateKey) return null;
    const subject = process.env.WEB_PUSH_SUBJECT?.trim() || "https://www.bowlingmanager.co.kr";
    return async (subscription, payload) => {
        try {
            return await webpush.sendNotification(subscription, payload, {
                TTL: 60 * 60 * 24,
                urgency: "high",
                vapidDetails: { subject, publicKey, privateKey },
            });
        } catch (error) {
            const status = typeof error === "object" && error !== null && "statusCode" in error ? Number(error.statusCode) : 0;
            throw { code: status === 404 || status === 410 ? "webpush/gone" : `webpush/http-${status || "error"}` };
        }
    };
}

const MOBILE_PUSH_PLATFORMS = ["ANDROID", "IOS", "WEB"] as const;
type MobilePushPlatform = (typeof MOBILE_PUSH_PLATFORMS)[number];

function isMobilePushPlatform(value: unknown): value is MobilePushPlatform {
    return typeof value === "string" && (MOBILE_PUSH_PLATFORMS as readonly string[]).includes(value);
}

function registeredDevice(id: string, platform: MobilePushPlatform, lastSeenAt: Date) {
    return { id, platform, enabled: true, lastSeenAt };
}

function deviceTokenConflict() {
    return new MobileNotificationError("DEVICE_TOKEN_CONFLICT", "이 기기는 다른 계정에 등록되어 있습니다.", 409);
}

function isUniqueConstraintError(error: unknown) {
    return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

function retryAt(now: Date, retryCount: number) {
    return new Date(now.getTime() + Math.min(60, 2 ** Math.min(retryCount, 5)) * 60_000);
}

function providerErrorCode(error: unknown) {
    if (typeof error === "object" && error !== null && "code" in error && typeof error.code === "string") return error.code.slice(0, 120);
    return "messaging/unknown-error";
}

function safeData(value: string): Record<string, unknown> {
    try {
        const parsed: unknown = JSON.parse(value);
        return asRecord(parsed);
    } catch { return {}; }
}

function messageDataValue(value: unknown) {
    return typeof value === "string" ? value : "";
}

export function notificationChannelId(data: Record<string, unknown>) {
    return data.target === "FINANCE_CHARGE" || data.type === MOBILE_NOTIFICATION_TYPES.financeDueReminder
        ? "bowlingmanager_finance" as const
        : "bowlingmanager_competition" as const;
}

function asRecord(value: unknown): Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function parsePositiveInt(value: string | null, fallback: number) {
    if (value === null) return fallback;
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
}
