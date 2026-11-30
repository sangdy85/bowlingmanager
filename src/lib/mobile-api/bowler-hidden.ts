import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { enqueueMobileNotifications, MOBILE_NOTIFICATION_TYPES } from "@/lib/mobile-api/notifications";
import { enqueueCompetitionResultNotifications } from "@/lib/mobile-api/meetup-notifications";
import {
    createSeasonPointPublication,
    getPublicationPointTable,
    getSeasonPointPreview,
    memberSeasonAwards,
    readSeasonPointTable,
    revokeSeasonPointPublication,
    seasonPointsForRank,
} from "@/lib/mobile-api/unified-season";
import { recordEventAdminAudit } from "@/lib/mobile-api/event-admin-audit";

export const BOWLER_HIDDEN_COMPETITION_TYPES = ["INDIVIDUAL", "TEAM", "EVENT"] as const;
export const BOWLER_HIDDEN_LIFECYCLE = [
    "DRAFT", "ATTENDANCE_OPEN", "ATTENDANCE_LOCKED", "GROUPS_READY",
    "LANE_DRAW_OPEN", "IN_PROGRESS", "COMPLETED",
] as const;
export const BOWLER_HIDDEN_TIERS = ["A", "B", "C", "D", "E"] as const;

type Tier = typeof BOWLER_HIDDEN_TIERS[number];
type RankPoint = { rank: number; points: number };

export class BowlerHiddenError extends Error {
    constructor(public readonly code: string, message: string, public readonly status: number) {
        super(message);
    }
}

export function parseRankPoints(value: unknown): RankPoint[] {
    if (!Array.isArray(value) || value.length > 100) {
        throw new BowlerHiddenError("INVALID_RANK_POINTS", "순위 점수를 확인해주세요.", 400);
    }
    const ranks = new Set<number>();
    return value.map((item) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) {
            throw new BowlerHiddenError("INVALID_RANK_POINTS", "순위 점수를 확인해주세요.", 400);
        }
        const { rank, points } = item as Record<string, unknown>;
        if (!Number.isSafeInteger(rank) || (rank as number) < 1 ||
            !Number.isSafeInteger(points) || (points as number) < 0 || ranks.has(rank as number)) {
            throw new BowlerHiddenError("INVALID_RANK_POINTS", "순위와 점수는 중복 없는 0 이상의 정수여야 합니다.", 400);
        }
        ranks.add(rank as number);
        return { rank: rank as number, points: points as number };
    }).sort((left, right) => left.rank - right.rank);
}

export function serializeRankPoints(points: RankPoint[]): string {
    return JSON.stringify(Object.fromEntries(points.map((item) => [String(item.rank), item.points])));
}

export function readRankPoints(value: string): RankPoint[] {
    try {
        const parsed = JSON.parse(value) as unknown;
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return [];
        return Object.entries(parsed as Record<string, unknown>).map(([rank, points]) => ({
            rank: Number(rank), points: Number(points),
        })).filter((item) => Number.isSafeInteger(item.rank) && item.rank >= 1 &&
            Number.isSafeInteger(item.points) && item.points >= 0)
            .sort((left, right) => left.rank - right.rank);
    } catch { return []; }
}

export function tierForGroupingScore(value: number): Tier {
    if (value >= 200) return "A";
    if (value >= 190) return "B";
    if (value >= 180) return "C";
    if (value >= 170) return "D";
    return "E";
}

export function mergeAdjacentSkillTiers(counts: Partial<Record<Tier, number>>) {
    const source = BOWLER_HIDDEN_TIERS.map((tier) => ({
        sourceTiers: [tier], count: counts[tier] ?? 0,
    })).filter((group) => group.count > 0);
    const groups: { sourceTiers: Tier[]; count: number }[] = [];
    for (let index = 0; index < source.length; index += 1) {
        const current = source[index];
        const next = source[index + 1];
        if (current.count <= 2 && next && next.sourceTiers[0].charCodeAt(0) === current.sourceTiers[0].charCodeAt(0) + 1) {
            groups.push({ sourceTiers: [current.sourceTiers[0] as Tier, next.sourceTiers[0] as Tier], count: current.count + next.count });
            index += 1;
        } else if (current.count <= 2 && groups.length > 0) {
            const previous = groups[groups.length - 1];
            const previousTier = previous.sourceTiers[previous.sourceTiers.length - 1];
            if (previous.sourceTiers.length === 1 &&
                current.sourceTiers[0].charCodeAt(0) === previousTier.charCodeAt(0) + 1) {
                previous.sourceTiers.push(current.sourceTiers[0] as Tier);
                previous.count += current.count;
            } else {
                groups.push({ sourceTiers: [current.sourceTiers[0] as Tier], count: current.count });
            }
        } else {
            groups.push({ sourceTiers: [current.sourceTiers[0] as Tier], count: current.count });
        }
    }
    return groups.map((group, index) => ({
        displayGroup: `${String.fromCharCode(65 + index)}조`,
        sourceTiers: group.sourceTiers,
        participantCount: group.count,
        minimumRecommendedMet: group.count >= 3,
    }));
}

export function recentAverage(values: readonly number[], limit: number): number | null {
    const selected = values.slice(0, limit);
    return selected.length === 0
        ? null
        : selected.reduce((sum, value) => sum + value, 0) / selected.length;
}

export function regularExpectedAverage(values: readonly number[]): number | null {
    if (values.length < 12) return null;
    return recentAverage(values, 30);
}

export function calculateGroupingScore(input: {
    recent50Average: number | null;
    recent12Average: number | null;
    regularExpectedScore: number | null;
}) {
    const { recent50Average, recent12Average, regularExpectedScore } = input;
    if (recent50Average === null || recent12Average === null || regularExpectedScore === null) return null;
    if (![recent50Average, recent12Average, regularExpectedScore].every(Number.isFinite)) {
        throw new BowlerHiddenError("INVALID_GROUPING_COMPONENT", "그룹 점수 구성값을 확인해주세요.", 400);
    }
    return recent50Average * 0.30 + recent12Average * 0.40 + regularExpectedScore * 0.30;
}

export function createGroupingPreview(input: {
    recent50Average: number | null;
    recent12Average: number | null;
    regularExpectedScore: number | null;
    manualGroupingScore: number | null;
    manualGroup?: string | null;
}) {
    const manualGroup = input.manualGroup ?? null;
    if (manualGroup !== null && !["A", "B", "C", "D", "E"].includes(manualGroup)) {
        throw new BowlerHiddenError("INVALID_MANUAL_GROUP", "수동 조는 A조부터 E조 중에서 선택해주세요.", 400);
    }
    const autoGroupingScore = calculateGroupingScore(input);
    const autoGroup = autoGroupingScore === null ? null : tierForGroupingScore(autoGroupingScore);
    if (manualGroup !== null) {
        return {
            groupingScore: autoGroupingScore,
            groupingSource: "MANUAL_OVERRIDE" as const,
            ratingStatus: "READY" as const,
            baseTier: autoGroup,
            autoGroupingScore,
            autoGroup,
            manualGroup,
            effectiveGroup: manualGroup,
        };
    }
    if (input.manualGroupingScore !== null) {
        const legacyGroup = tierForGroupingScore(input.manualGroupingScore);
        return {
            groupingScore: autoGroupingScore,
            groupingSource: "LEGACY_MANUAL_SCORE" as const,
            ratingStatus: "READY" as const,
            baseTier: autoGroup,
            autoGroupingScore,
            autoGroup,
            manualGroup: null,
            effectiveGroup: legacyGroup,
        };
    }
    return autoGroupingScore === null
        ? { groupingScore: null, groupingSource: "MANUAL_REQUIRED" as const, ratingStatus: "DATA_INSUFFICIENT" as const, baseTier: null,
            autoGroupingScore: null, autoGroup: null, manualGroup: null, effectiveGroup: null }
        : { groupingScore: autoGroupingScore, groupingSource: "AUTO" as const, ratingStatus: "READY" as const, baseTier: autoGroup,
            autoGroupingScore, autoGroup, manualGroup: null, effectiveGroup: autoGroup };
}

export function groupAssignmentState(previews: readonly { effectiveGroup: string | null }[]) {
    const missingGroupCount = previews.filter((item) => item.effectiveGroup === null).length;
    return { missingGroupCount, groupAssignmentComplete: missingGroupCount === 0 };
}

export function visibleGroupAssignments<T extends {
    participantKind: string; participantId: string; memberId: string | null; guestId: string | null;
    name: string; effectiveGroup: string | null;
}>(previews: readonly T[], status: string, isManager: boolean) {
    if (!isManager && status !== "GROUPS_READY") return null;
    return previews.map((item) => ({
        participantKind: item.participantKind, participantId: item.participantId,
        memberId: item.memberId, guestId: item.guestId, name: item.name, effectiveGroup: item.effectiveGroup,
    }));
}

export async function getBowlerHiddenCompetition(actorUserId: string, teamId: string, eventId: string) {
    const event = await prisma.teamEvent.findFirst({
        where: { id: eventId, teamId, team: { isActive: true, members: { some: { userId: actorUserId } } } },
        select: {
            id: true, teamId: true, seasonId: true, eventDate: true, gameType: true, competitionEnabled: true,
            competitionType: true, competitionMode: true, competitionStatus: true, rankPoints: true,
            team: {
                select: {
                    id: true, ownerId: true, bowlerHiddenEnabled: true,
                    User: { select: { id: true } },
                },
            },
            attendances: {
                where: { status: "ATTENDING", memberId: { not: null } },
                orderBy: [{ createdAt: "asc" }, { id: "asc" }],
                select: {
                    memberId: true, memberDisplayName: true, manualGroupingScore: true, manualGroup: true,
                    member: { select: { userId: true } },
                },
            },
            guests: {
                orderBy: [{ createdAt: "asc" }, { id: "asc" }],
                select: { id: true, name: true, manualGroupingScore: true, manualGroup: true },
            },
            seasonPublications: {
                where: { revokedAt: null }, orderBy: { revision: "desc" }, take: 1,
                select: { resultSnapshot: true, pointTableSnapshot: true, publishedAt: true },
            },
        },
    });
    if (!event) throw new BowlerHiddenError("EVENT_NOT_FOUND", "일정을 찾을 수 없습니다.", 404);
    if (!event.team.bowlerHiddenEnabled) throw new BowlerHiddenError("FEATURE_DISABLED", "Bowler Hidden 기능이 활성화되지 않은 팀입니다.", 404);
    if (!event.competitionEnabled || event.competitionType !== "INDIVIDUAL") {
        throw new BowlerHiddenError("COMPETITION_NOT_AVAILABLE", "개인전 설정이 활성화되지 않았습니다.", 409);
    }
    // MINI has no season publication; read its locked event scores as for TEAM.
    if (event.competitionStatus === "PUBLISHED" && event.competitionMode !== "MINI") {
        const publication = event.seasonPublications[0];
        if (!publication) throw new BowlerHiddenError("INVALID_RESULT_SNAPSHOT", "발표 결과를 불러올 수 없습니다.", 500);
        try {
            const snapshot = JSON.parse(publication.resultSnapshot) as { version?: unknown; rows?: unknown };
            if (snapshot.version !== 1 || !Array.isArray(snapshot.rows)) throw new Error("invalid snapshot");
            return {
                enabled: true, competitionType: event.competitionType, competitionMode: event.competitionMode, status: "PUBLISHED",
                rankPoints: readSeasonPointTable(publication.pointTableSnapshot), overall: snapshot.rows,
                participantPreview: null, groupAssignments: null, myPreview: null, groupingPolicy: "PUBLISHED_IMMUTABLE_SNAPSHOT",
                publishedAt: publication.publishedAt.toISOString(),
            };
        } catch { throw new BowlerHiddenError("INVALID_RESULT_SNAPSHOT", "발표 결과를 불러올 수 없습니다.", 500); }
    }
    const participants = event.attendances.flatMap((item) => item.memberId && item.member
        ? [{ memberId: item.memberId, userId: item.member.userId, name: item.memberDisplayName }]
        : []);
    const userIds = participants.map((item) => item.userId);
    const eventScores = await prisma.score.findMany({
        where: { teamEventId: event.id, teamId, score: { gte: 0, lte: 300 } },
        orderBy: [{ gameDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
        select: { id: true, userId: true, teamEventGuestId: true, score: true },
    });
    const [personalScores, leagueScores, tournamentScores] = userIds.length === 0
        ? [[], [], []] as const
        : await Promise.all([
            prisma.score.findMany({
                where: { userId: { in: userIds }, score: { gte: 0, lte: 300 } },
                orderBy: [{ gameDate: "desc" }, { createdAt: "desc" }, { id: "desc" }],
                select: {
                    id: true, userId: true, score: true, gameDate: true, createdAt: true, gameType: true,
                    TeamEvent: { select: { competitionType: true } },
                },
            }),
            prisma.leagueMatchupIndividualScore.findMany({
                where: { userId: { in: userIds } },
                select: { id: true, userId: true, score1: true, score2: true, score3: true, createdAt: true,
                    LeagueMatchup: { select: { round: { select: { date: true } } } } },
            }),
            prisma.tournamentScore.findMany({
                where: { registration: { userId: { in: userIds } } },
                select: { id: true, score: true, gameNumber: true, createdAt: true,
                    registration: { select: { userId: true } }, round: { select: { date: true } } },
            }),
        ]);

    const seasonPointTable = await getSeasonPointPreview(prisma, event);
    const points = new Map(seasonPointTable.map((item) => [item.rank, item.points]));
    const resultParticipants = [
        ...participants.map((item) => ({ participantId: `member:${item.memberId}`, memberId: item.memberId, guestId: null, userId: item.userId, name: item.name })),
        ...event.guests.map((item) => ({ participantId: `guest:${item.id}`, memberId: null, guestId: item.id, userId: null, name: item.name })),
    ];
    const eventByParticipant = new Map<string, number[]>();
    for (const row of eventScores) {
        const participant = row.userId
            ? resultParticipants.find((item) => item.userId === row.userId)
            : resultParticipants.find((item) => item.guestId === row.teamEventGuestId);
        if (!participant) continue;
        const existing = eventByParticipant.get(participant.participantId);
        if (existing) existing.push(row.score);
        else eventByParticipant.set(participant.participantId, [row.score]);
    }
    const overall = resultParticipants.map((participant, index) => {
        const scores = eventByParticipant.get(participant.participantId) ?? [];
        return { ...participant, order: index, scores, total: scores.reduce((sum, score) => sum + score, 0) };
    }).filter((item) => item.scores.length > 0)
        .sort((left, right) => right.total - left.total || (event.competitionStatus === "PUBLISHED"
            ? left.participantId.localeCompare(right.participantId) : left.order - right.order))
        .map((item, index) => ({
            rank: index + 1, participantId: item.participantId, memberId: item.memberId, guestId: item.guestId, name: item.name,
            scores: item.scores, gameCount: item.scores.length, total: item.total,
            average: Number((item.total / item.scores.length).toFixed(1)), points: points.get(index + 1) ?? 0,
        }));

    type Recent = { score: number; date: Date; order: number; id: string; regular: boolean };
    const recentByUser = new Map<string, Recent[]>();
    const append = (userId: string | null, value: Recent) => {
        if (!userId || value.score < 0 || value.score > 300) return;
        const existing = recentByUser.get(userId); if (existing) existing.push(value); else recentByUser.set(userId, [value]);
    };
    personalScores.forEach((row) => append(row.userId, {
        score: row.score, date: row.gameDate, order: 0, id: `P:${row.id}`,
        regular: row.gameType?.trim() === "정기전" && row.TeamEvent?.competitionType !== "TEAM" && row.TeamEvent?.competitionType !== "EVENT",
    }));
    leagueScores.forEach((row) => [row.score1, row.score2, row.score3].forEach((score, index) => append(row.userId, {
        score, date: row.LeagueMatchup.round.date ?? row.createdAt, order: index + 1, id: `L:${row.id}:${index + 1}`, regular: false,
    })));
    tournamentScores.forEach((row) => append(row.registration.userId, {
        score: row.score, date: row.round?.date ?? row.createdAt, order: row.gameNumber, id: `T:${row.id}`, regular: false,
    }));
    const memberPreviews = participants.map((participant) => {
        const records = (recentByUser.get(participant.userId) ?? []).sort((left, right) =>
            right.date.getTime() - left.date.getTime() || right.order - left.order || right.id.localeCompare(left.id));
        const values = records.map((item) => item.score);
        const regularValues = records.filter((item) => item.regular).map((item) => item.score);
        const attendance = event.attendances.find((item) => item.memberId === participant.memberId)!;
        const recent50Average = values.length >= 50 ? recentAverage(values, 50) : null;
        const recent12Average = values.length >= 12 ? recentAverage(values, 12) : null;
        const regularExpectedScore = regularExpectedAverage(regularValues);
        const grouping = createGroupingPreview({
            recent50Average, recent12Average, regularExpectedScore,
            manualGroupingScore: attendance.manualGroupingScore ?? null,
            manualGroup: attendance.manualGroup ?? null,
        });
        return {
            participantKind: "MEMBER" as const, participantId: participant.memberId,
            memberId: participant.memberId, guestId: null, name: participant.name, gameSampleCount: values.length,
            recent50Average, recent12Average, regularExpectedScore, expectedScore: regularExpectedScore,
            manualGroupingScore: attendance.manualGroupingScore ?? null, ...grouping, finalGroup: grouping.effectiveGroup,
        };
    });
    const guestPreviews = event.guests.map((guest) => ({
        participantKind: "GUEST" as const, participantId: guest.id,
        memberId: null, guestId: guest.id, name: guest.name, gameSampleCount: 0,
        recent50Average: null, recent12Average: null, regularExpectedScore: null,
        expectedScore: null,
        manualGroupingScore: guest.manualGroupingScore ?? null,
        ...createGroupingPreview({
            recent50Average: null, recent12Average: null, regularExpectedScore: null,
            manualGroupingScore: guest.manualGroupingScore ?? null,
            manualGroup: guest.manualGroup ?? null,
        }),
        finalGroup: null as string | null,
    }));
    const previews = [...memberPreviews, ...guestPreviews];
    previews.forEach((item) => { item.finalGroup = item.effectiveGroup; });
    const { missingGroupCount, groupAssignmentComplete } = groupAssignmentState(previews);
    const isManager = event.team.ownerId === actorUserId || event.team.User.some((item) => item.id === actorUserId);
    return {
        enabled: true, competitionType: event.competitionType, competitionMode: event.competitionMode, status: event.competitionStatus,
        rankPoints: seasonPointTable, overall,
        participantPreview: isManager ? previews : null,
        groupAssignments: visibleGroupAssignments(previews, event.competitionStatus, isManager),
        myPreview: previews.find((item) => participants.find((participant) => participant.memberId === item.memberId)?.userId === actorUserId) ?? null,
        groupingPolicy: "WEIGHTED_30_40_30_WITH_EXPLICIT_GROUP_OVERRIDE",
        missingGroupCount,
        groupAssignmentComplete,
    };
}

export async function updateBowlerHiddenCompetition(actorUserId: string, teamId: string, eventId: string, value: unknown) {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new BowlerHiddenError("INVALID_REQUEST", "요청 내용을 확인해주세요.", 400);
    const action = (value as Record<string, unknown>).action;
    if (action === "SET_MANUAL_GROUPING" || action === "SET_MANUAL_GROUP") return setManualGroup(actorUserId, teamId, eventId, value as Record<string, unknown>);
    if (action === "COMPLETE_GROUP_ASSIGNMENT") return completeGroupAssignment(actorUserId, teamId, eventId);
    if (action === "PUBLISH") return publishIndividual(actorUserId, teamId, eventId);
    if (action === "REOPEN") return reopenIndividual(actorUserId, teamId, eventId);
    throw new BowlerHiddenError("INVALID_ACTION", "개인전 작업을 확인해주세요.", 400);
}

async function setManualGroup(
    actorUserId: string,
    teamId: string,
    eventId: string,
    body: Record<string, unknown>,
) {
    const participantKind = body.participantKind;
    const participantId = body.participantId;
    const manualGroup = body.manualGroup;
    if ((participantKind !== "MEMBER" && participantKind !== "GUEST") ||
        typeof participantId !== "string" || !participantId ||
        typeof manualGroup !== "string" || !["A", "B", "C", "D", "E"].includes(manualGroup)) {
        throw new BowlerHiddenError("INVALID_MANUAL_GROUP", "수동 조는 A조부터 E조 중에서 선택해주세요.", 400);
    }
    const event = await prisma.teamEvent.findFirst({
        where: { id: eventId, teamId, team: { isActive: true, members: { some: { userId: actorUserId } } } },
        select: {
            draftGeneration: true, competitionEnabled: true,
            team: {
                select: {
                    ownerId: true, bowlerHiddenEnabled: true, User: { select: { id: true } },
                    members: { where: { userId: actorUserId }, take: 1, select: { id: true } },
                },
            },
            attendances: { where: { memberId: participantKind === "MEMBER" ? participantId : undefined }, select: { memberId: true } },
            guests: { where: { id: participantKind === "GUEST" ? participantId : undefined }, select: { id: true } },
            competitionTeams: {
                select: {
                    generation: true, captainMemberId: true,
                    participants: { select: { memberId: true } },
                },
            },
        },
    });
    if (!event) throw new BowlerHiddenError("EVENT_NOT_FOUND", "일정을 찾을 수 없습니다.", 404);
    if (!event.team.bowlerHiddenEnabled || !event.competitionEnabled) {
        throw new BowlerHiddenError("FEATURE_DISABLED", "Bowler Hidden 기능이 활성화되지 않은 팀입니다.", 404);
    }
    const isManager = event.team.ownerId === actorUserId || event.team.User.some((item) => item.id === actorUserId);
    const actorMemberId = event.team.members[0]?.id ?? null;
    const isOwnCaptainParticipant = participantKind === "MEMBER" && actorMemberId !== null && event.competitionTeams.some((team) =>
        team.generation === event.draftGeneration && team.captainMemberId === actorMemberId &&
        team.participants.some((participant) => participant.memberId === participantId),
    );
    if (!isManager && !isOwnCaptainParticipant) {
        throw new BowlerHiddenError("FORBIDDEN", "그룹 점수 지정 권한이 없습니다.", 403);
    }
    if (participantKind === "MEMBER") {
        if (!event.attendances.some((item) => item.memberId === participantId)) {
            throw new BowlerHiddenError("PARTICIPANT_NOT_FOUND", "참가자를 찾을 수 없습니다.", 404);
        }
        const result = await prisma.teamEventAttendance.updateMany({
            where: { eventId, memberId: participantId }, data: { manualGroup },
        });
        if (result.count !== 1) throw new BowlerHiddenError("PARTICIPANT_NOT_FOUND", "참가자를 찾을 수 없습니다.", 404);
    } else {
        if (!event.guests.some((guest) => guest.id === participantId)) {
            throw new BowlerHiddenError("PARTICIPANT_NOT_FOUND", "게스트를 찾을 수 없습니다.", 404);
        }
        const result = await prisma.teamEventGuest.updateMany({
            where: { id: participantId, eventId }, data: { manualGroup },
        });
        if (result.count !== 1) throw new BowlerHiddenError("PARTICIPANT_NOT_FOUND", "게스트를 찾을 수 없습니다.", 404);
    }
    return { participantKind, participantId, manualGroup, groupingSource: "MANUAL_OVERRIDE" };
}

async function completeGroupAssignment(actorUserId: string, teamId: string, eventId: string) {
    const state = await getBowlerHiddenCompetition(actorUserId, teamId, eventId);
    if (!state.participantPreview) throw new BowlerHiddenError("FORBIDDEN", "조 편성 완료 권한이 없습니다.", 403);
    if (!state.groupAssignmentComplete) {
        throw new BowlerHiddenError("GROUP_ASSIGNMENT_INCOMPLETE", `미배정 참가자가 ${state.missingGroupCount}명 있습니다.`, 409);
    }
    await prisma.$transaction(async (tx) => {
        const event = await tx.teamEvent.findFirst({
            where: { id: eventId, teamId, competitionType: "INDIVIDUAL", competitionStatus: { in: ["ATTENDANCE_OPEN", "GROUPS_READY"] } },
            select: {
                title: true, draftGeneration: true,
                attendances: { where: { status: "ATTENDING", memberId: { not: null } }, select: {
                    memberId: true, manualGroup: true, member: { select: { userId: true } },
                } },
            },
        });
        if (!event) throw new BowlerHiddenError("INVALID_COMPETITION_STATE", "현재 단계에서는 조 편성을 완료할 수 없습니다.", 409);
        const groupByUser = new Map(state.participantPreview!.flatMap((item) => item.participantKind === "MEMBER"
            ? [[item.participantId, item.effectiveGroup] as const] : []));
        const updated = await tx.teamEvent.updateMany({
            where: { id: eventId, teamId, competitionType: "INDIVIDUAL", competitionStatus: { in: ["ATTENDANCE_OPEN", "GROUPS_READY"] } },
            data: { competitionStatus: "GROUPS_READY" },
        });
        if (updated.count !== 1) throw new BowlerHiddenError("INVALID_COMPETITION_STATE", "현재 단계에서는 조 편성을 완료할 수 없습니다.", 409);
        await enqueueMobileNotifications(tx, event.attendances.flatMap((attendance) => {
            const group = groupByUser.get(attendance.memberId!); if (!group || !attendance.member) return [];
            return [{
                userId: attendance.member.userId,
                dedupeKey: `${MOBILE_NOTIFICATION_TYPES.individualGroupReady}:${eventId}:${event.draftGeneration}:${attendance.member.userId}`,
                type: MOBILE_NOTIFICATION_TYPES.individualGroupReady,
                title: "개인전 조 편성이 완료되었습니다",
                body: `${event.title} · ${group}조로 배정되었습니다.`,
                teamId, eventId, target: "INDIVIDUAL_GROUP" as const,
            }];
        }));
    });
    return { status: "GROUPS_READY", missingGroupCount: 0 };
}

const individualPublishInclude = {
    team: { select: { ownerId: true, bowlerHiddenEnabled: true, User: { select: { id: true } } } },
    attendances: {
        where: { status: "ATTENDING" }, orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
        include: { member: { select: { id: true, userId: true, alias: true, user: { select: { name: true } } } } },
    },
    guests: { orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }] },
} satisfies Prisma.TeamEventInclude;
type IndividualPublishEvent = Prisma.TeamEventGetPayload<{ include: typeof individualPublishInclude }>;

async function publishIndividual(actorUserId: string, teamId: string, eventId: string) {
    const existing = await prisma.teamEvent.findFirst({ where: { id: eventId, teamId }, include: individualPublishInclude });
    requireIndividualManager(existing, actorUserId);
    if (existing!.competitionStatus === "PUBLISHED") return { status: "PUBLISHED", alreadyPublished: true };
    const publishedAt = new Date();
    return prisma.$transaction(async (tx) => {
        const event = await tx.teamEvent.findFirst({ where: { id: eventId, teamId, competitionStatus: { not: "PUBLISHED" } }, include: individualPublishInclude });
        requireIndividualManager(event, actorUserId);
        if (event!.competitionStatus !== "GROUPS_READY") {
            throw new BowlerHiddenError("INVALID_COMPETITION_STATE", "조 편성을 완료한 뒤 경기 결과를 발표해주세요.", 409);
        }
        const participants = [
            ...event!.attendances.flatMap((item) => item.member ? [{
                participantId: `member:${item.member.id}`, memberId: item.member.id, guestId: null,
                userId: item.member.userId, name: item.member.alias?.trim() || item.member.user.name,
            }] : []),
            ...event!.guests.map((guest) => ({
                participantId: `guest:${guest.id}`, memberId: null, guestId: guest.id,
                userId: null, name: guest.name,
            })),
        ];
        if (participants.length === 0) throw new BowlerHiddenError("SCORES_INCOMPLETE", "참석 확정 참가자와 점수를 확인해주세요.", 409);
        const scoreRows = await tx.score.findMany({ where: {
            teamEventId: eventId, teamId, score: { gte: 0, lte: 300 },
        }, orderBy: [{ createdAt: "asc" }, { id: "asc" }], select: { userId: true, teamEventGuestId: true, score: true } });
        const byParticipant = new Map<string, number[]>();
        for (const row of scoreRows) {
            const participant = row.userId
                ? participants.find((item) => item.userId === row.userId)
                : participants.find((item) => item.guestId === row.teamEventGuestId);
            if (!participant) continue;
            const values = byParticipant.get(participant.participantId);
            if (values) values.push(row.score); else byParticipant.set(participant.participantId, [row.score]);
        }
        const expectedGameCount = event!.competitionGameCount;
        if (!expectedGameCount) {
            throw new BowlerHiddenError("GAME_COUNT_REQUIRED", "이 대회의 경기 게임 수를 먼저 설정해주세요.", 409);
        }
        if (participants.some((item) => (byParticipant.get(item.participantId)?.length ?? 0) !== expectedGameCount)) {
            throw new BowlerHiddenError("SCORES_INCOMPLETE", "모든 참가자의 경기 점수 입력을 완료해주세요.", 409);
        }
        const pointTable = await getPublicationPointTable(tx, event!);
        const rows = participants.map((participant) => {
            const scores = byParticipant.get(participant.participantId)!; return {
                participantId: participant.participantId, memberId: participant.memberId, guestId: participant.guestId, name: participant.name,
                scores, gameCount: scores.length, total: scores.reduce((sum, score) => sum + score, 0),
            };
        }).sort((left, right) => right.total - left.total || left.participantId.localeCompare(right.participantId))
            .map((row, index) => ({ rank: index + 1, ...row, average: Number((row.total / row.gameCount).toFixed(1)), points: seasonPointsForRank(pointTable, index + 1) }));
        const publication = await createSeasonPointPublication(tx, {
            event: event!, pointTable, publishedAt, resultSnapshot: { version: 1, rows },
            awards: memberSeasonAwards(rows, pointTable),
        });
        const updated = await tx.teamEvent.updateMany({ where: { id: eventId, competitionStatus: { not: "PUBLISHED" } }, data: { competitionStatus: "PUBLISHED" } });
        if (updated.count !== 1) throw new BowlerHiddenError("PUBLICATION_CONFLICT", "다른 발표 요청이 먼저 처리되었습니다.", 409);
        await enqueueCompetitionResultNotifications(tx, event!);
        return { status: "PUBLISHED", seasonId: publication.seasonId, publicationId: publication.publicationId };
    });
}

async function reopenIndividual(actorUserId: string, teamId: string, eventId: string) {
    const event = await prisma.teamEvent.findFirst({ where: { id: eventId, teamId }, include: individualPublishInclude });
    requireIndividualManager(event, actorUserId);
    if (event!.competitionStatus !== "PUBLISHED") throw new BowlerHiddenError("INVALID_COMPETITION_STATE", "발표된 개인전만 다시 열 수 있습니다.", 409);
    await prisma.$transaction(async (tx) => {
        await revokeSeasonPointPublication(tx, eventId, new Date(), event!.competitionMode === "OFFICIAL");
        const updated = await tx.teamEvent.updateMany({ where: { id: eventId, competitionStatus: "PUBLISHED" }, data: {
            competitionStatus: "GROUPS_READY", seasonPublicationRevision: { increment: 1 },
        } });
        if (updated.count !== 1) throw new BowlerHiddenError("PUBLICATION_CONFLICT", "개인전 발표 상태가 변경되었습니다.", 409);
        await recordEventAdminAudit(tx, {
            eventId, eventTitle: event!.title, teamId, actorUserId,
            action: "REOPEN_PUBLICATION", competitionType: "INDIVIDUAL",
            beforeStatus: "PUBLISHED", afterStatus: "GROUPS_READY",
            details: { publicationRevoked: true, legacyAction: true },
        });
    });
    return { status: "GROUPS_READY", publicationRevoked: true };
}

function requireIndividualManager(event: IndividualPublishEvent | null, actorUserId: string): asserts event is IndividualPublishEvent {
    if (!event) throw new BowlerHiddenError("EVENT_NOT_FOUND", "일정을 찾을 수 없습니다.", 404);
    if (!event.team.bowlerHiddenEnabled || !event.competitionEnabled || event.competitionType !== "INDIVIDUAL") throw new BowlerHiddenError("COMPETITION_NOT_AVAILABLE", "개인전 설정이 활성화되지 않았습니다.", 409);
    if (event.team.ownerId !== actorUserId && !event.team.User.some((item) => item.id === actorUserId)) throw new BowlerHiddenError("FORBIDDEN", "개인전 관리 권한이 없습니다.", 403);
}

function kstDateKey(value: Date) {
    return new Date(value.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
