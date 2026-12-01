export type ChargeType = "MONTHLY_DUES" | "EVENT_FEE" | "OTHER";
export type ChargeStatus = "DRAFT" | "OPEN" | "CLOSED" | "CANCELLED";
export type PaymentStatus = "UNPAID" | "PAID" | "WAIVED";
export type PaymentAction = "MARK_PAID" | "MARK_UNPAID" | "WAIVE" | "UNWAIVE";

export type Charge = {
    id: string;
    eventId: string | null;
    type: ChargeType;
    title: string;
    amount: number;
    dueDate: string | null;
    status: ChargeStatus;
    memo: string | null;
    createdAt: string;
    updatedAt: string;
};

export type ChargeSummary = {
    targetCount: number;
    paidCount: number;
    unpaidCount: number;
    waivedCount: number;
    expectedAmount: number;
    paidAmount: number;
    unpaidAmount: number;
    waivedAmount: number;
};

export type ChargeTarget = {
    id: string;
    targetType: "MEMBER" | "GUEST";
    memberId: string | null;
    displayName: string;
    amount: number;
    status: PaymentStatus;
    paidAt: string | null;
    audits: { id: string; action: string; actorDisplayName: string; createdAt: string; nextStatus: string }[];
};

/** Members get `myPayment`; owners and managers get `summary` and `targets`. */
export type ChargeView = {
    charge: Charge;
    myPayment?: { amount: number; status: PaymentStatus; paidAt: string | null } | null;
    summary?: ChargeSummary;
    targets?: ChargeTarget[];
};

export type PaymentAccountRow = {
    id: string;
    kind: "DUES" | "GAME_FEE";
    bankName: string;
    accountNumber: string;
    holderName: string;
    revision: number;
};

export const CHARGE_TYPE_LABELS: Record<ChargeType, string> = {
    MONTHLY_DUES: "월 회비",
    EVENT_FEE: "일정 게임비",
    OTHER: "기타 정산",
};

export const CHARGE_STATUS_LABELS: Record<ChargeStatus, string> = {
    DRAFT: "초안",
    OPEN: "납부 진행 중",
    CLOSED: "마감",
    CANCELLED: "취소",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
    UNPAID: "미납",
    PAID: "납부 완료",
    WAIVED: "면제",
};

export function won(value: number): string {
    return `${value.toLocaleString("ko-KR")}원`;
}

export function formatDue(date: string | null): string {
    if (!date) return "기한 없음";
    const [, m, d] = date.split("-").map(Number);
    return `${m}월 ${d}일까지`;
}
