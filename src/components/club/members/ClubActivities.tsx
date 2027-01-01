'use client';

import { useCallback, useEffect, useState } from "react";
import styles from "../club.module.css";
import { clubApi, errorMessage } from "@/lib/club-web/api";
import { ConfirmDialog, type ConfirmRequest, Modal } from "../Modal";

type Activity = { id: string; date: string; gameType: string | null; participantCount: number; gameCount: number; dailyAverage: number };
type ActivityDetail = Activity & { participants: { rank: number; id: string; name: string; scores: number[]; total: number; average: number }[] };
type Editable = {
    id: string; revision: string; date: string; gameType: string; memo: string | null;
    participants: { memberId: string | null; name: string; scores: { id: string; score: number }[] }[];
};

const FILTERS = [
    { value: "REGULAR", label: "정기전" }, { value: "CASUAL", label: "벙개" },
    { value: "HOUSE", label: "상주" }, { value: "INTERCLUB", label: "교류전" }, { value: "OTHER", label: "기타" },
] as const;
const GAME_TYPES = ["정기전", "벙개", "상주", "교류전", "기타"];

/** Team activity records by day; owners/managers can fix or delete a day's scores (the app's "경기 상세/활동 기록 수정"). */
export default function ClubActivities({ teamId, manager }: { teamId: string; manager: boolean }) {
    const thisYear = Number(new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }).slice(0, 4));
    const [year, setYear] = useState(thisYear);
    const [filter, setFilter] = useState<string>("REGULAR");
    const [page, setPage] = useState(1);
    const [data, setData] = useState<{ items: Activity[]; pagination: { totalPages: number; total: number } } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<string | null>(null);
    const [open, setOpen] = useState<string | null>(null);

    const load = useCallback(async () => {
        try {
            setData(await clubApi(`/teams/${teamId}/activities?year=${year}&type=${filter}&page=${page}&limit=20`));
            setError(null);
        } catch (err) { setError(errorMessage(err)); }
    }, [teamId, year, filter, page]);
    useEffect(() => { void load(); }, [load]);

    return (
        <section className={styles.card}>
            <div className={styles.spread} style={{ flexWrap: "wrap", gap: "0.5rem" }}>
                <h2 className={styles.cardTitle} style={{ margin: 0 }}>활동 기록</h2>
                <div className={styles.row}>
                    <button type="button" className={styles.button} aria-label="이전 해" onClick={() => { setYear((y) => y - 1); setPage(1); }}>←</button>
                    <strong>{year}년</strong>
                    <button type="button" className={styles.button} aria-label="다음 해" disabled={year >= thisYear} onClick={() => { setYear((y) => y + 1); setPage(1); }}>→</button>
                </div>
            </div>
            <div className={styles.segmented} role="group" aria-label="경기 분류" style={{ margin: "0.6rem 0", flexWrap: "wrap" }}>
                {FILTERS.map((item) => (
                    <button key={item.value} type="button" aria-pressed={filter === item.value} onClick={() => { setFilter(item.value); setPage(1); }}>{item.label}</button>
                ))}
            </div>
            {error && <div className={styles.error} role="alert">{error}</div>}
            {done && <div className={styles.notice}>{done}</div>}
            {!data ? <p className={styles.muted}>불러오는 중…</p> : data.items.length === 0 ? <p className={styles.muted}>기록이 없습니다.</p> : (
                <ul className={styles.memberList}>
                    {data.items.map((item) => (
                        <li key={item.id} className={styles.memberRow}>
                            <button type="button" onClick={() => setOpen(item.id)} style={{ background: "none", border: 0, padding: 0, textAlign: "left", cursor: "pointer", font: "inherit", color: "inherit", flex: 1 }}>
                                <span className={styles.memberName}>{item.date}</span> <span className={styles.badge}>{item.gameType ?? "기타"}</span>
                                <br /><span className={`${styles.muted} ${styles.small}`}>{item.participantCount}명 · {item.gameCount}게임 · 평균 {item.dailyAverage}</span>
                            </button>
                            <span className={styles.muted}>›</span>
                        </li>
                    ))}
                </ul>
            )}
            {data && data.pagination.totalPages > 1 && (
                <div className={styles.row} style={{ justifyContent: "center", marginTop: "0.5rem" }}>
                    <button type="button" className={styles.button} disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>이전</button>
                    <span>{page} / {data.pagination.totalPages}</span>
                    <button type="button" className={styles.button} disabled={page >= data.pagination.totalPages} onClick={() => setPage((p) => p + 1)}>다음</button>
                </div>
            )}
            {open && <ActivityDialog teamId={teamId} activityId={open} manager={manager} onClose={() => setOpen(null)}
                onChanged={async (message) => { setOpen(null); setDone(message); await load(); }} />}
        </section>
    );
}

function ActivityDialog({ teamId, activityId, manager, onClose, onChanged }: {
    teamId: string; activityId: string; manager: boolean; onClose: () => void; onChanged: (message: string) => Promise<void>;
}) {
    const url = `/teams/${teamId}/activities/${encodeURIComponent(activityId)}`;
    const [detail, setDetail] = useState<ActivityDetail | null>(null);
    const [editable, setEditable] = useState<Editable | null>(null);
    const [editing, setEditing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
    useEffect(() => {
        clubApi<{ activity: ActivityDetail }>(url).then((data) => setDetail(data.activity)).catch((err) => setError(errorMessage(err)));
        if (manager) clubApi<{ activity: Editable }>(`${url}/edit`).then((data) => setEditable(data.activity)).catch(() => undefined);
    }, [url, manager]);

    if (editing && editable) {
        return <ActivityEditor activity={editable} onCancel={() => setEditing(false)} onSave={async (body) => {
            await clubApi(`${url}/edit`, { method: "PUT", body });
            await onChanged("활동 기록을 수정했습니다.");
        }} />;
    }
    return (
        <Modal title={detail ? `${detail.date} · ${detail.gameType ?? "기타"}` : "경기 상세"} onClose={onClose} footer={manager && editable ? (
            <>
                <button type="button" className={`${styles.button} ${styles.buttonDanger}`} onClick={() => setConfirm({
                    title: "활동 기록 삭제", danger: true, confirmLabel: "삭제",
                    description: `${editable.date}의 기록 ${editable.participants.reduce((sum, p) => sum + p.scores.length, 0)}게임을 모두 삭제합니다. 되돌릴 수 없어요.`,
                    onConfirm: async () => {
                        try { await clubApi(url, { method: "DELETE", body: { revision: editable.revision } }); await onChanged("활동 기록을 삭제했습니다."); }
                        catch (err) { setError(errorMessage(err)); }
                    },
                })}>삭제</button>
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} onClick={() => setEditing(true)}>수정</button>
            </>
        ) : undefined}>
            {error && <div className={styles.error}>{error}</div>}
            {!detail ? <p className={styles.muted}>불러오는 중…</p> : (
                <>
                    <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>{detail.participantCount}명 · {detail.gameCount}게임 · 평균 {detail.dailyAverage}</p>
                    <ul className={styles.memberList}>
                        {detail.participants.map((participant) => (
                            <li key={participant.id} className={styles.memberRow}>
                                <span><strong>{participant.rank}.</strong> {participant.name}
                                    <br /><span className={`${styles.muted} ${styles.small}`}>{participant.scores.map((score, index) => `${index + 1}G ${score}`).join(" · ")}</span>
                                </span>
                                <span style={{ textAlign: "right" }}><strong>{participant.total}</strong><br /><span className={`${styles.muted} ${styles.small}`}>평균 {participant.average.toFixed(1)}</span></span>
                            </li>
                        ))}
                    </ul>
                </>
            )}
            {confirm && <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />}
        </Modal>
    );
}

function ActivityEditor({ activity, onCancel, onSave }: { activity: Editable; onCancel: () => void; onSave: (body: Record<string, unknown>) => Promise<void> }) {
    const [date, setDate] = useState(activity.date);
    const [gameType, setGameType] = useState(GAME_TYPES.includes(activity.gameType) ? activity.gameType : "기타");
    const [memo, setMemo] = useState(activity.memo ?? "");
    const [participants, setParticipants] = useState(activity.participants.map((p) => ({ memberId: p.memberId, name: p.name, scores: p.scores.map((s) => String(s.score)) })));
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const setScore = (pi: number, si: number, value: string) => setParticipants((list) => list.map((p, i) => i === pi
        ? { ...p, scores: p.scores.map((s, j) => j === si ? value.replace(/\D/g, "").slice(0, 3) : s) } : p));
    const valid = participants.length > 0 && participants.every((p) => p.scores.length > 0 && p.scores.every((s) => s !== "" && Number(s) <= 300));
    return (
        <Modal title="활동 기록 수정" onClose={onCancel} footer={(
            <>
                <button type="button" className={styles.button} onClick={onCancel}>취소</button>
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={!valid || busy} onClick={async () => {
                    setBusy(true); setError(null);
                    try {
                        await onSave({
                            revision: activity.revision, date, gameType, memo: memo.trim() || null,
                            participants: participants.map((p) => ({ memberId: p.memberId, name: p.name, scores: p.scores.map(Number) })),
                        });
                    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
                }}>저장</button>
            </>
        )}>
            {error && <div className={styles.error}>{error}</div>}
            <div className={styles.grid2}>
                <div className={styles.field}><label htmlFor="activity-date">날짜</label>
                    <input id="activity-date" type="date" className={styles.input} value={date} onChange={(e) => setDate(e.target.value)} /></div>
                <div className={styles.field}><label htmlFor="activity-type">경기 분류</label>
                    <select id="activity-type" className={styles.input} value={gameType} onChange={(e) => setGameType(e.target.value)}>
                        {GAME_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                    </select></div>
            </div>
            <div className={styles.field}><label htmlFor="activity-memo">메모</label>
                <input id="activity-memo" className={styles.input} maxLength={500} value={memo} onChange={(e) => setMemo(e.target.value)} /></div>
            <ul className={styles.memberList}>
                {participants.map((participant, pi) => (
                    <li key={`${participant.memberId ?? participant.name}`} className={styles.memberRow} style={{ flexWrap: "wrap", gap: "0.3rem" }}>
                        <span className={styles.memberName} style={{ minWidth: "5rem" }}>{participant.name}{participant.memberId ? "" : " (비)"}</span>
                        <span className={styles.row} style={{ flexWrap: "wrap", gap: "0.25rem" }}>
                            {participant.scores.map((score, si) => (
                                <input key={si} className={styles.input} inputMode="numeric" style={{ width: "3.4rem", textAlign: "center", padding: "0.35rem 0.2rem" }}
                                    aria-label={`${participant.name} ${si + 1}게임`} value={score} onChange={(e) => setScore(pi, si, e.target.value)} />
                            ))}
                            <button type="button" className={styles.button} disabled={participant.scores.length >= 12} aria-label={`${participant.name} 게임 추가`}
                                onClick={() => setParticipants((list) => list.map((p, i) => i === pi ? { ...p, scores: [...p.scores, ""] } : p))}>+</button>
                            <button type="button" className={styles.button} aria-label={`${participant.name} 마지막 게임 빼기`}
                                onClick={() => setParticipants((list) => list.map((p, i) => i === pi ? { ...p, scores: p.scores.slice(0, -1) } : p).filter((p) => p.scores.length > 0))}>−</button>
                        </span>
                    </li>
                ))}
            </ul>
            <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>참가자의 게임을 모두 빼면 그 참가자의 기록이 빠집니다.</p>
        </Modal>
    );
}
