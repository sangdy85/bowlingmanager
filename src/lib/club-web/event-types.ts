export type TeamRole = "OWNER" | "MANAGER" | "MEMBER";
export type AttendanceStatus = "UNANSWERED" | "ATTENDING" | "NOT_ATTENDING";
export type DrawMode = "BULK" | "INDIVIDUAL";
export type DrawStatus = "NOT_STARTED" | "OPEN" | "COMPLETED";
export type GameFeeStatus = "UNPAID" | "TRANSFER_REQUESTED" | "CASH_REQUESTED" | "TRANSFER_CONFIRMED" | "CASH_CONFIRMED";

export type PaymentAccount = { id: string; bankName: string; accountNumber: string; holderName: string; revision: number };

export type GameFee = {
    status: GameFeeStatus;
    revision: number;
    requestedAt: string | null;
    confirmedAt: string | null;
    account: { bankName: string; accountNumber: string; holderName: string } | null;
};

export type LaneAssignment = {
    id: string;
    memberId: string | null;
    guestId: string | null;
    name: string;
    laneNumber: number;
    position: number;
    label: string;
};

export type ClubEvent = {
    id: string;
    teamId: string;
    teamName: string;
    title: string;
    date: string;
    time: string | null;
    location: string;
    gameType: string | null;
    attendanceEnabled: boolean;
    competitionType: string | null;
    competitionMode: string | null;
    laneDrawEnabled: boolean;
    laneDrawMode: DrawMode;
    laneDrawStatus: DrawStatus;
    myRole: TeamRole;
    myAttendance: AttendanceStatus;
    counts: { attending: number; notAttending: number; unanswered: number; guests: number };
    gameFeeAccount: PaymentAccount | null;
    myGameFee: GameFee;
    bowlerHiddenEnabled: boolean;
    competition: null | {
        enabled: boolean;
        type: string | null;
        mode: string | null;
        status: string;
        rankPoints: { rank: number; points: number }[];
        teamGamePointTables: { gameNumber: number; points: { rank: number; points: number }[] }[];
        competitionStartAt: string | null;
        voteCloseAt: string | null;
        votingDurationMinutes: number;
        gameCount: number | null;
    };
    guests: { id: string; name: string }[];
    slots: { id: string; laneNumber: number; position: number }[];
    assignments: LaneAssignment[];
    myAssignment: LaneAssignment | null;
    attendance: { memberId: string; name: string; status: AttendanceStatus; gameFee: GameFee | null }[] | null;
    createdAt: string;
    updatedAt: string;
};

export const GAME_TYPES = [
    { value: "정기전", label: "정기전" },
    { value: "벙개", label: "벙개" },
    { value: "상주", label: "상주리그" },
    { value: "교류전", label: "교류전" },
    { value: "기타", label: "기타" },
] as const;

export const COMPETITION_LABELS: Record<string, string> = {
    INDIVIDUAL: "개인전",
    TEAM: "팀전",
    EVENT: "이벤트전",
};

export function canManage(role: TeamRole): boolean {
    return role === "OWNER" || role === "MANAGER";
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

export function formatEventDate(date: string, time?: string | null): string {
    const [y, m, d] = date.split("-").map(Number);
    const weekday = WEEKDAYS[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
    return `${m}월 ${d}일 (${weekday})${time ? ` ${time}` : ""}`;
}

export function todayKst(): string {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

export function dDayLabel(date: string): string {
    const today = Date.parse(`${todayKst()}T00:00:00Z`);
    const target = Date.parse(`${date}T00:00:00Z`);
    const diff = Math.round((target - today) / 86_400_000);
    if (diff === 0) return "오늘";
    if (diff > 0) return `D-${diff}`;
    return `${-diff}일 전`;
}

export const DRAW_STATUS_LABELS: Record<DrawStatus, string> = {
    NOT_STARTED: "추첨 전",
    OPEN: "추첨 진행 중",
    COMPLETED: "추첨 완료",
};

export const DRAW_MODE_LABELS: Record<DrawMode, string> = {
    BULK: "운영진 일괄 추첨",
    INDIVIDUAL: "회원이 직접 뽑기",
};

export const GAME_FEE_LABELS: Record<GameFeeStatus, string> = {
    UNPAID: "미납",
    TRANSFER_REQUESTED: "이체 확인 대기",
    CASH_REQUESTED: "현금 확인 대기",
    TRANSFER_CONFIRMED: "이체 완료",
    CASH_CONFIRMED: "현금 완료",
};
