// Response shapes of the Bowler Hidden competition endpoints the website reads.
// Only the fields the web screens use are typed here; organizer-only fields are optional.

export type IndividualCompetition = {
    status: string;
    competitionMode: string | null;
    overall: {
        rank: number; participantId: string; memberId: string | null; guestId: string | null; name: string;
        scores: number[]; gameCount: number; total: number; average: number; points: number;
    }[];
    groupAssignments: { participantId: string; memberId: string | null; name: string; effectiveGroup: string | null }[] | null;
    myPreview: { memberId: string | null; finalGroup: string | null } | null;
    publishedAt?: string;
    /** Organizer only. */
    participantPreview?: GroupingPreview[] | null;
    missingGroupCount?: number;
    groupAssignmentComplete?: boolean;
};

export type GroupingPreview = {
    participantKind: "MEMBER" | "GUEST";
    participantId: string;
    name: string;
    gameSampleCount: number;
    recent50Average: number | null;
    recent12Average: number | null;
    autoGroupingScore: number | null;
    autoGroup: string | null;
    manualGroup: string | null;
    effectiveGroup: string | null;
};

export const GROUPS = ["A", "B", "C", "D", "E"] as const;

export type EventParticipant = { participantId: string; participantKind: string; memberId: string | null; guestId: string | null; name: string };

export type EventRankingRow = {
    rank: number; participantId: string; memberId: string | null; name: string;
    actualScore: number; voteCount: number; shareScore: number; voteBonus: number; finalScore: number; seasonPoint: number;
    selections?: { participantId: string; name: string; shareScore?: number }[];
};

export type EventCompetition = {
    status: string;
    competitionMode: string | null;
    canManage: boolean;
    isParticipant: boolean;
    myParticipantId: string | null;
    voteOpenAt?: string | null;
    voteCloseAt?: string | null;
    canVote?: boolean;
    serverNow?: string;
    participants?: EventParticipant[];
    voting?: { submittedCount: number; pendingCount: number; mySelections: string[]; submittedParticipantIds?: string[] };
    /** Organizer only. */
    scoreComplete?: boolean;
    finalPreview?: EventRankingRow[] | null;
    ballotDetails?: { voterParticipantId: string; voterName: string; proxy: boolean; choices: { participantId: string; name: string }[] }[] | null;
    reveal?: {
        revealedCount: number; totalCount: number; nextName?: string | null;
        revealed?: { participantId: string; name: string; actualScore: number; voteCount: number; voterNames: string[] }[];
    };
    ranking?: EventRankingRow[];
    myResult?: EventRankingRow | null;
    publishedAt?: string;
};

export type TeamCompetitionMember = {
    participantId: string; participantKind: string; memberId: string | null; guestId: string | null; name: string;
    assignmentType: string | null; laneSlot?: string | null;
};

export type TeamCompetition = {
    status: string;
    competitionMode: string | null;
    canManage: boolean;
    isCurrentCaptain: boolean;
    currentTurn: null | { pickNumber: number; roundNumber: number; competitionTeamId: string; captainMemberId: string; captainName: string };
    laneSlots?: { id: string; laneNumber: number; position: number }[];
    teams: {
        id: string; name: string; draftOrder: number; lanePriority?: number | null; teamHandicap: number; captainMemberId: string; captainName: string;
        members: TeamCompetitionMember[];
    }[];
    remainingParticipants: TeamCompetitionMember[];
    history: { id: string; pickNumber: number; pickType: string; teamName: string; selectedDisplayName: string | null }[];
    myTeam: string | null;
    results: {
        complete: boolean;
        teams: {
            competitionTeamId: string; name: string; totalPoints: number; appliedPins: number;
            finalRank: number | null; finalRankPreview?: number | null; seasonPoint?: number; seasonPointPreview?: number;
        }[];
        individual: { rank: number; participantId: string; name: string; competitionTeamId: string; scores: number[]; total: number; average: number | null }[];
    };
};

export const EVENT_STATUS_LABELS: Record<string, string> = {
    ATTENDANCE_OPEN: "참석 접수 중",
    EVENT_READY: "투표 준비",
    SCHEDULED: "투표 시작 전",
    VOTING_OPEN: "투표 진행 중",
    VOTING_CLOSED: "투표 마감",
    REVEALING: "결과 공개 중",
    FINAL_READY: "최종 결과 확인 중",
    PUBLISHED: "결과 발표",
};

export const TEAM_STATUS_LABELS: Record<string, string> = {
    ATTENDANCE_OPEN: "참석 접수 중",
    ATTENDANCE_LOCKED: "참석 마감 · 팀장 지정 중",
    DRAFT_READY: "드래프트 준비",
    DRAFT_IN_PROGRESS: "드래프트 진행 중",
    LUCKY_DRAW: "행운권 뽑기",
    TEAMS_FINALIZED: "팀 확정",
    LANES_ASSIGNED: "레인 배정 완료",
    PUBLISHED: "결과 발표",
};

export const INDIVIDUAL_STATUS_LABELS: Record<string, string> = {
    ATTENDANCE_OPEN: "참석 접수 중",
    GROUPS_READY: "조 편성 완료",
    PUBLISHED: "결과 발표",
};

export const EVENT_VOTE_PICKS = 3;

export function remainingLabel(closeAt: string | null | undefined, serverNow: string | null | undefined, clientNow = Date.now(), loadedAt = clientNow) {
    if (!closeAt) return null;
    const offset = serverNow ? new Date(serverNow).getTime() - loadedAt : 0;
    const ms = new Date(closeAt).getTime() - (clientNow + offset);
    if (ms <= 0) return "마감";
    const minutes = Math.ceil(ms / 60_000);
    if (minutes < 60) return `${minutes}분 남음`;
    const hours = Math.floor(minutes / 60);
    if (hours >= 48) return `${Math.floor(hours / 24)}일 남음`;
    return `${hours}시간 ${minutes % 60}분 남음`;
}
