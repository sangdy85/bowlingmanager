'use client';

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import styles from "../club.module.css";
import { clubApi, errorMessage } from "@/lib/club-web/api";
import {
    type ChargeStatus, type ChargeTarget, type ChargeView, type PaymentAction, type PaymentStatus,
    CHARGE_STATUS_LABELS, CHARGE_TYPE_LABELS, formatDue, PAYMENT_STATUS_LABELS, won,
} from "@/lib/club-web/finance-types";
import type { TeamRole } from "@/lib/club-web/event-types";
import { PaymentBadge } from "./FinanceOverview";

type Filter = PaymentStatus | "ALL";

export default function ChargeDetail({ teamId, chargeId }: { teamId: string; chargeId: string }) {
    const base = `/teams/${teamId}/finance/charges/${chargeId}`;
    const [view, setView] = useState<(ChargeView & { role: TeamRole }) | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [filter, setFilter] = useState<Filter>("UNPAID");

    const reload = useCallback(async () => {
        try {
            setView(await clubApi<ChargeView & { role: TeamRole }>(base));
        } catch (err) {
            setError(errorMessage(err));
        }
    }, [base]);

    useEffect(() => { void reload(); }, [reload]);

    const run = async (key: string, action: () => Promise<unknown>, success?: string) => {
        setBusy(key);
        setError(null);
        setNotice(null);
        try {
            await action();
            if (success) setNotice(success);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            await reload();
            setBusy(null);
        }
    };

    if (!view) return error ? <div className={styles.error}>{error}</div> : <div className={styles.empty}>불러오는 중…</div>;

    const { charge } = view;
    const manager = view.role === "OWNER" || view.role === "MANAGER";
    const setStatus = (status: ChargeStatus, label: string) => {
        if (!window.confirm(`${label}할까요?`)) return;
        void run(`status:${status}`, () => clubApi(base, { method: "PATCH", body: { status } }));
    };
    const targets = (view.targets ?? []).filter((item) => filter === "ALL" || item.status === filter);

    return (
        <div className={styles.stack}>
            <section className={styles.card}>
                <div className={styles.row} style={{ marginBottom: "0.4rem" }}>
                    <span className={styles.badge}>{CHARGE_TYPE_LABELS[charge.type]}</span>
                    <span className={`${styles.badge} ${charge.status === "OPEN" ? styles.badgePrimary : ""}`}>{CHARGE_STATUS_LABELS[charge.status]}</span>
                </div>
                <div className={styles.spread}>
                    <h1 className={styles.title}>{charge.title}</h1>
                    {manager && (charge.status === "DRAFT" || charge.status === "OPEN") && (
                        <Link href={`/team/${teamId}/finance/${chargeId}/edit`} className={styles.button}>수정</Link>
                    )}
                </div>
                <p className={styles.muted} style={{ margin: "0.4rem 0 0" }}>{won(charge.amount)} · {formatDue(charge.dueDate)}</p>
                {charge.memo && <p style={{ margin: "0.6rem 0 0", whiteSpace: "pre-wrap" }}>{charge.memo}</p>}
                {charge.eventId && (
                    <Link href={`/team/${teamId}/events/${charge.eventId}`} className={styles.backLink} style={{ display: "inline-block", marginTop: "0.6rem" }}>연결된 일정 보기 →</Link>
                )}
            </section>

            {error && <div className={styles.error} role="alert">{error}</div>}
            {notice && <div className={styles.notice}>{notice}</div>}

            {!manager && (
                <section className={styles.card}>
                    <h2 className={styles.cardTitle}>
                        <span>내 납부 상태</span>
                        {view.myPayment && <PaymentBadge status={view.myPayment.status} />}
                    </h2>
                    {view.myPayment ? (
                        <p className={styles.muted} style={{ margin: 0 }}>
                            {won(view.myPayment.amount)}
                            {view.myPayment.status === "UNPAID" ? " · 입금 후 운영진이 확인하면 완료로 바뀝니다." : ""}
                        </p>
                    ) : (
                        <p className={styles.muted} style={{ margin: 0 }}>이 회비의 납부 대상이 아닙니다.</p>
                    )}
                </section>
            )}

            {manager && view.summary && (
                <section className={styles.card}>
                    <h2 className={styles.cardTitle}>납부 현황</h2>
                    <div className={styles.counts}>
                        {([
                            ["UNPAID", "미납", view.summary.unpaidCount],
                            ["PAID", "납부", view.summary.paidCount],
                            ["WAIVED", "면제", view.summary.waivedCount],
                            ["ALL", "전체", view.summary.targetCount],
                        ] as const).map(([key, label, count]) => (
                            <button key={key} type="button" className={styles.countCell} data-active={filter === key}
                                style={{ border: 0, cursor: "pointer" }} onClick={() => setFilter(key)}>
                                <strong>{count}</strong><span>{label}</span>
                            </button>
                        ))}
                    </div>
                    <p className={`${styles.muted} ${styles.small}`} style={{ margin: "0.6rem 0 0" }}>
                        걷힌 금액 {won(view.summary.paidAmount)} / 예정 {won(view.summary.expectedAmount)}
                    </p>
                    <ul className={styles.memberList} style={{ marginTop: "0.5rem" }}>
                        {targets.length === 0 && <li className={styles.muted} style={{ padding: "0.75rem 0" }}>해당하는 대상이 없습니다.</li>}
                        {targets.map((target) => (
                            <TargetRow key={target.id} target={target} disabled={busy !== null || charge.status !== "OPEN"}
                                onAction={(action) => run(`target:${target.id}`, () => clubApi(`${base}/targets/${target.id}`, { method: "PATCH", body: { action } }))} />
                        ))}
                    </ul>
                    {charge.status === "DRAFT" && <p className={`${styles.muted} ${styles.small}`} style={{ margin: "0.4rem 0 0" }}>공개하면 회원에게 보이고 납부 처리를 할 수 있어요.</p>}
                </section>
            )}

            {manager && (
                <section className={styles.card}>
                    <h2 className={styles.cardTitle}>관리</h2>
                    <div className={styles.row}>
                        {charge.status === "DRAFT" && (
                            <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={busy !== null} onClick={() => setStatus("OPEN", "회원에게 공개")}>회원에게 공개</button>
                        )}
                        {charge.status === "OPEN" && (
                            <>
                                <button type="button" className={`${styles.button} ${styles.buttonNavy}`} disabled={busy !== null || (view.summary?.unpaidCount ?? 0) === 0}
                                    onClick={() => run("remind", async () => {
                                        const result = await clubApi<{ eligibleMemberCount: number; unpaidGuestCount: number }>(`${base}/reminders/unpaid`, { method: "POST" });
                                        setNotice(`미납 회원 ${result.eligibleMemberCount}명에게 알림을 보냈어요.${result.unpaidGuestCount ? ` 게스트 ${result.unpaidGuestCount}명은 직접 안내해주세요.` : ""}`);
                                    })}>
                                    미납자에게 알림 보내기
                                </button>
                                <button type="button" className={styles.button} disabled={busy !== null} onClick={() => setStatus("CLOSED", "마감")}>마감</button>
                            </>
                        )}
                        {(charge.status === "DRAFT" || charge.status === "OPEN") && (
                            <button type="button" className={`${styles.button} ${styles.buttonDanger}`} disabled={busy !== null} onClick={() => setStatus("CANCELLED", "이 회비를 취소")}>취소</button>
                        )}
                        {(charge.status === "CLOSED" || charge.status === "CANCELLED") && <span className={styles.muted}>마감되거나 취소된 회비는 변경할 수 없습니다.</span>}
                    </div>
                </section>
            )}
        </div>
    );
}

function TargetRow({ target, disabled, onAction }: { target: ChargeTarget; disabled: boolean; onAction: (action: PaymentAction) => void }) {
    const actions: { action: PaymentAction; label: string; primary?: boolean }[] =
        target.status === "UNPAID" ? [{ action: "MARK_PAID", label: "납부 확인", primary: true }, { action: "WAIVE", label: "면제" }]
            : target.status === "PAID" ? [{ action: "MARK_UNPAID", label: "미납으로" }]
                : [{ action: "UNWAIVE", label: "면제 해제" }];
    const last = target.audits.at(-1);
    return (
        <li className={styles.memberRow}>
            <span className={styles.stack} style={{ gap: "0.1rem" }}>
                <span className={styles.row}>
                    <span className={styles.memberName}>{target.displayName}{target.targetType === "GUEST" ? " (게스트)" : ""}</span>
                    <PaymentBadge status={target.status} />
                </span>
                <span className={`${styles.muted} ${styles.small}`}>
                    {won(target.amount)}{last ? ` · ${last.actorDisplayName}님이 ${PAYMENT_STATUS_LABELS[last.nextStatus as PaymentStatus] ?? last.nextStatus} 처리` : ""}
                </span>
            </span>
            <span className={styles.row}>
                {actions.map((item) => (
                    <button key={item.action} type="button" className={`${styles.button} ${item.primary ? styles.buttonPrimary : ""}`} disabled={disabled}
                        onClick={() => onAction(item.action)}>{item.label}</button>
                ))}
            </span>
        </li>
    );
}
