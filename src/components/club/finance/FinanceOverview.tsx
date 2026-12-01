'use client';

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import styles from "../club.module.css";
import { clubApi, errorMessage } from "@/lib/club-web/api";
import {
    type ChargeStatus, type ChargeView, CHARGE_STATUS_LABELS, CHARGE_TYPE_LABELS, formatDue,
    PAYMENT_STATUS_LABELS, won,
} from "@/lib/club-web/finance-types";
import type { TeamRole } from "@/lib/club-web/event-types";

type Filter = "ACTIVE" | "DONE";

export default function FinanceOverview({ teamId }: { teamId: string }) {
    const [role, setRole] = useState<TeamRole | null>(null);
    const [charges, setCharges] = useState<ChargeView[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [filter, setFilter] = useState<Filter>("ACTIVE");

    useEffect(() => {
        clubApi<{ role: TeamRole; charges: ChargeView[] }>(`/teams/${teamId}/finance/charges`)
            .then((data) => { setRole(data.role); setCharges(data.charges); })
            .catch((err) => { setError(errorMessage(err)); setCharges([]); });
    }, [teamId]);

    const manager = role === "OWNER" || role === "MANAGER";
    const visible = useMemo(() => (charges ?? []).filter((item) => {
        const active: ChargeStatus[] = ["DRAFT", "OPEN"];
        return filter === "ACTIVE" ? active.includes(item.charge.status) : !active.includes(item.charge.status);
    }), [charges, filter]);

    const myUnpaid = useMemo(() => (charges ?? []).filter((item) => item.charge.status === "OPEN" && item.myPayment?.status === "UNPAID"), [charges]);
    const teamUnpaid = useMemo(() => (charges ?? []).filter((item) => item.charge.status === "OPEN")
        .reduce((acc, item) => ({ count: acc.count + (item.summary?.unpaidCount ?? 0), amount: acc.amount + (item.summary?.unpaidAmount ?? 0) }), { count: 0, amount: 0 }), [charges]);

    if (charges === null) return <div className={styles.empty}>불러오는 중…</div>;

    return (
        <div className={styles.stack}>
            {error && <div className={styles.error}>{error}</div>}
            {manager ? (
                <section className={styles.card}>
                    <div className={styles.spread}>
                        <div>
                            <p className={styles.eyebrow}>진행 중인 회비 미납</p>
                            <strong style={{ fontSize: "1.4rem" }}>{teamUnpaid.count}건 · {won(teamUnpaid.amount)}</strong>
                        </div>
                        <div className={styles.row}>
                            <Link href={`/team/${teamId}/finance/accounts`} className={styles.button}>입금 계좌 설정</Link>
                            <Link href={`/team/${teamId}/finance/new`} className={`${styles.button} ${styles.buttonPrimary}`}>+ 회비 만들기</Link>
                        </div>
                    </div>
                </section>
            ) : (
                <section className={styles.card}>
                    <p className={styles.eyebrow}>내가 낼 회비</p>
                    <strong style={{ fontSize: "1.4rem" }}>
                        {myUnpaid.length === 0 ? "모두 납부했어요" : `${myUnpaid.length}건 · ${won(myUnpaid.reduce((sum, item) => sum + (item.myPayment?.amount ?? 0), 0))}`}
                    </strong>
                    <p className={`${styles.muted} ${styles.small}`} style={{ margin: "0.4rem 0 0" }}>입금 후 운영진이 확인하면 납부 완료로 바뀝니다.</p>
                </section>
            )}
            <div className={styles.tabs} role="tablist">
                {(["ACTIVE", "DONE"] as const).map((item) => (
                    <button key={item} type="button" role="tab" aria-selected={filter === item}
                        className={`${styles.tab} ${filter === item ? styles.tabActive : ""}`} onClick={() => setFilter(item)}>
                        {item === "ACTIVE" ? "진행 중" : "지난 회비"}
                    </button>
                ))}
            </div>
            {visible.length === 0 ? (
                <div className={`${styles.card} ${styles.empty}`}>{filter === "ACTIVE" ? "진행 중인 회비가 없습니다." : "지난 회비가 없습니다."}</div>
            ) : (
                <div className={styles.eventList}>
                    {visible.map((item) => (
                        <Link key={item.charge.id} href={`/team/${teamId}/finance/${item.charge.id}`} className={styles.eventItem}>
                            <div className={styles.eventBody}>
                                <div className={styles.row}>
                                    <span className={styles.badge}>{CHARGE_TYPE_LABELS[item.charge.type]}</span>
                                    {manager && <span className={`${styles.badge} ${item.charge.status === "OPEN" ? styles.badgePrimary : ""}`}>{CHARGE_STATUS_LABELS[item.charge.status]}</span>}
                                </div>
                                <span className={styles.eventTitle}>{item.charge.title}</span>
                                <span className={`${styles.muted} ${styles.small}`}>
                                    {won(item.charge.amount)} · {formatDue(item.charge.dueDate)}
                                    {item.summary && ` · 납부 ${item.summary.paidCount}/${item.summary.targetCount - item.summary.waivedCount}`}
                                </span>
                            </div>
                            {!manager && (item.myPayment ? <PaymentBadge status={item.myPayment.status} /> : <span className={styles.badge}>대상 아님</span>)}
                        </Link>
                    ))}
                </div>
            )}
        </div>
    );
}

export function PaymentBadge({ status }: { status: "UNPAID" | "PAID" | "WAIVED" }) {
    const tone = status === "PAID" ? styles.badgePrimary : status === "UNPAID" ? styles.badgeDanger : "";
    return <span className={`${styles.badge} ${tone}`}>{PAYMENT_STATUS_LABELS[status]}</span>;
}
