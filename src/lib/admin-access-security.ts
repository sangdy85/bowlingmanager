import "server-only";
import { createHash, randomBytes } from "node:crypto";
import type { Prisma, PrismaClient } from "@prisma/client";
import prisma from "@/lib/prisma";

export class AdminAccessError extends Error {
    constructor(public readonly code: string, message: string) { super(message); }
}
const invalidInvite = () => new AdminAccessError("INVALID_INVITE", "초대 코드가 유효하지 않거나 만료되었습니다. 최고 관리자에게 새 초대를 요청해주세요.");
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const sessionRequired = () => new AdminAccessError("FORBIDDEN", "접근 권한이 없습니다.");

export async function requireSecurityAdmin(actorId: string | undefined, db: Pick<Prisma.TransactionClient, "user"> = prisma) {
    if (!actorId) throw sessionRequired();
    const actor = await db.user.findUnique({ where: { id: actorId }, select: { role: true } });
    if (actor?.role !== "SUPER_ADMIN") throw sessionRequired();
    return actorId;
}

async function audit(tx: Prisma.TransactionClient, action: string, actorUserId: string, centerId?: string, subjectUserId?: string) {
    await tx.securityAuditEvent.create({ data: { action, actorUserId, centerId, subjectUserId } });
}

// A durable, atomic SQLite counter. Failure attempts commit independently of
// invitation transactions; a rollback cannot reset an attacker's budget.
export async function recordSecurityAttempt(actorId: string, scope: string, limit: number, now: Date, db: PrismaClient) {
    const windowMs = 15 * 60 * 1000;
    const window = Math.floor(now.getTime() / windowMs);
    const keyHash = digest(`${scope}:${actorId}:${window}`);
    const expiresAt = (window + 2) * windowMs;
    const rows = await db.$queryRaw<{ attempts: number }[]>`
        INSERT INTO SecurityRateBucket (keyHash, scope, attempts, expiresAt, createdAt)
        VALUES (${keyHash}, ${scope}, 1, ${expiresAt}, ${now.getTime()})
        ON CONFLICT(keyHash) DO UPDATE SET attempts = MIN(SecurityRateBucket.attempts + 1, ${limit + 1})
        RETURNING attempts
    `;
    if (rows[0].attempts > limit) throw new AdminAccessError("RATE_LIMITED", "요청 횟수를 초과했습니다. 15분 후 다시 시도해주세요.");
}

export async function issueAdminInvite(actorId: string | undefined, centerId: string, email: string, db: PrismaClient = prisma, now = new Date(), trialId?: string) {
    const issuerId = await requireSecurityAdmin(actorId, db);
    await recordSecurityAttempt(issuerId, "ADMIN_INVITE_ISSUE", 10, now, db);
    if (!centerId || typeof email !== "string" || email.length > 254) throw invalidInvite();
    const code = `BM2-${randomBytes(24).toString("base64url")}`;
    const expiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    await db.$transaction(async tx => {
        await requireSecurityAdmin(issuerId, tx);
        const center = await tx.bowlingCenter.findUnique({ where: { id: centerId }, select: { id: true } });
        const target = await tx.user.findUnique({ where: { email: email.trim() }, select: {
            id: true, role: true, emailVerified: true,
            ...(trialId ? { managedCenters: { where: { id: centerId }, select: { id: true } } } : {}),
        } });
        if (!center || !target?.emailVerified) throw new AdminAccessError("INVALID_TARGET", "이메일 인증을 마친 계정과 볼링장을 확인해주세요.");
        if (target.role === "SUPER_ADMIN") throw new AdminAccessError("SUPER_ADMIN_PROTECTED", "최고 관리자 계정은 이 경로로 연결하거나 역할을 변경할 수 없습니다.");
        if (trialId) {
            const outstanding = await tx.centerAdminInvite.findFirst({ where: {
                centerId, targetUserId: target.id, revokedAt: null, expiresAt: { gt: now },
            }, select: { id: true } });
            if (outstanding || target.managedCenters?.length) {
                throw new AdminAccessError("EXISTING_TRIAL_ACCESS", "이미 유효한 관리자 초대 또는 볼링장 권한이 있습니다.");
            }
            const trial = await tx.bowlingTrialApplication.findUnique({ where: { id: trialId }, select: {
                status: true, centerId: true, applicantId: true, deleteAfter: true, inviteId: true,
                invite: { select: { revokedAt: true, expiresAt: true } },
            } });
            if (trial?.status !== "APPROVED" || trial.centerId !== centerId || trial.applicantId !== target.id || trial.deleteAfter <= now ||
                (trial.invite && !trial.invite.revokedAt && trial.invite.expiresAt > now)) {
                throw new AdminAccessError("INVALID_TRIAL", "승인된 신청, 연결된 볼링장과 초대 상태를 확인해주세요.");
            }
        }
        await tx.centerAdminInvite.updateMany({ where: { centerId, targetUserId: target.id, revokedAt: null }, data: { revokedAt: now } });
        await tx.centerAdminAccessRequest.updateMany({ where: { centerId, applicantUserId: target.id, status: "PENDING" }, data: { status: "REVOKED", decidedAt: now, decidedByUserId: issuerId } });
        const invite = await tx.centerAdminInvite.create({ data: { centerId, targetUserId: target.id, issuedByUserId: issuerId, tokenHash: digest(`center-admin:v1:${code}`), expiresAt } });
        if (trialId) {
            await tx.bowlingTrialApplication.update({ where: { id: trialId }, data: { inviteId: invite.id } });
        }
        await audit(tx, "ADMIN_INVITE_ISSUED", issuerId, centerId, target.id);
    });
    // Returned once to the issuing administrator. Never store or log the code.
    return { code, expiresAt: expiresAt.toISOString() };
}

export async function requestAdminAccess(actorId: string | undefined, rawCode: unknown, db: PrismaClient = prisma, now = new Date()) {
    if (!actorId) throw sessionRequired();
    const actor = await db.user.findUnique({ where: { id: actorId }, select: { role: true, emailVerified: true } });
    if (!actor?.emailVerified) throw sessionRequired();
    if (actor.role === "SUPER_ADMIN") throw new AdminAccessError("SUPER_ADMIN_PROTECTED", "최고 관리자 역할은 유지됩니다. 초대·승인 관리 화면을 이용해주세요.");
    await recordSecurityAttempt(actorId, "ADMIN_INVITE_REDEEM", 5, now, db);
    const code = typeof rawCode === "string" ? rawCode.trim() : "";
    if (!/^BM2-[A-Za-z0-9_-]{32}$/.test(code)) {
        await audit(db, "ADMIN_INVITE_REJECTED", actorId);
        throw invalidInvite();
    }
    try {
        await db.$transaction(async tx => {
            const current = await tx.user.findUnique({ where: { id: actorId }, select: { role: true, emailVerified: true } });
            if (!current?.emailVerified || current.role === "SUPER_ADMIN") throw sessionRequired();
            const invite = await tx.centerAdminInvite.findUnique({ where: { tokenHash: digest(`center-admin:v1:${code}`) } });
            if (!invite || invite.targetUserId !== actorId || invite.revokedAt || invite.claimedAt || invite.expiresAt <= now) throw invalidInvite();
            const center = await tx.bowlingCenter.findUnique({ where: { id: invite.centerId }, select: { id: true } });
            if (!center) throw invalidInvite();
            const claimed = await tx.centerAdminInvite.updateMany({ where: { id: invite.id, targetUserId: actorId, claimedAt: null, revokedAt: null, expiresAt: { gt: now } }, data: { claimedAt: now } });
            if (claimed.count !== 1) throw invalidInvite();
            await tx.centerAdminAccessRequest.create({ data: { inviteId: invite.id, centerId: invite.centerId, applicantUserId: actorId, expiresAt: invite.expiresAt } });
            await audit(tx, "ADMIN_ACCESS_REQUESTED", actorId, invite.centerId, actorId);
        });
    } catch (error) {
        if (error instanceof AdminAccessError) await audit(db, "ADMIN_INVITE_REJECTED", actorId);
        throw error;
    }
    return { success: true, pending: true, message: "연결 요청을 보냈습니다. 최고 관리자 승인 후 권한이 적용됩니다." };
}

export async function decideAdminAccess(actorId: string | undefined, requestId: string, approve: boolean, db: PrismaClient = prisma, now = new Date()) {
    const reviewerId = await requireSecurityAdmin(actorId, db);
    await db.$transaction(async tx => {
        await requireSecurityAdmin(reviewerId, tx);
        const request = await tx.centerAdminAccessRequest.findUnique({ where: { id: requestId } });
        if (!request || request.status !== "PENDING" || request.expiresAt <= now || request.applicantUserId === reviewerId) throw invalidInvite();
        const invite = await tx.centerAdminInvite.findUnique({ where: { id: request.inviteId } });
        if (!invite?.claimedAt || invite.targetUserId !== request.applicantUserId || invite.centerId !== request.centerId || invite.revokedAt || invite.expiresAt <= now) throw invalidInvite();
        const changed = await tx.centerAdminAccessRequest.updateMany({ where: { id: requestId, status: "PENDING", expiresAt: { gt: now } }, data: { status: approve ? "APPROVED" : "REJECTED", decidedAt: now, decidedByUserId: reviewerId } });
        if (changed.count !== 1) throw invalidInvite();
        if (approve) {
            const applicant = await tx.user.findUnique({ where: { id: request.applicantUserId }, select: { emailVerified: true, role: true } });
            if (!applicant?.emailVerified || applicant.role === "SUPER_ADMIN") throw new AdminAccessError("SUPER_ADMIN_PROTECTED", "계정 상태가 변경되어 승인할 수 없습니다.");
            const promoted = await tx.user.updateMany({ where: { id: request.applicantUserId, role: { in: ["USER", "CENTER_ADMIN"] } }, data: { role: "CENTER_ADMIN" } });
            if (promoted.count !== 1) throw sessionRequired();
            await tx.user.update({ where: { id: request.applicantUserId }, data: { managedCenters: { connect: { id: request.centerId } } } });
        }
        await audit(tx, approve ? "ADMIN_ACCESS_APPROVED" : "ADMIN_ACCESS_DENIED", reviewerId, request.centerId, request.applicantUserId);
    });
}

export async function revokeAdminInvite(actorId: string | undefined, inviteId: string, db: PrismaClient = prisma, now = new Date()) {
    const reviewerId = await requireSecurityAdmin(actorId, db);
    await db.$transaction(async tx => {
        await requireSecurityAdmin(reviewerId, tx);
        const invite = await tx.centerAdminInvite.findUnique({ where: { id: inviteId } });
        if (!invite) throw invalidInvite();
        const changed = await tx.centerAdminInvite.updateMany({ where: { id: inviteId, revokedAt: null, expiresAt: { gt: now } }, data: { revokedAt: now } });
        if (changed.count !== 1) throw invalidInvite();
        await tx.centerAdminAccessRequest.updateMany({ where: { inviteId, status: "PENDING" }, data: { status: "REVOKED", decidedAt: now, decidedByUserId: reviewerId } });
        await audit(tx, "ADMIN_INVITE_REVOKED", reviewerId, invite.centerId, invite.targetUserId);
    });
}

export async function leaveManagedCenters(actorId: string | undefined, db: PrismaClient = prisma) {
    if (!actorId) throw sessionRequired();
    await db.$transaction(async tx => {
        const user = await tx.user.findUnique({ where: { id: actorId }, select: { role: true } });
        if (!user || user.role === "SUPER_ADMIN") throw new AdminAccessError("SUPER_ADMIN_PROTECTED", "Super Admin role is protected");
        const changed = await tx.user.updateMany({ where: { id: actorId, role: { in: ["USER", "CENTER_ADMIN"] } }, data: { role: "USER" } });
        if (changed.count !== 1) throw sessionRequired();
        await tx.user.update({ where: { id: actorId }, data: { managedCenters: { set: [] } } });
        await audit(tx, "ADMIN_ACCESS_LEFT", actorId);
    });
}

export async function getAdminSecurityOverview(actorId: string | undefined, db: PrismaClient = prisma, now = new Date()) {
    await requireSecurityAdmin(actorId, db);
    const [centers, requests, invites, events] = await Promise.all([
        db.bowlingCenter.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } }),
        db.centerAdminAccessRequest.findMany({ where: { status: "PENDING", expiresAt: { gt: now } }, orderBy: { createdAt: "desc" }, take: 100 }),
        db.centerAdminInvite.findMany({ select: { id: true, centerId: true, targetUserId: true, claimedAt: true, revokedAt: true, expiresAt: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 100 }),
        db.securityAuditEvent.findMany({ where: { createdAt: { gte: new Date(now.getTime() - 90 * 86400000) } }, select: { id: true, action: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 50 }),
    ]);
    const ids = [...new Set([...requests.map(x => x.applicantUserId), ...invites.map(x => x.targetUserId)])];
    const users = await db.user.findMany({ where: { id: { in: ids } }, select: { id: true, name: true, email: true } });
    return { centers, requests, invites, events, users };
}

export async function getMyAdminAccessRequests(actorId: string | undefined, db: PrismaClient = prisma, now = new Date()) {
    if (!actorId) throw sessionRequired();
    const actor = await db.user.findUnique({
        where: { id: actorId },
        select: { role: true, managedCenters: { select: { id: true } } },
    });
    if (!actor) throw sessionRequired();
    const requests = await db.centerAdminAccessRequest.findMany({
        where: { applicantUserId: actorId },
        select: { id: true, centerId: true, status: true, createdAt: true, expiresAt: true },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 20,
    });
    if (!requests.length) return [];
    const centers = await db.bowlingCenter.findMany({
        where: { id: { in: [...new Set(requests.map(request => request.centerId))] } },
        select: { id: true, name: true },
    });
    const names = new Map(centers.map(center => [center.id, center.name]));
    const managed = new Set(actor.managedCenters.map(center => center.id));
    return requests.map(request => ({
        id: request.id,
        center: names.get(request.centerId) ?? "삭제된 볼링장",
        status: request.status === "PENDING" && request.expiresAt <= now ? "EXPIRED" : request.status,
        requestedAt: request.createdAt.toISOString(),
        managedCenterId: request.status === "APPROVED" && actor.role === "CENTER_ADMIN" && managed.has(request.centerId)
            ? request.centerId : null,
    }));
}
