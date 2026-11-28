import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import { AdminAccessError, issueAdminInvite, recordSecurityAttempt, requireSecurityAdmin } from "@/lib/admin-access-security";
import prisma from "@/lib/prisma";

const day = 86_400_000;
const consentVersion = "trial-2026-11-v1";
const invalid = (message: string) => new AdminAccessError("INVALID_TRIAL", message);
const unavailable = () => invalid("신청 상태가 변경되었거나 처리 기한이 지났습니다. 새로고침 후 다시 확인해주세요.");
const centerKey = (name: string) => name.normalize("NFKC").toLowerCase().replace(/[\p{White_Space}\p{Cf}]+/gu, "");
const currentStatus = (row: { status: string; reviewBy: Date }, now: Date) =>
    row.status === "PENDING" && row.reviewBy <= now ? "EXPIRED" : row.status;

function text(value: unknown, min: number, max: number, multiline = false) {
    if (typeof value !== "string" || value.length > max * 2) throw invalid("입력 항목의 길이를 확인해주세요.");
    const normalized = value.normalize("NFKC").trim();
    if (normalized.length < min || normalized.length > max || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\p{Cf}]/u.test(normalized)
        || (!multiline && /[\r\n\t]/.test(normalized))) throw invalid("입력 항목의 길이와 문자를 확인해주세요.");
    return normalized;
}

export async function trialApplicant(actorId: string | undefined, db: Pick<Prisma.TransactionClient, "user"> = prisma) {
    if (!actorId) return null;
    const actor = await db.user.findUnique({ where: { id: actorId }, select: { id: true, emailVerified: true, role: true } });
    return actor?.emailVerified && actor.role !== "SUPER_ADMIN" ? actor.id : null;
}

export async function submitBowlingTrial(actorId: string | undefined, form: FormData, db: PrismaClient = prisma, now = new Date()) {
    const applicantId = await trialApplicant(actorId, db);
    if (!applicantId) throw invalid("이메일 인증을 마친 회원 계정으로 로그인해주세요.");
    await recordSecurityAttempt(applicantId, "BOWLING_TRIAL_SUBMIT", 5, now, db);
    if (form.get("privacyConsent") !== "accepted" || (form.get("website") ?? "") !== "") {
        throw invalid("신청 내용을 확인해주세요. 개인정보 수집 동의가 필요합니다.");
    }
    const centerName = text(form.get("centerName"), 2, 100);
    const centerNameKey = centerKey(centerName);
    const purpose = text(form.get("purpose"), 10, 600, true);
    if (centerNameKey.length < 2) throw invalid("볼링장 이름을 확인해주세요.");
    const contactMethod = form.get("contactMethod");
    if (contactMethod !== "ACCOUNT_EMAIL" && contactMethod !== "PHONE") throw invalid("연락 방법을 선택해주세요.");
    const phone = contactMethod === "PHONE" ? text(form.get("phone"), 8, 25).replace(/[ -]/g, "") : null;
    if (phone !== null && !/^\+?[0-9]{8,15}$/.test(phone)) throw invalid("연락 가능한 전화번호를 입력해주세요.");
    const activeKey = createHash("sha256").update(JSON.stringify([applicantId, centerNameKey])).digest("hex");
    try {
        await db.$transaction(async tx => {
            if (!await trialApplicant(applicantId, tx)) throw unavailable();
            await tx.bowlingTrialApplication.deleteMany({ where: { applicantId, deleteAfter: { lte: now } } });
            await tx.bowlingTrialApplication.updateMany({
                where: { activeKey, status: "PENDING", reviewBy: { lte: now } }, data: { activeKey: null },
            });
            await tx.bowlingTrialApplication.create({ data: {
                applicantId, centerName, centerNameKey, activeKey, contactMethod, phone, purpose, consentVersion,
                createdAt: now, reviewBy: new Date(now.getTime() + 30 * day), deleteAfter: new Date(now.getTime() + 90 * day),
            } });
        });
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
            throw invalid("같은 볼링장의 접수 또는 승인 내역이 있습니다. 신청 상태를 확인해주세요.");
        }
        throw error;
    }
}

export async function myBowlingTrials(actorId: string, db: PrismaClient = prisma, now = new Date()) {
    const rows = await db.bowlingTrialApplication.findMany({
        where: { applicantId: actorId, deleteAfter: { gt: now } }, orderBy: { createdAt: "desc" }, take: 30,
        select: { id: true, centerName: true, status: true, createdAt: true, reviewBy: true, decidedAt: true,
            invite: { select: { claimedAt: true, revokedAt: true, expiresAt: true } } },
    });
    return rows.map(row => ({ ...row, status: currentStatus(row, now) }));
}

export async function deleteMyBowlingTrial(actorId: string | undefined, id: string, db: PrismaClient = prisma) {
    const applicantId = await trialApplicant(actorId, db);
    if (!applicantId) throw unavailable();
    const removed = await db.bowlingTrialApplication.deleteMany({ where: { id, applicantId } });
    if (removed.count !== 1) throw unavailable();
}

export async function trialReviewQueue(actorId: string | undefined, page: number, history = false, db: PrismaClient = prisma, now = new Date()) {
    return db.$transaction(async tx => {
        await requireSecurityAdmin(actorId, tx);
        const [rows, centers] = await Promise.all([
            tx.bowlingTrialApplication.findMany({
                where: { deleteAfter: { gt: now }, ...(history
                    ? { OR: [{ status: { not: "PENDING" } }, { reviewBy: { lte: now } }] }
                    : { status: "PENDING", reviewBy: { gt: now } }) },
                orderBy: [{ createdAt: "desc" }, { id: "asc" }],
                skip: page * 25, take: 26,
                include: { applicant: { select: { email: true, emailVerified: true } },
                    reviewer: { select: { name: true } }, invite: { select: { revokedAt: true, expiresAt: true, claimedAt: true } } },
            }),
            tx.bowlingCenter.findMany({ select: { id: true, name: true, address: true }, orderBy: { name: "asc" } }),
        ]);
        const duplicates = await tx.bowlingTrialApplication.groupBy({
            by: ["centerNameKey"], where: { centerNameKey: { in: rows.map(row => row.centerNameKey) },
                deleteAfter: { gt: now }, OR: [{ status: "PENDING", reviewBy: { gt: now } }, { status: "APPROVED" }] }, _count: true,
        });
        const counts = new Map(duplicates.map(row => [row.centerNameKey, row._count]));
        return { centers, hasNext: rows.length > 25, rows: rows.slice(0, 25).map(row => ({
            ...row, status: currentStatus(row, now), duplicateCount: counts.get(row.centerNameKey) ?? 0,
            matchingCenters: centers.filter(center => centerKey(center.name) === row.centerNameKey),
        })) };
    });
}

export async function decideBowlingTrial(actorId: string | undefined, id: string, decision: string, centerId: string, address: string, db: PrismaClient = prisma, now = new Date()) {
    const reviewerId = await requireSecurityAdmin(actorId, db);
    if (!["APPROVE_EXISTING", "APPROVE_NEW", "REJECT"].includes(decision)) throw unavailable();
    await db.$transaction(async tx => {
        await requireSecurityAdmin(reviewerId, tx);
        const approved = decision !== "REJECT";
        const status = approved ? "APPROVED" : "REJECTED";
        const updated = await tx.bowlingTrialApplication.updateMany({
            where: { id, status: "PENDING", reviewBy: { gt: now }, deleteAfter: { gt: now }, applicantId: { not: reviewerId } },
            data: { status, reviewerId, decidedAt: now, ...(approved ? {} : { activeKey: null }) },
        });
        if (updated.count !== 1) throw unavailable();
        const row = await tx.bowlingTrialApplication.findUniqueOrThrow({ where: { id } });
        let linkedCenterId: string | undefined;
        if (approved) {
            if (!await trialApplicant(row.applicantId, tx)) throw invalid("신청자의 이메일 인증과 계정 상태를 확인해주세요.");
            const centers = await tx.bowlingCenter.findMany({ select: { id: true, name: true } });
            if (decision === "APPROVE_EXISTING") {
                const center = centers.find(center => center.id === centerId);
                if (!center) throw invalid("연결할 기존 볼링장을 선택해주세요.");
                linkedCenterId = center.id;
            } else {
                if (centers.some(center => centerKey(center.name) === row.centerNameKey)) {
                    throw invalid("같은 이름의 볼링장이 있습니다. 기존 볼링장을 확인하고 연결해주세요.");
                }
                const center = await tx.bowlingCenter.create({ data: { name: row.centerName, address: text(address, 5, 200),
                    code: randomBytes(3).toString("hex").toUpperCase(), ownerId: reviewerId }, select: { id: true } });
                linkedCenterId = center.id;
            }
            await tx.bowlingTrialApplication.update({ where: { id }, data: { centerId: linkedCenterId } });
        }
        await tx.securityAuditEvent.create({ data: { action: approved ? "BOWLING_TRIAL_APPROVED" : "BOWLING_TRIAL_REJECTED",
            actorUserId: reviewerId, subjectUserId: row.applicantId, centerId: linkedCenterId } });
    });
}

export async function issueBowlingTrialInvite(actorId: string | undefined, id: string, db: PrismaClient = prisma, now = new Date()) {
    const reviewer = await requireSecurityAdmin(actorId, db);
    const row = await db.bowlingTrialApplication.findFirst({
        where: { id, status: "APPROVED", deleteAfter: { gt: now } },
        select: { centerId: true, applicant: { select: { email: true } } },
    });
    if (!row?.centerId) throw unavailable();
    return issueAdminInvite(reviewer, row.centerId, row.applicant.email, db, now, id);
}

export async function purgeExpiredBowlingTrials(actorId: string | undefined, db: PrismaClient = prisma, now = new Date()) {
    return db.$transaction(async tx => {
        await requireSecurityAdmin(actorId, tx);
        return tx.bowlingTrialApplication.deleteMany({ where: { deleteAfter: { lte: now } } });
    });
}
