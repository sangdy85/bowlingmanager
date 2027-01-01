'use client';

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import styles from "../club.module.css";
import { clubApi, errorMessage } from "@/lib/club-web/api";
import { type RankingRow, type SeasonRanking, signed } from "@/lib/club-web/season-types";
import { Modal } from "../Modal";

/** Season point ledger: add +/- adjustments per member without overwriting automatic points. */
export default function SeasonPointsManager({ teamId, seasonId }: { teamId: string; seasonId?: string }) {
    const [data, setData] = useState<SeasonRanking | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<string | null>(null);
    const [target, setTarget] = useState<RankingRow | null>(null);

    const load = useCallback(async () => {
        try {
            setData(await clubApi<SeasonRanking>(`/teams/${teamId}/season-ranking${seasonId ? `?seasonId=${encodeURIComponent(seasonId)}` : ""}`));
        } catch (err) { setError(errorMessage(err)); }
    }, [teamId, seasonId]);
    useEffect(() => { void load(); }, [load]);

    if (!data) return error ? <div className={styles.error}>{error}</div> : <div className={styles.empty}>불러오는 중…</div>;
    if (!data.season) return <div className={`${styles.card} ${styles.empty}`}>활성 시즌이 없습니다.</div>;
    const season = data.season;
    return (
        <div className={styles.stack}>
            <section className={styles.card}>
                <h2 className={styles.cardTitle} style={{ margin: 0 }}>{season.name} 포인트 조정</h2>
                <p className={`${styles.muted} ${styles.small}`} style={{ margin: "0.3rem 0 0" }}>현재 총점을 덮어쓰지 않고 증감 내역을 원장에 추가합니다.</p>
                <Link href={`/team/${teamId}/settings?seasonId=${season.id}`} className={styles.backLink}>← 운영 설정</Link>
            </section>
            {error && <div className={styles.error} role="alert">{error}</div>}
            {done && <div className={styles.notice}>{done}</div>}
            <section className={styles.card}>
                {data.rankings.length === 0 ? <p className={styles.muted}>아직 포인트가 있는 회원이 없어요.</p> : (
                    <ul className={styles.memberList}>
                        {data.rankings.map((row) => (
                            <li key={row.id} className={styles.memberRow}>
                                <span>
                                    <span className={styles.memberName}>{row.name}</span> <strong>{row.points}P</strong>
                                    <br /><span className={`${styles.muted} ${styles.small}`}>자동 {row.points - row.adjustmentPoints}P · 조정 {signed(row.adjustmentPoints)}P</span>
                                </span>
                                <button type="button" className={styles.button} onClick={() => setTarget(row)}>조정</button>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
            {target && <AdjustDialog member={target} onClose={() => setTarget(null)} onSubmit={async (delta, reason) => {
                await clubApi(`/teams/${teamId}/seasons/${season.id}/point-adjustments`, { method: "POST", body: { memberId: target.id, delta, reason } });
                setDone(`${target.name} ${signed(delta)}P 조정을 적용했습니다.`);
                setTarget(null);
                await load();
            }} />}
        </div>
    );
}

function AdjustDialog({ member, onClose, onSubmit }: { member: RankingRow; onClose: () => void; onSubmit: (delta: number, reason: string) => Promise<void> }) {
    const [sign, setSign] = useState<1 | -1>(1);
    const [amount, setAmount] = useState("");
    const [reason, setReason] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const delta = sign * Number(amount || 0);
    const valid = delta !== 0 && Math.abs(delta) <= 100000 && reason.trim().length > 0;
    return (
        <Modal title={`${member.name} 포인트 조정`} onClose={onClose} footer={(
            <>
                <button type="button" className={styles.button} onClick={onClose}>취소</button>
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={!valid || busy} onClick={async () => {
                    setBusy(true); setError(null);
                    try { await onSubmit(delta, reason.trim()); } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
                }}>조정 적용</button>
            </>
        )}>
            {error && <div className={styles.error}>{error}</div>}
            <p className={styles.muted} style={{ margin: 0 }}>현재 {member.points}P → 적용 후 {member.points + delta}P</p>
            <div className={styles.row}>
                <div className={styles.segmented} role="group" aria-label="증감">
                    <button type="button" aria-pressed={sign === 1} onClick={() => setSign(1)}>+ 더하기</button>
                    <button type="button" aria-pressed={sign === -1} onClick={() => setSign(-1)}>− 빼기</button>
                </div>
                <input className={styles.input} inputMode="numeric" style={{ width: "6rem" }} aria-label="포인트" placeholder="포인트"
                    value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 6))} />
            </div>
            <div className={styles.field}>
                <label htmlFor="adjust-reason">사유</label>
                <input id="adjust-reason" className={styles.input} maxLength={500} value={reason} placeholder="예: 12월 번개 참가 보너스" onChange={(e) => setReason(e.target.value)} />
            </div>
        </Modal>
    );
}
