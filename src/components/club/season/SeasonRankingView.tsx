'use client';

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import styles from "../club.module.css";
import { clubApi, errorMessage } from "@/lib/club-web/api";
import {
    type CompetitionType, type RankingRow, type RankingSnapshot, type SeasonRanking,
    COMPETITION_TYPE_LABELS, entryLabel, signed,
} from "@/lib/club-web/season-types";
import ShareImagePanel from "@/components/share/ShareImagePanel";
import SeasonRankingAdmin from "./SeasonRankingAdmin";
import type { BandShareTable } from "@/lib/band/share-table";

type TypeFilter = "ALL" | CompetitionType;

export default function SeasonRankingView({ teamId, teamName, manager = false, initialSeasonId }: {
    teamId: string; teamName?: string; manager?: boolean; initialSeasonId?: string;
}) {
    const [seasonId, setSeasonId] = useState<string | null>(initialSeasonId ?? null);
    const [type, setType] = useState<TypeFilter>("ALL");
    const [data, setData] = useState<SeasonRanking | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [member, setMember] = useState<RankingRow | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError(null);
        const params = new URLSearchParams();
        if (seasonId) params.set("seasonId", seasonId);
        if (type !== "ALL") params.set("type", type);
        try {
            setData(await clubApi<SeasonRanking>(`/teams/${teamId}/season-ranking${params.size ? `?${params}` : ""}`));
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setLoading(false);
        }
    }, [teamId, seasonId, type]);

    useEffect(() => { void load(); }, [load]);

    if (!data) return error ? <div className={styles.error}>{error}</div> : <div className={styles.empty}>불러오는 중…</div>;

    const season = data.season;
    const hidden = data.bowlerHiddenEnabled;
    const useColumns = hidden && data.competitionColumns.length > 0;
    const me = data.rankings.find((row) => row.id === data.myMemberId);

    return (
        <div className={styles.stack}>
            <section className={styles.card}>
                <div className={styles.grid2}>
                    <div className={styles.field}>
                        <label htmlFor="season-select">시즌</label>
                        <select id="season-select" className={styles.input} value={season?.id ?? ""} onChange={(e) => setSeasonId(e.target.value || null)}>
                            {data.seasons.length === 0 && <option value="">시즌 없음</option>}
                            {data.seasons.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                        </select>
                    </div>
                    {hidden && data.rankingMode === "DATA" && (
                        <div className={styles.field}>
                            <span className={styles.fieldLabel}>대회 종류</span>
                            <div className={styles.segmented} role="group" aria-label="대회 종류">
                                {(["ALL", "INDIVIDUAL", "TEAM", "EVENT"] as const).map((item) => (
                                    <button key={item} type="button" aria-pressed={type === item} onClick={() => setType(item)}>
                                        {item === "ALL" ? "전체" : COMPETITION_TYPE_LABELS[item]}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
                {season && (
                    <p className={`${styles.muted} ${styles.small}`} style={{ margin: "0.6rem 0 0" }}>
                        {season.startDate} ~ {season.endDate}
                        {me && ` · 내 순위 ${me.rank}위 (${me.points}P)`}
                    </p>
                )}
                <div className={styles.row} style={{ marginTop: "0.6rem", flexWrap: "wrap" }}>
                    <Link href={`/team/${teamId}/season/finals`} className={styles.button}>🏆 시즌 최종전</Link>
                    {manager && <Link href={`/team/${teamId}/settings${season ? `?seasonId=${season.id}` : ""}`} className={styles.button}>⚙️ 시즌 설정</Link>}
                </div>
            </section>

            {error && <div className={styles.error}>{error}</div>}
            {loading && <div className={`${styles.muted} ${styles.small}`}>불러오는 중…</div>}

            {!season ? (
                <div className={`${styles.card} ${styles.empty}`}>진행 중인 시즌이 없습니다.</div>
            ) : data.rankingMode === "IMAGE" ? (
                <>
                    {data.rankingImages.length === 0 ? (
                        <div className={`${styles.card} ${styles.empty}`}>등록된 순위표 이미지가 없습니다.</div>
                    ) : data.rankingImages.map((image) => (
                        <figure key={image.id} className={styles.card} style={{ margin: 0 }}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={`/api/mobile/v1/teams/${teamId}/seasons/${season.id}/ranking-images/${image.id}`} alt={image.caption ?? "시즌 순위표"}
                                style={{ width: "100%", height: "auto", borderRadius: "0.6rem" }} loading="lazy" />
                            {image.caption && <figcaption className={styles.muted} style={{ marginTop: "0.4rem" }}>{image.caption}</figcaption>}
                        </figure>
                    ))}
                    {data.explicitSeasonRanking && <SnapshotCard title={`시즌 순위 · ${data.explicitSeasonRanking.revision}차 저장`} snapshot={data.explicitSeasonRanking} />}
                </>
            ) : data.rankings.length === 0 ? (
                <div className={`${styles.card} ${styles.empty}`}>발표된 시즌 포인트가 없습니다.</div>
            ) : (
                <>
                    <ShareImagePanel
                        buttonLabel="시즌 랭킹 이미지로 공유"
                        pagePath={`/team/${teamId}/season`}
                        shareTitle={`${teamName ? `${teamName} ` : ""}${season.name} 시즌 랭킹`}
                        shareDescription={`${data.rankings.length}명 · 1위 ${data.rankings[0]?.name ?? "-"} (${data.rankings[0]?.points ?? 0}P)`}
                        table={() => seasonShareTable(data, teamName, type)}
                    />
                    <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>{season.name} · {data.rankings.length}명 · 이름을 누르면 상세 기록을 볼 수 있어요. 표는 옆으로 밀어 보세요.</p>
                    <div className={styles.tableWrap}>
                        <table className={styles.rankTable}>
                            <thead>
                                <tr>
                                    <th className={styles.stickyRank}>순위</th>
                                    <th className={styles.stickyName}>이름</th>
                                    <th>총P</th>
                                    {useColumns
                                        ? data.competitionColumns.map((column) => (
                                            <th key={column.id} className={styles.cellSmall}>{column.month}월 · {COMPETITION_TYPE_LABELS[column.competitionType] ?? column.competitionType}{"\n"}{column.displayName}</th>
                                        ))
                                        : Array.from({ length: 12 }, (_, index) => <th key={index}>{index + 1}월</th>)}
                                    {hidden && <><th>기초P</th><th>조정P</th></>}
                                </tr>
                            </thead>
                            <tbody>
                                {data.rankings.map((row) => (
                                    <tr key={row.id} data-me={row.id === data.myMemberId} onClick={() => setMember(row)}>
                                        <td className={`${styles.stickyRank} ${row.rank <= 3 ? styles.podium : ""}`}>{row.rank}위</td>
                                        <td className={styles.stickyName}>{row.name}</td>
                                        <td><strong>{row.points}P</strong></td>
                                        {useColumns
                                            ? data.competitionColumns.map((column) => {
                                                const entry = row.entries.find((item) => item.columnId === column.id);
                                                return <td key={column.id} className={styles.cellSmall}>{entry ? `${entry.finalRank == null ? "순위 없음" : `${entry.finalRank}위`}\n${signed(entry.points)}P` : "-"}</td>;
                                            })
                                            : hidden
                                                ? row.monthlyPoints.map((points, index) => <td key={index}>{points === 0 ? "-" : signed(points)}</td>)
                                                : row.monthlyHistory.map((entries, index) => (
                                                    <td key={index} className={styles.cellSmall}>{entries.length === 0 ? "-" : entries.map(entryLabel).join("\n")}</td>
                                                ))}
                                        {hidden && <><td>{signed(row.openingBalancePoints)}</td><td>{signed(row.adjustmentPoints)}</td></>}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </>
            )}

            {data.finalRanking ? (
                <SnapshotCard title={`최종 확정 순위 · ${data.finalRanking.revision}차`} snapshot={data.finalRanking} />
            ) : season?.lifecycleStatus === "ENDED" ? (
                <div className={styles.notice}>최종 순위가 아직 확정되지 않았습니다.</div>
            ) : null}

            {manager && season && <SeasonRankingAdmin teamId={teamId} data={data} onChanged={() => void load()} />}

            {member && season && <MemberDetail teamId={teamId} seasonId={season.id} type={type} row={member} onClose={() => setMember(null)} />}
        </div>
    );
}

function seasonShareTable(data: SeasonRanking, teamName: string | undefined, type: TypeFilter): BandShareTable {
    const hidden = data.bowlerHiddenEnabled;
    const filter = type === "ALL" ? "" : ` (${COMPETITION_TYPE_LABELS[type] ?? type})`;
    const title = `${teamName ? `${teamName} · ` : ""}${data.season?.name ?? "시즌"} 랭킹${filter}`;
    const rows = data.rankings.map((row) => ({
        cells: hidden
            ? [`${row.rank}위`, row.name, `${row.points}P`, signed(row.individualPoints), signed(row.teamPoints), signed(row.eventPoints), String(row.competitionsPlayed)]
            : [`${row.rank}위`, row.name, `${row.points}P`, String(row.games), row.average ? String(row.average) : "-"],
        highlight: row.rank === 1,
    }));
    return {
        kind: "SEASON_RANKING", title,
        columns: hidden
            ? [{ label: "순위", width: 70, bold: true }, { label: "이름", width: 150, bold: true }, { label: "총P", width: 90, bold: true }, { label: "개인전", width: 80 }, { label: "팀전", width: 80 }, { label: "이벤트", width: 80 }, { label: "출전", width: 70 }]
            : [{ label: "순위", width: 70, bold: true }, { label: "이름", width: 160, bold: true }, { label: "총P", width: 100, bold: true }, { label: "게임", width: 80 }, { label: "평균", width: 90 }],
        rows,
        twoColumns: false,
    };
}

function SnapshotCard({ title, snapshot }: { title: string; snapshot: RankingSnapshot }) {
    return (
        <section className={styles.card}>
            <h2 className={styles.cardTitle}>{title}</h2>
            <ol className={styles.memberList}>
                {snapshot.entries.map((entry) => (
                    <li key={entry.id} className={styles.memberRow}>
                        <span className={styles.row}><strong style={{ width: "2.6rem" }}>{entry.rank}위</strong><span className={styles.memberName}>{entry.displayName}</span></span>
                        {entry.totalPoints != null && <span className={styles.muted}>{entry.totalPoints}P</span>}
                    </li>
                ))}
            </ol>
        </section>
    );
}

function MemberDetail({ teamId, seasonId, type, row, onClose }: { teamId: string; seasonId: string; type: TypeFilter; row: RankingRow; onClose: () => void }) {
    const [detail, setDetail] = useState<RankingRow | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        const params = new URLSearchParams({ seasonId });
        if (type !== "ALL") params.set("type", type);
        clubApi<{ member: RankingRow }>(`/teams/${teamId}/season-ranking/members/${row.id}?${params}`)
            .then((data) => setDetail(data.member))
            .catch((err) => setError(errorMessage(err)));
    }, [teamId, seasonId, type, row.id]);
    const member = detail ?? row;
    return (
        <div className={styles.dialogBackdrop} role="dialog" aria-modal="true" aria-labelledby="member-detail-title" onClick={onClose}>
            <div className={styles.dialog} onClick={(e) => e.stopPropagation()}>
                <div className={styles.spread} style={{ marginBottom: "0.75rem" }}>
                    <h2 id="member-detail-title" className={styles.cardTitle} style={{ margin: 0 }}>{member.name} · {member.rank}위 · {member.points}P</h2>
                    <button type="button" className={styles.button} onClick={onClose} aria-label="닫기">✕</button>
                </div>
                <div className={styles.counts} style={{ marginBottom: "0.75rem" }}>
                    <div className={styles.countCell}><strong>{member.individualPoints}</strong><span>개인전P</span></div>
                    <div className={styles.countCell}><strong>{member.teamPoints}</strong><span>팀전P</span></div>
                    <div className={styles.countCell}><strong>{member.eventPoints}</strong><span>이벤트P</span></div>
                    <div className={styles.countCell}><strong>{member.competitionsPlayed}</strong><span>출전</span></div>
                </div>
                {error && <div className={styles.error}>{error}</div>}
                <section className={styles.card}>
                    <h3 className={styles.cardTitle}>대회별 기록</h3>
                    {member.entries.length === 0 ? (
                        <p className={styles.muted} style={{ margin: 0 }}>기록이 없습니다.</p>
                    ) : (
                        <ul className={styles.memberList}>
                            {member.entries.map((entry) => (
                                <li key={entry.id} className={styles.memberRow}>
                                    <span className={styles.stack} style={{ gap: "0.1rem" }}>
                                        <span className={styles.memberName}>{entry.competitionTitle}</span>
                                        <span className={`${styles.muted} ${styles.small}`}>{entry.competitionDate?.slice(0, 10) ?? ""} · {entryLabel(entry)}</span>
                                    </span>
                                    <strong>{signed(entry.points)}P</strong>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>
        </div>
    );
}
