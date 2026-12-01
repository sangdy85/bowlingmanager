export type CompetitionType = "INDIVIDUAL" | "TEAM" | "EVENT";

export type Season = {
    id: string;
    name: string;
    startDate: string;
    endDate: string;
    status: string;
    rankingMode: "DATA" | "IMAGE" | string;
    lifecycleStatus?: string;
};

export type PointEntry = {
    id: string;
    eventId: string | null;
    competitionType: string;
    competitionDate: string | null;
    competitionTitle: string;
    finalRank: number | null;
    points: number;
    month: number | null;
    participationStatus?: string;
    sourceType?: string;
    reason?: string | null;
    columnId?: string | null;
};

export type RankingRow = {
    rank: number;
    id: string;
    name: string;
    totalPoints: number;
    points: number;
    individualPoints: number;
    teamPoints: number;
    eventPoints: number;
    adjustmentPoints: number;
    openingBalancePoints: number;
    competitionsPlayed: number;
    attended: number;
    games: number;
    average: number;
    gold: number;
    silver: number;
    bronze: number;
    monthlyPoints: number[];
    monthlyHistory: PointEntry[][];
    entries: PointEntry[];
};

export type CompetitionColumn = {
    id: string;
    eventId: string | null;
    eventDate: string;
    month: number;
    competitionType: string;
    displayName: string;
};

export type RankingSnapshot = {
    id: string;
    revision: number;
    entries: { id: string; memberId: string | null; displayName: string; rank: number; totalPoints?: number | null }[];
    finalizedAt?: string;
    savedAt?: string;
};

export type SeasonRanking = {
    enabled: boolean;
    season: Season | null;
    seasons: Season[];
    competitionType: "ALL" | CompetitionType;
    rankingMode: string;
    rankingStyle: string;
    competitionColumns: CompetitionColumn[];
    rankingImages: { id: string; caption?: string | null; createdAt: string }[];
    explicitSeasonRanking: RankingSnapshot | null;
    rankings: RankingRow[];
    bowlerHiddenEnabled: boolean;
    myMemberId: string | null;
    finalRanking: RankingSnapshot | null;
};

export type SeasonFinalSummary = { id: string; seasonId: string; name: string; status: string; competitionMode: string };

export type SeasonFinalParticipant = {
    id: string;
    displayNameSnapshot: string;
    seed: number;
    seasonPointsSnapshot: number;
    finalPlacement: number | null;
};

export type SeasonFinalDetail = {
    id: string;
    name: string;
    status: string;
    competitionMode: string;
    season: { name: string } | null;
    canManage: boolean;
    canLock: boolean;
    participants: SeasonFinalParticipant[];
    nodes: {
        id: string;
        name: string;
        type: string;
        status: string;
        gameCount: number;
        entries: { participant: SeasonFinalParticipant }[];
        results: { participantId: string; rank: number; totalPins: number; average: number }[];
    }[];
};

export const COMPETITION_TYPE_LABELS: Record<string, string> = {
    INDIVIDUAL: "개인전",
    TEAM: "팀전",
    EVENT: "이벤트전",
};

export const FINAL_STATUS_LABELS: Record<string, string> = {
    DRAFT: "준비",
    LOCKED: "확정",
    READY: "경기 대기",
    IN_PROGRESS: "진행 중",
    COMPLETED: "완료",
};

export const FINAL_NODE_LABELS: Record<string, string> = {
    WILDCARD: "와일드카드",
    ROUND: "라운드",
    FINAL: "결승",
    LOSER_REVIVAL: "패자부활전",
    PLACEMENT: "순위결정전",
    SPECIAL: "특별전",
};

export function signed(value: number): string {
    return value > 0 ? `+${value}` : `${value}`;
}

export function entryLabel(entry: PointEntry): string {
    const type = COMPETITION_TYPE_LABELS[entry.competitionType] ?? entry.competitionType;
    if (entry.sourceType === "MANUAL_ADJUSTMENT") return `조정 ${signed(entry.points)}`;
    if (entry.sourceType === "LEGACY_OPENING_BALANCE") return `기존 누적 ${signed(entry.points)}`;
    if (entry.sourceType === "LEGACY_IMPORT") return `기존 ${type} ${entry.finalRank ?? "-"}위 ${signed(entry.points)}`;
    return `${type} ${entry.finalRank == null ? "-" : `${entry.finalRank}위`} ${signed(entry.points)}`;
}
