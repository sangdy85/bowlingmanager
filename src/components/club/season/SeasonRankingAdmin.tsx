'use client';

import { useEffect, useState } from "react";
import styles from "../club.module.css";
import { clubApi, errorMessage } from "@/lib/club-web/api";
import type { SeasonRanking } from "@/lib/club-web/season-types";
import { Modal } from "../Modal";

type Entry = { participantType: "MEMBER" | "MANUAL"; memberId: string; displayName: string };
type Member = { id: string; name: string; blindAt: string | null };

/**
 * Manager tools under the season ranking: set the season ranking by hand (image seasons)
 * and confirm the final ranking once the season has ended.
 */
export default function SeasonRankingAdmin({ teamId, data, onChanged }: { teamId: string; data: SeasonRanking; onChanged: () => void }) {
    const season = data.season!;
    const [dialog, setDialog] = useState<null | "explicit" | "final">(null);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<string | null>(null);
    const image = data.rankingMode === "IMAGE";
    const ended = season.lifecycleStatus === "ENDED";

    const initial = (): Entry[] => {
        const snapshot = data.finalRanking ?? data.explicitSeasonRanking;
        if (snapshot && (image || data.finalRanking)) {
            return snapshot.entries.map((entry) => entry.memberId
                ? { participantType: "MEMBER", memberId: entry.memberId, displayName: "" }
                : { participantType: "MANUAL", memberId: "", displayName: entry.displayName });
        }
        return data.rankings.map((row) => ({ participantType: "MEMBER", memberId: row.id, displayName: "" }));
    };

    return (
        <section className={styles.card}>
            <h2 className={styles.cardTitle}>운영진 도구</h2>
            {error && <div className={styles.error}>{error}</div>}
            {done && <div className={styles.notice}>{done}</div>}
            <div className={styles.stack}>
                {image && (
                    <button type="button" className={styles.button} onClick={() => setDialog("explicit")}>
                        {data.explicitSeasonRanking ? "시즌 순위 직접 지정 수정" : "시즌 순위 직접 지정"}
                    </button>
                )}
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={!ended} onClick={() => setDialog("final")}>
                    {ended ? (data.finalRanking ? "최종 순위 다시 확정" : "최종 순위 확정") : "시즌이 끝나면 최종 순위를 확정할 수 있어요"}
                </button>
            </div>
            {dialog && (
                <RankingEntriesDialog teamId={teamId} title={dialog === "final" ? "최종 순위 확정" : "시즌 순위 직접 지정"}
                    hint={dialog === "final"
                        ? image ? "순위표 이미지를 보고 최종 순위를 입력하세요." : "현재 시즌 순위 순서로 채워져 있어요. 필요하면 순서를 바꾸세요."
                        : "이미지로 관리하는 시즌의 순위를 회원 또는 직접 입력으로 지정합니다."}
                    initial={initial()} submitLabel={dialog === "final" ? "확정" : "저장"}
                    onClose={() => setDialog(null)}
                    onSubmit={async (entries) => {
                        const body = { entries: entries.map((entry, index) => entry.participantType === "MEMBER"
                            ? { rank: index + 1, participantType: "MEMBER", memberId: entry.memberId }
                            : { rank: index + 1, participantType: "MANUAL", displayName: entry.displayName.trim() }) };
                        if (dialog === "final") await clubApi(`/teams/${teamId}/seasons/${season.id}/final-ranking`, { method: "POST", body });
                        else await clubApi(`/teams/${teamId}/seasons/${season.id}/explicit-ranking`, { method: "PUT", body });
                        setDone(dialog === "final" ? "최종 순위를 확정했습니다." : "시즌 순위를 저장했습니다.");
                        setError(null);
                        setDialog(null);
                        onChanged();
                    }} />
            )}
        </section>
    );
}

function RankingEntriesDialog({ teamId, title, hint, initial, submitLabel, onClose, onSubmit }: {
    teamId: string; title: string; hint: string; initial: Entry[]; submitLabel: string;
    onClose: () => void; onSubmit: (entries: Entry[]) => Promise<void>;
}) {
    const [entries, setEntries] = useState<Entry[]>(initial.length ? initial : [{ participantType: "MEMBER", memberId: "", displayName: "" }]);
    const [members, setMembers] = useState<Member[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        clubApi<{ members: Member[] }>(`/teams/${teamId}/members`).then((data) => setMembers(data.members)).catch((err) => setError(errorMessage(err)));
    }, [teamId]);
    const update = (index: number, patch: Partial<Entry>) => setEntries((list) => list.map((item, i) => i === index ? { ...item, ...patch } : item));
    const move = (index: number, delta: number) => setEntries((list) => {
        const target = index + delta;
        if (target < 0 || target >= list.length) return list;
        const next = [...list];
        [next[index], next[target]] = [next[target], next[index]];
        return next;
    });
    const used = new Set(entries.filter((item) => item.participantType === "MEMBER").map((item) => item.memberId));
    const valid = entries.length > 0 && entries.every((item) => item.participantType === "MEMBER" ? item.memberId : item.displayName.trim())
        && used.size === entries.filter((item) => item.participantType === "MEMBER").length;
    return (
        <Modal title={title} onClose={onClose} footer={(
            <>
                <button type="button" className={styles.button} onClick={onClose}>취소</button>
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={!valid || busy} onClick={async () => {
                    setBusy(true); setError(null);
                    try { await onSubmit(entries); } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
                }}>{submitLabel}</button>
            </>
        )}>
            <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>{hint} 같은 회원은 한 번만 넣을 수 있어요.</p>
            {error && <div className={styles.error}>{error}</div>}
            <ul className={styles.memberList}>
                {entries.map((entry, index) => (
                    <li key={index} className={styles.memberRow} style={{ flexWrap: "wrap", gap: "0.35rem" }}>
                        <strong style={{ width: "2.4rem" }}>{index + 1}위</strong>
                        <select className={styles.input} style={{ width: "5.6rem" }} aria-label={`${index + 1}위 종류`} value={entry.participantType}
                            onChange={(e) => update(index, { participantType: e.target.value as Entry["participantType"] })}>
                            <option value="MEMBER">회원</option><option value="MANUAL">직접입력</option>
                        </select>
                        {entry.participantType === "MEMBER" ? (
                            <select className={styles.input} style={{ flex: 1, minWidth: "7rem" }} aria-label={`${index + 1}위 회원`} value={entry.memberId}
                                onChange={(e) => update(index, { memberId: e.target.value })}>
                                <option value="">회원 선택</option>
                                {members.map((member) => (
                                    <option key={member.id} value={member.id} disabled={used.has(member.id) && member.id !== entry.memberId}>{member.name}</option>
                                ))}
                            </select>
                        ) : (
                            <input className={styles.input} style={{ flex: 1, minWidth: "7rem" }} maxLength={100} placeholder="이름" aria-label={`${index + 1}위 이름`}
                                value={entry.displayName} onChange={(e) => update(index, { displayName: e.target.value })} />
                        )}
                        <span className={styles.row}>
                            <button type="button" className={styles.button} aria-label="위로" disabled={index === 0} onClick={() => move(index, -1)}>↑</button>
                            <button type="button" className={styles.button} aria-label="아래로" disabled={index === entries.length - 1} onClick={() => move(index, 1)}>↓</button>
                            <button type="button" className={styles.button} aria-label="삭제" onClick={() => setEntries((list) => list.filter((_, i) => i !== index))}>✕</button>
                        </span>
                    </li>
                ))}
            </ul>
            <button type="button" className={styles.button} disabled={entries.length >= 200}
                onClick={() => setEntries((list) => [...list, { participantType: "MEMBER", memberId: "", displayName: "" }])}>+ {entries.length + 1}위 추가</button>
        </Modal>
    );
}
