'use client';

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import styles from "../club.module.css";
import { ClubApiError, clubApi, errorMessage } from "@/lib/club-web/api";

type Entry = {
    event: { id: string; title: string; date: string; competitionType: string | null; status: string | null };
    gameCount: number;
    readOnly: boolean;
    participants: {
        participantId: string; participantKind: "MEMBER" | "GUEST"; name: string;
        group: string | null; competitionTeamName: string | null; scores: number[];
    }[];
};

/** Organizer score sheet for a competition event: every participant, every game, saved at once. */
export default function CompetitionScoreEntry({ teamId, eventId }: { teamId: string; eventId: string }) {
    const router = useRouter();
    const url = `/teams/${teamId}/events/${eventId}/scores`;
    const [entry, setEntry] = useState<Entry | null>(null);
    const [values, setValues] = useState<Record<string, string[]>>({});
    const [error, setError] = useState<string | null>(null);
    const [blocked, setBlocked] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);

    const load = useCallback(async () => {
        try {
            const data = await clubApi<Entry>(url);
            setEntry(data);
            setValues(Object.fromEntries(data.participants.map((item) => [
                item.participantId,
                Array.from({ length: data.gameCount }, (_, index) => item.scores[index] != null ? String(item.scores[index]) : ""),
            ])));
        } catch (err) {
            if (err instanceof ClubApiError && err.code === "GAME_COUNT_REQUIRED") {
                setBlocked("이 대회의 게임 수가 아직 정해지지 않았어요. 일정 상세의 ‘관리자 운영 도구 → 경기 게임 수 변경’에서 먼저 정해주세요.");
            } else {
                setError(errorMessage(err));
            }
        }
    }, [url]);

    useEffect(() => { void load(); }, [load]);

    const groups = useMemo(() => {
        if (!entry) return [];
        const keyOf = (item: Entry["participants"][number]) => item.competitionTeamName ?? (item.group ? `${item.group}조` : "");
        const map = new Map<string, Entry["participants"]>();
        for (const item of entry.participants) {
            const key = keyOf(item);
            map.set(key, [...(map.get(key) ?? []), item]);
        }
        return [...map.entries()].sort(([a], [b]) => a.localeCompare(b, "ko"));
    }, [entry]);

    if (blocked) return <div className={styles.notice}>{blocked}</div>;
    if (error && !entry) return <div className={styles.error} role="alert">{error}</div>;
    if (!entry) return <p className={styles.muted}>불러오는 중…</p>;

    const invalid = Object.values(values).some((row) => row.some((value) => value === "" || Number(value) > 300));
    const setValue = (participantId: string, game: number, raw: string) => {
        const digits = raw.replace(/\D/g, "").slice(0, 3);
        setSaved(false);
        setValues((current) => ({ ...current, [participantId]: current[participantId].map((value, index) => index === game ? digits : value) }));
    };
    const total = (participantId: string) => values[participantId]?.reduce((sum, value) => sum + (Number(value) || 0), 0) ?? 0;

    const save = async () => {
        setSaving(true);
        setError(null);
        try {
            await clubApi(url, {
                method: "POST",
                body: {
                    gameCount: entry.gameCount,
                    participants: entry.participants.map((item) => ({ participantId: item.participantId, scores: values[item.participantId].map(Number) })),
                },
            });
            setSaved(true);
            await load();
            router.refresh();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className={styles.stack}>
            <section className={styles.card}>
                <h1 className={styles.title} style={{ marginBottom: "0.25rem" }}>경기 점수 입력</h1>
                <p className={styles.muted} style={{ margin: 0 }}>{entry.event.title} · {entry.event.date} · {entry.gameCount}게임 · {entry.participants.length}명</p>
                {entry.readOnly && <div className={styles.notice} style={{ marginTop: "0.75rem" }}>발표된 경기라 점수를 바꿀 수 없어요. 바꾸려면 관리자 운영 도구에서 발표를 다시 열어주세요.</div>}
                {!entry.readOnly && <p className={`${styles.muted} ${styles.small}`} style={{ margin: "0.5rem 0 0" }}>모든 참가자의 모든 게임 점수(0~300)를 입력해야 저장할 수 있어요. 저장하면 이전 점수를 덮어씁니다.</p>}
            </section>
            {error && <div className={styles.error} role="alert">{error}</div>}
            {saved && <div className={styles.notice}>점수를 저장했습니다.</div>}
            {groups.map(([group, rows]) => (
                <section key={group || "all"} className={styles.card}>
                    {group && <h2 className={styles.cardTitle}>{group}</h2>}
                    <div className={styles.tableWrap}>
                        <table className={styles.rankTable}>
                            <thead>
                                <tr>
                                    <th className={styles.stickyName} style={{ left: 0 }}>이름</th>
                                    {Array.from({ length: entry.gameCount }, (_, index) => <th key={index}>{index + 1}G</th>)}
                                    <th>합계</th>
                                </tr>
                            </thead>
                            <tbody>
                                {rows.map((item) => (
                                    <tr key={item.participantId}>
                                        <td className={styles.stickyName} style={{ left: 0 }}>{item.name}{item.participantKind === "GUEST" ? " (G)" : ""}</td>
                                        {values[item.participantId]?.map((value, game) => (
                                            <td key={game} style={{ padding: "0.25rem" }}>
                                                <input className={styles.input} inputMode="numeric" value={value} disabled={entry.readOnly}
                                                    aria-label={`${item.name} ${game + 1}게임`} style={{ width: "3.9rem", textAlign: "center", padding: "0.45rem 0.25rem" }}
                                                    onChange={(e) => setValue(item.participantId, game, e.target.value)} />
                                            </td>
                                        ))}
                                        <td><strong>{total(item.participantId)}</strong></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            ))}
            {!entry.readOnly && (
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={saving || invalid} onClick={() => void save()}
                    style={{ position: "sticky", bottom: "0.75rem" }}>
                    {saving ? "저장 중…" : invalid ? "빈 칸이나 300 넘는 점수가 있어요" : "점수 저장"}
                </button>
            )}
        </div>
    );
}
