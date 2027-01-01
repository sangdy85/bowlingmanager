'use client';

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import styles from "../club.module.css";
import { clubApi, errorMessage } from "@/lib/club-web/api";
import {
    type Season, type SeasonFinalDetail, type SeasonFinalSummary, FINAL_NODE_LABELS, FINAL_STATUS_LABELS,
} from "@/lib/club-web/season-types";

export function SeasonFinalsList({ teamId }: { teamId: string }) {
    const [data, setData] = useState<{ canManage: boolean; items: SeasonFinalSummary[] } | null>(null);
    const [seasons, setSeasons] = useState<Season[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [creating, setCreating] = useState(false);
    const [name, setName] = useState("시즌 최종전");
    const [seasonId, setSeasonId] = useState("");
    const [mode, setMode] = useState<"OFFICIAL" | "MINI">("OFFICIAL");
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        try {
            const finals = await clubApi<{ canManage: boolean; items: SeasonFinalSummary[] }>(`/teams/${teamId}/season-finals`);
            setData(finals);
            if (finals.canManage) {
                const list = await clubApi<{ seasons: Season[]; currentSeason: Season | null }>(`/teams/${teamId}/seasons`);
                setSeasons(list.seasons);
                setSeasonId((prev) => prev || list.currentSeason?.id || list.seasons[0]?.id || "");
            }
        } catch (err) {
            setError(errorMessage(err));
            setData((prev) => prev ?? { canManage: false, items: [] });
        }
    }, [teamId]);

    useEffect(() => { void load(); }, [load]);

    if (!data) return <div className={styles.empty}>불러오는 중…</div>;

    const create = async (event: React.FormEvent) => {
        event.preventDefault();
        setBusy(true);
        setError(null);
        try {
            await clubApi(`/teams/${teamId}/season-finals`, { method: "POST", body: { seasonId, name, competitionMode: mode } });
            setCreating(false);
            await load();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className={styles.stack}>
            {error && <div className={styles.error}>{error}</div>}
            {data.canManage && !creating && (
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} onClick={() => setCreating(true)}>+ 최종전 만들기</button>
            )}
            {creating && (
                <form className={`${styles.card} ${styles.form}`} onSubmit={create}>
                    <div className={styles.field}>
                        <label htmlFor="final-season">시즌</label>
                        <select id="final-season" className={styles.input} value={seasonId} onChange={(e) => setSeasonId(e.target.value)} required>
                            {seasons.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                        </select>
                    </div>
                    <div className={styles.field}>
                        <label htmlFor="final-name">이름</label>
                        <input id="final-name" className={styles.input} value={name} maxLength={80} required onChange={(e) => setName(e.target.value)} />
                    </div>
                    <div className={styles.field}>
                        <span className={styles.fieldLabel}>방식</span>
                        <div className={styles.segmented} role="group">
                            <button type="button" aria-pressed={mode === "OFFICIAL"} onClick={() => setMode("OFFICIAL")}>본경기</button>
                            <button type="button" aria-pressed={mode === "MINI"} onClick={() => setMode("MINI")}>MINI (시즌 순위 미반영)</button>
                        </div>
                    </div>
                    <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>만든 뒤 대진 구조 설정과 점수 입력 기능은 앱과 웹 모두 준비 중이에요.</p>
                    <div className={styles.row}>
                        <button type="button" className={styles.button} onClick={() => setCreating(false)}>취소</button>
                        <button type="submit" className={`${styles.button} ${styles.buttonPrimary}`} style={{ flex: 1 }} disabled={busy || !seasonId}>{busy ? "만드는 중…" : "만들기"}</button>
                    </div>
                </form>
            )}
            {data.items.length === 0 ? (
                <div className={`${styles.card} ${styles.empty}`}>생성된 시즌 최종전이 없습니다.</div>
            ) : (
                <div className={styles.eventList}>
                    {data.items.map((item) => (
                        <Link key={item.id} href={`/team/${teamId}/season/finals/${item.id}`} className={styles.eventItem}>
                            <div className={styles.eventBody}>
                                <span className={styles.eventTitle}>🏆 {item.name}</span>
                                <span className={`${styles.muted} ${styles.small}`}>
                                    {FINAL_STATUS_LABELS[item.status] ?? item.status} · {item.competitionMode === "MINI" ? "MINI · 시즌 순위 미반영" : "본경기"}
                                </span>
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    );
}

export function SeasonFinalView({ teamId, finalId }: { teamId: string; finalId: string }) {
    const [data, setData] = useState<SeasonFinalDetail | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const load = () => clubApi<SeasonFinalDetail>(`/teams/${teamId}/season-finals/${finalId}`).then(setData).catch((err) => setError(errorMessage(err)));
        void load();
        const timer = window.setInterval(() => { if (document.visibilityState === "visible") void load(); }, 20_000);
        return () => window.clearInterval(timer);
    }, [teamId, finalId]);

    if (!data) return error ? <div className={styles.error}>{error}</div> : <div className={styles.empty}>불러오는 중…</div>;

    return (
        <div className={styles.stack}>
            <section className={styles.card}>
                <div className={styles.row} style={{ marginBottom: "0.3rem" }}>
                    <span className={`${styles.badge} ${styles.badgeNavy}`}>{FINAL_STATUS_LABELS[data.status] ?? data.status}</span>
                    {data.competitionMode === "MINI" && <span className={styles.badge}>MINI · 시즌 순위 미반영</span>}
                </div>
                <h1 className={styles.title}>🏆 {data.name}</h1>
                {data.season && <p className={styles.muted} style={{ margin: "0.3rem 0 0" }}>{data.season.name}</p>}
            </section>
            {data.participants.length > 0 && (
                <section className={styles.card}>
                    <h2 className={styles.cardTitle}>시드</h2>
                    <ul className={styles.memberList}>
                        {[...data.participants].sort((a, b) => a.seed - b.seed).map((item) => (
                            <li key={item.id} className={styles.memberRow}>
                                <span className={styles.row}><span className={styles.badge}>#{item.seed}</span><span className={styles.memberName}>{item.displayNameSnapshot}</span></span>
                                <span className={item.finalPlacement ? styles.podiumText : styles.muted}>{item.finalPlacement ? `최종 ${item.finalPlacement}위` : `${item.seasonPointsSnapshot}P`}</span>
                            </li>
                        ))}
                    </ul>
                </section>
            )}
            {data.nodes.length === 0 ? (
                <div className={`${styles.card} ${styles.empty}`}>운영진이 대진을 준비 중입니다.</div>
            ) : data.nodes.map((node) => (
                <section key={node.id} className={styles.card}>
                    <h2 className={styles.cardTitle}>
                        <span>{node.name}</span>
                        <span className={`${styles.badge} ${node.status === "COMPLETED" ? styles.badgePrimary : ""}`}>{FINAL_STATUS_LABELS[node.status] ?? node.status}</span>
                    </h2>
                    <p className={`${styles.muted} ${styles.small}`} style={{ margin: "-0.4rem 0 0.6rem" }}>{FINAL_NODE_LABELS[node.type] ?? node.type} · {node.gameCount}게임</p>
                    {node.results.length > 0 ? (
                        <ol className={styles.memberList}>
                            {node.results.map((result) => {
                                const participant = node.entries.find((item) => item.participant.id === result.participantId)?.participant;
                                return (
                                    <li key={result.participantId} className={styles.memberRow}>
                                        <span className={styles.row}><strong style={{ width: "2.2rem" }}>{result.rank}위</strong><span className={styles.memberName}>{participant?.displayNameSnapshot ?? "참가자"}</span></span>
                                        <span className={styles.muted}>{result.totalPins}점 · 평균 {result.average.toFixed(1)}</span>
                                    </li>
                                );
                            })}
                        </ol>
                    ) : node.entries.length === 0 ? (
                        <p className={styles.muted} style={{ margin: 0 }}>진출자 대기 중</p>
                    ) : (
                        <div className={styles.row}>
                            {node.entries.map((item) => <span key={item.participant.id} className={styles.badge}>{item.participant.seed}. {item.participant.displayNameSnapshot}</span>)}
                        </div>
                    )}
                </section>
            ))}
        </div>
    );
}
