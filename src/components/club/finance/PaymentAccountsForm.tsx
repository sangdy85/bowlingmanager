'use client';

import { useCallback, useEffect, useState } from "react";
import styles from "../club.module.css";
import { clubApi, errorMessage } from "@/lib/club-web/api";
import type { PaymentAccountRow } from "@/lib/club-web/finance-types";

const KINDS = [
    { kind: "DUES" as const, title: "회비 계좌", description: "월 회비와 기타 정산을 받는 계좌" },
    { kind: "GAME_FEE" as const, title: "게임비 계좌", description: "일정 상세에서 회원에게 보여주는 게임비 입금 계좌" },
];

export default function PaymentAccountsForm({ teamId }: { teamId: string }) {
    const [accounts, setAccounts] = useState<PaymentAccountRow[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        try {
            setAccounts((await clubApi<{ accounts: PaymentAccountRow[] }>(`/teams/${teamId}/payment-accounts`)).accounts);
        } catch (err) {
            setError(errorMessage(err));
            setAccounts([]);
        }
    }, [teamId]);

    useEffect(() => { void load(); }, [load]);

    if (accounts === null) return <div className={styles.empty}>불러오는 중…</div>;
    return (
        <div className={styles.stack}>
            {error && <div className={styles.error}>{error}</div>}
            {KINDS.map((item) => (
                <AccountEditor key={item.kind} teamId={teamId} {...item}
                    account={accounts.find((account) => account.kind === item.kind) ?? null} onSaved={load} />
            ))}
        </div>
    );
}

function AccountEditor({ teamId, kind, title, description, account, onSaved }: {
    teamId: string; kind: "DUES" | "GAME_FEE"; title: string; description: string;
    account: PaymentAccountRow | null; onSaved: () => Promise<void>;
}) {
    const [bankName, setBankName] = useState(account?.bankName ?? "");
    const [accountNumber, setAccountNumber] = useState(account?.accountNumber ?? "");
    const [holderName, setHolderName] = useState(account?.holderName ?? "");
    const [saving, setSaving] = useState(false);
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

    const save = async (event: React.FormEvent) => {
        event.preventDefault();
        setSaving(true);
        setMessage(null);
        try {
            await clubApi(`/teams/${teamId}/payment-accounts`, {
                method: "PUT",
                body: { kind, bankName, accountNumber, holderName, revision: account?.revision ?? 0 },
            });
            await onSaved();
            setMessage({ ok: true, text: "저장했어요." });
        } catch (err) {
            setMessage({ ok: false, text: errorMessage(err) });
        } finally {
            setSaving(false);
        }
    };

    return (
        <form className={`${styles.card} ${styles.form}`} onSubmit={save}>
            <div>
                <h2 className={styles.cardTitle} style={{ marginBottom: "0.2rem" }}>{title}</h2>
                <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>{description}</p>
            </div>
            <div className={styles.grid2}>
                <div className={styles.field}>
                    <label htmlFor={`${kind}-bank`}>은행</label>
                    <input id={`${kind}-bank`} className={styles.input} value={bankName} maxLength={40} required placeholder="카카오뱅크" onChange={(e) => setBankName(e.target.value)} />
                </div>
                <div className={styles.field}>
                    <label htmlFor={`${kind}-holder`}>예금주</label>
                    <input id={`${kind}-holder`} className={styles.input} value={holderName} maxLength={60} required onChange={(e) => setHolderName(e.target.value)} />
                </div>
            </div>
            <div className={styles.field}>
                <label htmlFor={`${kind}-number`}>계좌번호</label>
                <input id={`${kind}-number`} className={styles.input} inputMode="numeric" value={accountNumber} maxLength={40} required placeholder="숫자만 입력" onChange={(e) => setAccountNumber(e.target.value)} />
            </div>
            {message && <div className={message.ok ? styles.notice : styles.error}>{message.text}</div>}
            <button type="submit" className={`${styles.button} ${styles.buttonPrimary}`} disabled={saving}>{saving ? "저장 중…" : "저장"}</button>
        </form>
    );
}
