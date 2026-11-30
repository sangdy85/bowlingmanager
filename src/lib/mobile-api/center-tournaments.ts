import prisma from "@/lib/prisma";
import { PUBLIC_ORIGIN } from "@/lib/public-web";
import { isKingPerfect } from "@/lib/king-perfect/rules";
import {
    calculateTournamentStatus,
    formatLane,
    getEffectiveRoundDate,
} from "@/lib/tournament-utils";
import { getIndividualLeaderboard, getLeagueLeaderboard } from "@/app/actions/league-leaderboard";
import { getChampRoundResults } from "@/app/actions/champ-results";

// Read-only views of center tournaments (상주리그 / 챔프전 / 이벤트전) for the app.
// Every status and ranking is derived with the same helpers the website uses,
// so the app never shows a different standing than the public pages.

export type CenterTournamentStatus = "UPCOMING" | "OPEN" | "CLOSED" | "ONGOING" | "FINISHED";

export const TOURNAMENT_TYPE_LABELS: Record<string, string> = {
    LEAGUE: "상주리그",
    CHAMP: "챔프전",
    EVENT: "이벤트전",
    CUSTOM: "특별 대회",
};

export const TOURNAMENT_STATUS_LABELS: Record<CenterTournamentStatus, string> = {
    UPCOMING: "진행 예정",
    OPEN: "모집 중",
    CLOSED: "접수 마감",
    ONGOING: "진행 중",
    FINISHED: "종료",
};

type RoundLike = {
    id: string;
    roundNumber: number;
    date: Date | null;
    registrationStart: Date | null;
};

type TournamentLike = {
    id: string;
    name: string;
    type: string;
    status: string;
    startDate: Date;
    endDate: Date;
    leagueTime: string | null;
    settings: string | null;
    leagueRounds: RoundLike[];
};

export function parseTournamentSettings(settings: string | null | undefined): Record<string, any> {
    if (!settings) return {};
    try {
        const parsed = JSON.parse(settings);
        return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
    } catch {
        return {};
    }
}

export function roundStatus(tournament: TournamentLike, round: RoundLike, now: Date): CenterTournamentStatus {
    const settings = parseTournamentSettings(tournament.settings);
    const effectiveDate = getEffectiveRoundDate(round.date || tournament.startDate, tournament.leagueTime);
    return calculateTournamentStatus(
        effectiveDate,
        round.registrationStart || settings.registrationStart || null,
        tournament.type === "EVENT" ? (round.date || tournament.startDate) : null,
        tournament.type === "EVENT" ? tournament.status : undefined,
        now,
    ) as CenterTournamentStatus;
}

// Mirrors the header status on /centers/[id] and the tournament detail page.
export function tournamentStatus(tournament: TournamentLike, now: Date, hasStarted = false): CenterTournamentStatus {
    const settings = parseTournamentSettings(tournament.settings);
    if (tournament.status === "FINISHED") return "FINISHED";
    const overall = calculateTournamentStatus(
        tournament.startDate, settings.registrationStart || null, tournament.endDate, tournament.status, now,
    ) as CenterTournamentStatus;
    if ((tournament.type !== "CHAMP" && tournament.type !== "LEAGUE") || tournament.leagueRounds.length === 0) {
        return overall;
    }
    const statuses = tournament.leagueRounds.map(round => {
        const effectiveDate = getEffectiveRoundDate(round.date, tournament.leagueTime);
        return calculateTournamentStatus(effectiveDate, round.registrationStart, null, undefined, now);
    });
    if (statuses.every(status => status === "FINISHED") && overall === "FINISHED") return "FINISHED";
    if (hasStarted || statuses.some(status => status === "ONGOING" || status === "OPEN" || status === "CLOSED")) return "ONGOING";
    if (statuses.some(status => status === "UPCOMING") || overall !== "FINISHED") return "UPCOMING";
    return "FINISHED";
}

// The website hides legacy duplicate rows that share a name; keep the richer one.
export function dedupeTournamentsByName<T extends TournamentLike>(tournaments: T[]): T[] {
    const byName = new Map<string, T>();
    for (const tournament of tournaments) {
        const existing = byName.get(tournament.name);
        if (!existing) {
            byName.set(tournament.name, tournament);
            continue;
        }
        const score = tournament.leagueRounds.length + (tournament.settings ? 10 : 0);
        const existingScore = existing.leagueRounds.length + (existing.settings ? 10 : 0);
        if (score > existingScore || (score === existingScore && tournament.startDate.getTime() > existing.startDate.getTime())) {
            byName.set(tournament.name, tournament);
        }
    }
    return Array.from(byName.values());
}

function nextInteractiveRound<R extends RoundLike>(tournament: TournamentLike, leagueRounds: R[], now: Date) {
    const rounds = leagueRounds.map(round => ({ round, status: roundStatus(tournament, round, now) }));
    return rounds.find(item => item.status === "OPEN" || item.status === "CLOSED" || item.status === "ONGOING")
        || rounds.find(item => item.status === "UPCOMING")
        || null;
}

export function tournamentWebUrl(centerId: string, tournamentId: string, suffix = "") {
    return `${PUBLIC_ORIGIN}/centers/${encodeURIComponent(centerId)}/tournaments/${encodeURIComponent(tournamentId)}${suffix}`;
}

export function absoluteAttachmentUrl(url: string) {
    if (/^https:\/\//i.test(url)) return url;
    if (url.startsWith("/")) return `${PUBLIC_ORIGIN}${url}`;
    return null;
}

function kstDateTimeLabel(value: unknown) {
    if (!value) return null;
    const date = new Date(String(value));
    if (Number.isNaN(date.getTime())) return null;
    return date.toLocaleString("ko-KR", {
        timeZone: "Asia/Seoul", year: "numeric", month: "long", day: "numeric",
        weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
    });
}

// Same items, in the same order, as the 대회 요강 card on the website.
export function tournamentInfoItems(tournament: { type: string; startDate: Date; leagueTime: string | null; entryFee: number; settings: string | null }) {
    const s = parseTournamentSettings(tournament.settings);
    const gameMode = typeof s.gameMode === "string" ? s.gameMode : "";
    const items: Array<{ label: string; value: unknown }> = [
        { label: "일시", value: tournament.type === "EVENT" ? (kstDateTimeLabel(tournament.startDate) || "일정 미정") : s.startDateText },
        { label: "대회 시간", value: tournament.type === "EVENT" ? null : tournament.leagueTime },
        { label: "접수 시작", value: kstDateTimeLabel(s.registrationStart) },
        { label: "진행 모드", value: gameMode === "INDIVIDUAL" ? "개인전" : gameMode.startsWith("TEAM_") ? `${gameMode.split("_")[1]}인조 전` : null },
        { label: "경기 방식", value: s.gameMethod },
        { label: "참가 대상", value: s.target },
        { label: "참가비", value: s.entryFeeText || (tournament.entryFee > 0 ? `${tournament.entryFee.toLocaleString("ko-KR")}원` : null) },
        { label: "입금계좌", value: s.bankAccount },
        { label: "핸디 적용", value: s.handicapInfo },
        { label: "마이너스 핸디", value: s.minusHandicapInfo },
        { label: "대회 패턴", value: s.pattern },
        { label: "왕중왕전", value: s.hasGrandFinale === "CUMULATIVE" ? "있음 (포인트 누적)" : s.hasGrandFinale === "WINNERS" ? "있음 (입상자 선정)" : null },
    ];
    return items
        .filter(item => typeof item.value === "string" && item.value.trim().length > 0)
        .map(item => ({ label: item.label, value: String(item.value).trim() }));
}

const tournamentListSelect = {
    id: true,
    name: true,
    type: true,
    status: true,
    startDate: true,
    endDate: true,
    leagueTime: true,
    settings: true,
    maxParticipants: true,
    leagueRounds: {
        orderBy: { roundNumber: "asc" as const },
        select: { id: true, roundNumber: true, date: true, registrationStart: true, _count: { select: { participants: true } } },
    },
    _count: { select: { registrations: true } },
};

export async function listMobileCenters(userId: string, now = new Date()) {
    const [centers, memberships] = await Promise.all([
        prisma.bowlingCenter.findMany({
            orderBy: { name: "asc" },
            select: { id: true, name: true, address: true, tournaments: { select: tournamentListSelect } },
        }),
        prisma.centerMember.findMany({ where: { userId }, select: { centerId: true } }),
    ]);
    const memberCenterIds = new Set(memberships.map(row => row.centerId));
    const items = centers.map(center => {
        const tournaments = dedupeTournamentsByName(center.tournaments as any[]);
        const activeTournamentCount = tournaments.filter(tournament => tournamentStatus(tournament, now) !== "FINISHED").length;
        return {
            id: center.id,
            name: center.name,
            address: center.address,
            isMember: memberCenterIds.has(center.id),
            activeTournamentCount,
        };
    });
    items.sort((left, right) => Number(right.isMember) - Number(left.isMember) || left.name.localeCompare(right.name, "ko"));
    return { items };
}

export async function getMobileCenter(userId: string, centerId: string, now = new Date()) {
    const center = await prisma.bowlingCenter.findUnique({
        where: { id: centerId },
        select: {
            id: true, name: true, address: true, phone: true, description: true,
            tournaments: {
                orderBy: { startDate: "desc" },
                select: {
                    ...tournamentListSelect,
                    registrations: { where: { userId }, select: { id: true, roundParticipations: { select: { roundId: true } } } },
                },
            },
        },
    });
    if (!center) return null;
    const membership = await prisma.centerMember.findUnique({
        where: { userId_centerId: { userId, centerId } },
        select: { Team: { select: { name: true } } },
    });
    const tournaments = dedupeTournamentsByName(center.tournaments as any[]).map((tournament: any) => {
        const status = tournamentStatus(tournament, now);
        const nextRound = tournament.type === "EVENT" ? null : nextInteractiveRound(tournament, tournament.leagueRounds as Array<RoundLike & { _count: { participants: number } }>, now);
        const registeredRoundIds = new Set<string>((tournament.registrations[0]?.roundParticipations || []).map((row: any) => row.roundId));
        return {
            id: tournament.id,
            name: tournament.name,
            type: tournament.type,
            typeLabel: TOURNAMENT_TYPE_LABELS[tournament.type] || "대회",
            status,
            statusLabel: TOURNAMENT_STATUS_LABELS[status],
            startDate: tournament.startDate.toISOString(),
            endDate: tournament.endDate.toISOString(),
            roundCount: tournament.leagueRounds.length,
            participantCount: tournament._count.registrations,
            maxParticipants: tournament.maxParticipants,
            isRegistered: tournament.registrations.length > 0,
            isSpecial: isKingPerfect(tournament.type, tournament.settings),
            nextRound: nextRound ? {
                id: nextRound.round.id,
                roundNumber: nextRound.round.roundNumber,
                date: (getEffectiveRoundDate(nextRound.round.date, tournament.leagueTime) || nextRound.round.date)?.toISOString() || null,
                status: nextRound.status,
                statusLabel: TOURNAMENT_STATUS_LABELS[nextRound.status],
                participantCount: nextRound.round._count.participants,
                isRegistered: registeredRoundIds.has(nextRound.round.id),
            } : null,
        };
    });
    const order: Record<CenterTournamentStatus, number> = { OPEN: 0, CLOSED: 1, ONGOING: 2, UPCOMING: 3, FINISHED: 4 };
    tournaments.sort((left, right) => order[left.status] - order[right.status]);
    return {
        id: center.id,
        name: center.name,
        address: center.address,
        phone: center.phone,
        description: center.description,
        membership: membership ? { teamName: membership.Team?.name || null } : null,
        webUrl: `${PUBLIC_ORIGIN}/centers/${encodeURIComponent(center.id)}`,
        tournaments,
    };
}

export async function getMobileCenterTournament(userId: string, centerId: string, tournamentId: string, now = new Date()) {
    const tournament = await prisma.tournament.findUnique({
        where: { id: tournamentId },
        select: {
            id: true, name: true, description: true, type: true, status: true, centerId: true,
            startDate: true, endDate: true, leagueTime: true, entryFee: true, settings: true, maxParticipants: true,
            center: { select: { id: true, name: true, address: true } },
            attachments: { orderBy: { createdAt: "desc" }, select: { id: true, name: true, url: true, type: true } },
            _count: { select: { registrations: true } },
            registrations: { where: { userId }, select: { id: true, roundParticipations: { select: { roundId: true, lane: true, isManual: true } } } },
            leagueRounds: {
                orderBy: { roundNumber: "asc" },
                select: {
                    id: true, roundNumber: true, date: true, registrationStart: true,
                    _count: { select: { participants: true, individualScores: true } },
                    matchups: { select: { status: true, _count: { select: { individualScores: true } } } },
                },
            },
        },
    });
    if (!tournament || tournament.centerId !== centerId) return null;
    const hasStarted = tournament.leagueRounds.some(round => round.matchups.some(matchup => matchup.status !== "PENDING"));
    const status = tournamentStatus(tournament as any, now, hasStarted);
    const settings = parseTournamentSettings(tournament.settings);
    const myParticipations = new Map((tournament.registrations[0]?.roundParticipations || []).map(row => [row.roundId, row]));
    const isLeague = tournament.type === "LEAGUE";
    const special = isKingPerfect(tournament.type, tournament.settings);
    return {
        id: tournament.id,
        name: tournament.name,
        type: tournament.type,
        typeLabel: TOURNAMENT_TYPE_LABELS[tournament.type] || "대회",
        status,
        statusLabel: TOURNAMENT_STATUS_LABELS[status],
        description: tournament.description,
        startDate: tournament.startDate.toISOString(),
        endDate: tournament.endDate.toISOString(),
        entryFee: tournament.entryFee,
        participantCount: tournament._count.registrations,
        maxParticipants: tournament.maxParticipants,
        center: tournament.center,
        isRegistered: tournament.registrations.length > 0,
        isSpecial: special,
        infoItems: tournamentInfoItems(tournament),
        attachments: tournament.attachments.flatMap(attachment => {
            const url = absoluteAttachmentUrl(attachment.url);
            return url ? [{ id: attachment.id, name: attachment.name, url, type: attachment.type }] : [];
        }),
        hasTeamLeaderboard: isLeague,
        hasIndividualLeaderboard: isLeague,
        grandFinale: settings.hasGrandFinale === "CUMULATIVE" || settings.hasGrandFinale === "WINNERS" ? settings.hasGrandFinale : null,
        webUrl: tournamentWebUrl(centerId, tournamentId),
        rounds: special ? [] : tournament.leagueRounds.map(round => {
            const mine = myParticipations.get(round.id);
            const roundState = roundStatus(tournament as any, round, now);
            const hasResults = isLeague
                ? round.matchups.some(matchup => matchup.status === "FINISHED" || matchup._count.individualScores > 0)
                : round._count.individualScores > 0;
            return {
                id: round.id,
                roundNumber: round.roundNumber,
                label: isLeague ? `${round.roundNumber}주차` : tournament.type === "EVENT" ? "경기" : `${round.roundNumber}회차`,
                date: (getEffectiveRoundDate(round.date || tournament.startDate, tournament.leagueTime) || round.date)?.toISOString() || null,
                status: roundState,
                statusLabel: TOURNAMENT_STATUS_LABELS[roundState],
                participantCount: round._count.participants,
                hasResults,
                isRegistered: Boolean(mine),
                myLane: mine && mine.lane ? formatLane(mine.lane, mine.isManual) : null,
            };
        }),
    };
}

async function findLeagueTournament(centerId: string, tournamentId: string) {
    const tournament = await prisma.tournament.findUnique({
        where: { id: tournamentId },
        select: { id: true, name: true, centerId: true, type: true },
    });
    if (!tournament || tournament.centerId !== centerId || tournament.type !== "LEAGUE") return null;
    return tournament;
}

const toNumber = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);

function awardRows(rows: any[] | undefined, kind: "team" | "individual", metric: "average" | "highSeries" | "highGame") {
    return (rows || []).map((row, index) => {
        const games = kind === "team" ? toNumber(row.matchCount) * 3 || toNumber(row.gamesPlayed) : toNumber(row.totalGames);
        const value = metric === "average"
            ? (kind === "team" ? (toNumber(row.matchCount) ? toNumber(row.totalPinfall) / toNumber(row.matchCount) : 0) : (games ? toNumber(row.totalPinfall) / games : 0))
            : toNumber(row[metric]);
        return {
            rank: index + 1,
            name: String(kind === "team" ? row.name : row.playerName || "-"),
            teamName: kind === "team" ? null : String(row.teamName || "-"),
            value: Math.round(value * 10) / 10,
        };
    });
}

export function shapeTeamLeaderboard(data: any, userTeamIds: string[] = []) {
    const mine = new Set(userTeamIds);
    return {
        currentRound: toNumber(data?.metadata?.currentRound),
        reportNotice: data?.metadata?.reportNotice || null,
        standings: (data?.teamStandings || []).map((team: any, index: number) => {
            const games = toNumber(team.gamesPlayed);
            return {
                rank: index + 1,
                teamId: String(team.id),
                name: String(team.name),
                wins: toNumber(team.wins),
                draws: toNumber(team.draws),
                losses: toNumber(team.losses),
                points: toNumber(team.points),
                totalPinfall: toNumber(team.totalPinfall),
                average: games ? Math.round((toNumber(team.totalPinfall) / games) * 10) / 10 : 0,
                highSeries: toNumber(team.highSeries),
                highGame: toNumber(team.highGame),
                lastRoundScore: toNumber(team.lastRoundScore),
                isMine: mine.has(String(team.id)),
            };
        }),
        awards: {
            team: {
                average: awardRows(data?.awards?.team?.average, "team", "average"),
                highSeries: awardRows(data?.awards?.team?.highSeries, "team", "highSeries"),
                highGame: awardRows(data?.awards?.team?.highGame, "team", "highGame"),
            },
            individual: {
                average: awardRows(data?.awards?.individual?.average, "individual", "average"),
                highSeries: awardRows(data?.awards?.individual?.highSeries, "individual", "highSeries"),
                highGame: awardRows(data?.awards?.individual?.highGame, "individual", "highGame"),
            },
        },
    };
}

function playerRow(player: any, userId: string) {
    const games = toNumber(player.gamesCount);
    return {
        name: String(player.name || "-"),
        teamName: player.teamName ? String(player.teamName) : null,
        games,
        handicap: toNumber(player.handicap),
        totalPins: toNumber(player.totalHandicappedPins),
        average: games ? Math.round((toNumber(player.totalHandicappedPins) / games) * 10) / 10 : 0,
        rawAverage: games ? Math.round((toNumber(player.totalRawPins) / games) * 10) / 10 : 0,
        highSeries: toNumber(player.highSeries),
        highGame: toNumber(player.highGame),
        isMe: Boolean(userId && player.userId === userId),
    };
}

export function shapeIndividualLeaderboard(data: any, userId: string) {
    return {
        currentRound: toNumber(data?.metadata?.currentRound),
        totalPossibleGames: toNumber(data?.metadata?.totalPossibleGames),
        avgMinParticipationPct: toNumber(data?.metadata?.avgMinParticipationPct),
        top: (data?.top30 || []).map((player: any, index: number) => ({ rank: index + 1, ...playerRow(player, userId) })),
        teams: (data?.teams || []).map((team: any, index: number) => ({
            rank: index + 1,
            teamId: String(team.teamId ?? ""),
            name: String(team.teamName || "-"),
            players: (team.players || []).map((player: any, playerIndex: number) => ({ rank: playerIndex + 1, ...playerRow(player, userId) })),
        })),
    };
}

export async function getMobileTeamLeaderboard(userId: string, centerId: string, tournamentId: string) {
    const tournament = await findLeagueTournament(centerId, tournamentId);
    if (!tournament) return null;
    const [data, memberships] = await Promise.all([
        getLeagueLeaderboard(tournamentId),
        prisma.teamMember.findMany({ where: { userId }, select: { teamId: true } }),
    ]);
    return {
        tournament: { id: tournament.id, name: tournament.name },
        webUrl: tournamentWebUrl(centerId, tournamentId, "/leaderboard"),
        ...shapeTeamLeaderboard(data, memberships.map(row => row.teamId)),
    };
}

export async function getMobileIndividualLeaderboard(userId: string, centerId: string, tournamentId: string) {
    const tournament = await findLeagueTournament(centerId, tournamentId);
    if (!tournament) return null;
    const data = await getIndividualLeaderboard(tournamentId);
    return {
        tournament: { id: tournament.id, name: tournament.name },
        webUrl: tournamentWebUrl(centerId, tournamentId, "/individual-leaderboard"),
        ...shapeIndividualLeaderboard(data, userId),
    };
}

type ScoreLine = { teamId: string; teamSquad: string | null; handicap: number; score1: number; score2: number; score3: number; playerName: string | null; userId: string | null; User?: { name: string | null } | null };

// Team game totals exactly as RoundResultSummary renders them on the website.
export function leagueTeamGames(
    scores: ScoreLine[],
    options: { teamHandicapLimit: number | null; manualPenalty: number; storedGames: Array<number | null>; useStoredTeamTotals: boolean },
) {
    const rawHandicap = scores.reduce((sum, score) => sum + (score.handicap || 0), 0);
    const limit = options.teamHandicapLimit;
    const handicap = limit !== null && rawHandicap > limit ? limit : rawHandicap;
    const excess = Math.max(0, rawHandicap - handicap);
    const calculated = ([1, 2, 3] as const).map(game =>
        scores.reduce((sum, score) => sum + Math.min((score[`score${game}`] || 0) + (score.handicap || 0), 300), 0) - excess + options.manualPenalty,
    );
    const useStored = options.useStoredTeamTotals && options.storedGames.every(value => typeof value === "number" && Number.isFinite(value));
    return { games: useStored ? options.storedGames.map(Number) : calculated, handicap };
}

function recordLabel(points: number | null) {
    if (points === null || points === undefined) return null;
    const wins = Math.floor(points);
    const draws = points % 1 === 0.5 ? 1 : 0;
    const losses = Math.max(0, 4 - (wins + draws));
    return `${wins}승${draws > 0 ? `${draws}무` : ""}${losses}패`;
}

async function getLeagueRoundView(round: any, userId: string) {
    const tournament = round.tournament;
    const settings = parseTournamentSettings(tournament.settings);
    const teamHandicapLimitRaw = tournament.teamHandicapLimit ?? settings.teamHandicapLimit;
    const teamHandicapLimit = teamHandicapLimitRaw === undefined || teamHandicapLimitRaw === null ? null : Number(teamHandicapLimitRaw);
    const manualTeamHandicaps = parseTournamentSettings(tournament.manualTeamHandicaps);
    const useStoredTeamTotals = settings.historicalImport?.useStoredTeamTotals === true;
    const laneStart = (lanes: string | null) => parseInt(lanes?.split("-")[0] || "0", 10) || 0;
    const matchups = [...round.matchups].sort((a: any, b: any) => laneStart(a.lanes) - laneStart(b.lanes)).map((matchup: any) => {
        const side = (key: "A" | "B") => {
            const teamId = matchup[`team${key}Id`];
            const squad = matchup[`team${key}Squad`] || null;
            const team = matchup[`team${key}`];
            const scores: ScoreLine[] = matchup.individualScores.filter((score: ScoreLine) => score.teamId === teamId && (score.teamSquad || null) === squad);
            const { games, handicap } = leagueTeamGames(scores, {
                teamHandicapLimit: Number.isFinite(teamHandicapLimit) ? teamHandicapLimit : null,
                manualPenalty: Number(manualTeamHandicaps[teamId || ""] || 0),
                storedGames: [matchup[`score${key}1`], matchup[`score${key}2`], matchup[`score${key}3`]],
                useStoredTeamTotals,
            });
            const points = matchup[`points${key}`];
            const laneParts = (matchup.lanes || "").split("-");
            return {
                teamId,
                name: team ? `${team.name}${squad ? ` (${squad})` : ""}` : "미정",
                lane: (key === "A" ? laneParts[0] : laneParts[1]) || null,
                points: typeof points === "number" ? points : null,
                record: recordLabel(typeof points === "number" ? points : null),
                handicap,
                games,
                total: games.reduce((sum, value) => sum + value, 0),
                players: scores.map(score => {
                    const raw = [score.score1 || 0, score.score2 || 0, score.score3 || 0];
                    return {
                        name: score.playerName || score.User?.name || "-",
                        handicap: score.handicap || 0,
                        games: raw,
                        series: raw.reduce((sum, value) => sum + value, 0),
                        isMe: Boolean(userId && score.userId === userId),
                    };
                }),
            };
        };
        return { id: matchup.id, lanes: matchup.lanes || null, status: matchup.status, teamA: side("A"), teamB: side("B") };
    });
    return { kind: "LEAGUE" as const, matchups };
}

export function shapeChampResults(data: any, userRegistrationId: string | null) {
    const gameCount = Math.max(1, toNumber(data?.gameCount) || 3);
    return {
        gameCount,
        results: (data?.results || []).map((row: any, index: number) => {
            const games = Array.from({ length: gameCount }, (_, offset) => toNumber(row.gameScores?.[offset + 1]));
            return {
                rank: index + 1,
                name: String(row.name || "-"),
                teamName: row.team && row.team !== "-" ? String(row.team) : null,
                lane: row.lane ? formatLane(row.lane) : null,
                handicap: toNumber(row.handicap),
                games,
                total: toNumber(row.total),
                isFemaleChamp: Boolean(row.isFemaleChamp),
                isMe: Boolean(userRegistrationId && row.registrationId === userRegistrationId),
            };
        }),
    };
}

export function laneAssignments(participants: any[], userId: string) {
    return participants
        .filter(participant => participant.lane)
        .sort((a, b) => a.lane - b.lane)
        .map(participant => ({
            lane: formatLane(participant.lane, participant.isManual),
            laneNumber: Math.floor(participant.lane / 10),
            name: participant.registration?.user?.name || participant.registration?.guestName || "-",
            teamName: participant.registration?.guestTeamName || participant.registration?.team?.name || null,
            isMe: Boolean(userId && participant.registration?.userId === userId),
        }));
}

export async function getMobileCenterRound(userId: string, centerId: string, tournamentId: string, roundId: string, now = new Date()) {
    const round = await prisma.leagueRound.findUnique({
        where: { id: roundId },
        include: {
            tournament: {
                select: {
                    id: true, name: true, type: true, status: true, centerId: true, settings: true, startDate: true, endDate: true,
                    leagueTime: true, teamHandicapLimit: true, manualTeamHandicaps: true,
                },
            },
            participants: {
                select: {
                    id: true, lane: true, isManual: true, registrationId: true,
                    registration: {
                        select: {
                            userId: true, guestName: true, guestTeamName: true,
                            user: { select: { name: true } }, team: { select: { name: true } },
                        },
                    },
                },
            },
            matchups: {
                include: {
                    teamA: { select: { id: true, name: true } },
                    teamB: { select: { id: true, name: true } },
                    individualScores: {
                        orderBy: { id: "asc" },
                        select: {
                            teamId: true, teamSquad: true, userId: true, playerName: true, handicap: true,
                            score1: true, score2: true, score3: true, User: { select: { name: true } },
                        },
                    },
                },
            },
        },
    });
    if (!round || round.tournamentId !== tournamentId || round.tournament.centerId !== centerId) return null;
    const tournament = round.tournament;
    if (isKingPerfect(tournament.type, tournament.settings)) return null;
    const status = roundStatus({ ...tournament, leagueRounds: [] } as any, round, now);
    const isLeague = tournament.type === "LEAGUE";
    const myParticipant = round.participants.find(participant => participant.registration?.userId === userId) || null;
    const header = {
        id: round.id,
        roundNumber: round.roundNumber,
        label: isLeague ? `${round.roundNumber}주차` : tournament.type === "EVENT" ? "경기 결과" : `${round.roundNumber}회차`,
        date: (getEffectiveRoundDate(round.date || tournament.startDate, tournament.leagueTime) || round.date)?.toISOString() || null,
        status,
        statusLabel: TOURNAMENT_STATUS_LABELS[status],
        tournament: { id: tournament.id, name: tournament.name, type: tournament.type },
        participantCount: round.participants.length,
        myLane: myParticipant?.lane ? formatLane(myParticipant.lane, myParticipant.isManual) : null,
        webUrl: tournamentWebUrl(centerId, tournamentId, `/rounds/${encodeURIComponent(round.id)}/results`),
    };
    if (isLeague) {
        return { ...header, league: await getLeagueRoundView(round, userId), champ: null, lanes: [] };
    }
    const champ = shapeChampResults(await getChampRoundResults(round.id), myParticipant?.registrationId || null);
    return { ...header, league: null, champ, lanes: laneAssignments(round.participants, userId) };
}
