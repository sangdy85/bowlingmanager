'use client';

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import styles from "../club.module.css";
import { clubApi, errorMessage } from "@/lib/club-web/api";
import { COMPETITION_TYPE_LABELS, type SeasonRanking } from "@/lib/club-web/season-types";
import { Modal } from "../Modal";

type Member = { id: string; name: string; blindAt: string | null };
type CompType = "INDIVIDUAL" | "TEAM" | "EVENT";
type ManualCompetition = {
    id: string; name: string; eventDate: string; competitionType: CompType;
    results: { memberId: string; finalRank: number | null; points: number }[];
};
type GridCompetition = { key: string; id: string | null; name: string; eventDate: string; competitionType: CompType };
type Cell = { rank: string; points: string };
type Batch = {
    id: string; mode: "DETAILED" | "OPENING_BALANCE"; note: string | null; rowCount: number; totalPoints: number;
    enteredByName: string; createdAt: string; reversedAt: string | null; reversedByName: string | null; reversalReason: string | null;
};
type ImportRow = { memberId: string; memberLabel?: string; eventDate: string; competitionType: CompType; placement: string; points: string; note: string };
type Preview = {
    importHash: string;
    summary: { totalRows: number; totalPoints: number };
    memberChanges: { memberId: string; memberName: string; previousPoints: number; importedPoints: number; totalPoints: number }[];
};

const kstDate = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
const digits = (value: string, max = 6) => value.replace(/\D/g, "").slice(0, max);

/** Bring records from before the club used BowlingManager into a data-mode season (the app's "회원별 시즌 순위 입력"). */
export default function LegacyImport({ teamId, seasonId }: { teamId: string; seasonId?: string }) {
    const [ranking, setRanking] = useState<SeasonRanking | null>(null);
    const [members, setMembers] = useState<Member[]>([]);
    const [batches, setBatches] = useState<Batch[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<string | null>(null);
    const [view, setView] = useState<null | "grid" | "rows">(null);
    const [reverse, setReverse] = useState<Batch | null>(null);

    const season = ranking?.season ?? null;
    const load = useCallback(async () => {
        try {
            const data = await clubApi<SeasonRanking>(`/teams/${teamId}/season-ranking${seasonId ? `?seasonId=${encodeURIComponent(seasonId)}` : ""}`);
            setRanking(data);
            const memberData = await clubApi<{ members: Member[] }>(`/teams/${teamId}/members`);
            setMembers(memberData.members.filter((item) => !item.blindAt));
            if (data.season && data.rankingMode === "DATA") {
                setBatches((await clubApi<{ batches: Batch[] }>(`/teams/${teamId}/seasons/${data.season.id}/legacy-imports`)).batches);
            }
        } catch (err) { setError(errorMessage(err)); }
    }, [teamId, seasonId]);
    useEffect(() => { void load(); }, [load]);

    if (!ranking) return error ? <div className={styles.error}>{error}</div> : <div className={styles.empty}>불러오는 중…</div>;
    if (!season) return <div className={`${styles.card} ${styles.empty}`}>활성 시즌이 없습니다.</div>;
    if (ranking.rankingMode !== "DATA") return <div className={`${styles.card} ${styles.empty}`}>데이터 관리 방식의 시즌에서만 사용할 수 있습니다.</div>;

    const finished = async (message: string) => { setView(null); setDone(message); setError(null); await load(); window.scrollTo({ top: 0 }); };

    return (
        <div className={styles.stack}>
            <section className={styles.card}>
                <h1 className={styles.title} style={{ marginBottom: "0.25rem" }}>과거 기록 가져오기</h1>
                <p className={styles.muted} style={{ margin: 0 }}>{season.name} ({season.startDate} ~ {season.endDate})</p>
                <p className={`${styles.muted} ${styles.small}`}>BowlingManager를 쓰기 전의 대회 성적이나 현재 포인트를 입력하면 시즌 순위에 함께 반영됩니다.</p>
                <Link href={`/team/${teamId}/settings?seasonId=${season.id}`} className={styles.backLink}>← 운영 설정</Link>
            </section>
            {error && <div className={styles.error} role="alert">{error}</div>}
            {done && <div className={styles.notice}>{done}</div>}
            {view === null && (
                <section className={styles.card}>
                    <div className={styles.stack}>
                        <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} onClick={() => { setDone(null); setView("grid"); }}>회원별 순위·포인트 표로 입력</button>
                        <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>과거 대회를 추가하고 회원마다 순위와 포인트를 칸에 채웁니다. 실제 총점과 다르면 총점 보정도 할 수 있어요.</p>
                        <button type="button" className={styles.button} onClick={() => { setDone(null); setView("rows"); }}>줄 단위 입력 · CSV 가져오기 · 현재 포인트만 입력</button>
                    </div>
                </section>
            )}
            {view === "grid" && <StructuredGrid teamId={teamId} seasonId={season.id} season={season} members={members} ranking={ranking}
                onCancel={() => setView(null)} onSaved={() => finished("과거 대회 기록을 저장했습니다.")} />}
            {view === "rows" && <RowImport teamId={teamId} seasonId={season.id} members={members}
                onCancel={() => setView(null)} onSaved={() => finished("기존 시즌 데이터를 등록했습니다.")} />}

            <section className={styles.card}>
                <h2 className={styles.cardTitle}>가져오기 이력</h2>
                {batches.length === 0 ? <p className={styles.muted}>등록된 기존 시즌 데이터가 없습니다.</p> : (
                    <ul className={styles.memberList}>
                        {batches.map((batch) => (
                            <li key={batch.id} className={styles.memberRow}>
                                <span>
                                    <span className={styles.memberName}>{batch.mode === "DETAILED" ? "대회별 기록" : "현재 포인트"} · {batch.rowCount}줄 · {batch.totalPoints}P</span>
                                    <br /><span className={`${styles.muted} ${styles.small}`}>
                                        {kstDate(batch.createdAt)} {batch.enteredByName}
                                        {batch.reversedAt ? ` · 취소됨 (${batch.reversalReason ?? ""})` : ""}
                                    </span>
                                </span>
                                {!batch.reversedAt && <button type="button" className={styles.button} onClick={() => setReverse(batch)}>취소</button>}
                            </li>
                        ))}
                    </ul>
                )}
            </section>
            {reverse && <ReverseDialog onClose={() => setReverse(null)} onSubmit={async (reason) => {
                await clubApi(`/teams/${teamId}/seasons/${season.id}/legacy-imports/${reverse.id}/reverse`, { method: "POST", body: { reason } });
                setReverse(null);
                await finished("가져온 기록을 취소했습니다. 기록은 취소 이력으로 남습니다.");
            }} />}
        </div>
    );
}

function StructuredGrid({ teamId, seasonId, season, members, ranking, onCancel, onSaved }: {
    teamId: string; seasonId: string; season: NonNullable<SeasonRanking["season"]>; members: Member[]; ranking: SeasonRanking;
    onCancel: () => void; onSaved: () => void;
}) {
    const [competitions, setCompetitions] = useState<GridCompetition[]>([]);
    const [cells, setCells] = useState<Record<string, Cell>>({});
    const [targets, setTargets] = useState<Record<string, string>>({});
    const [adding, setAdding] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);
    const currentPoints = useMemo(() => new Map(ranking.rankings.map((row) => [row.id, row.points])), [ranking]);

    useEffect(() => {
        clubApi<{ competitions: ManualCompetition[] }>(`/teams/${teamId}/seasons/${seasonId}/manual-competitions`).then((data) => {
            setCompetitions(data.competitions.map((item) => ({ key: item.id, id: item.id, name: item.name, eventDate: kstDate(item.eventDate), competitionType: item.competitionType })));
            const next: Record<string, Cell> = {};
            for (const item of data.competitions) for (const result of item.results) {
                next[`${item.id}|${result.memberId}`] = { rank: result.finalRank == null ? "" : String(result.finalRank), points: String(result.points) };
            }
            setCells(next);
        }).catch((err) => setError(errorMessage(err)));
    }, [teamId, seasonId]);

    const setCell = (key: string, field: keyof Cell, value: string) => setCells((current) => ({
        ...current, [key]: { rank: current[key]?.rank ?? "", points: current[key]?.points ?? "", [field]: digits(value) },
    }));
    const filled = (competition: GridCompetition) => members.filter((member) => {
        const cell = cells[`${competition.key}|${member.id}`];
        return cell && (cell.rank !== "" || cell.points !== "");
    });

    const save = async () => {
        const empty = competitions.filter((item) => filled(item).length === 0);
        const targetTotals = Object.entries(targets).filter(([, value]) => value !== "").map(([memberId, value]) => ({ memberId, targetTotal: Number(value) }));
        if (empty.length > 0) { setError(`각 대회에 한 명 이상의 순위 또는 포인트를 입력해주세요: ${empty.map((item) => item.name).join(", ")}`); return; }
        if (competitions.length === 0 && targetTotals.length === 0) { setError("대회 또는 총점 보정을 입력해주세요."); return; }
        setSaving(true);
        setError(null);
        try {
            await clubApi(`/teams/${teamId}/seasons/${seasonId}/structured-ranking`, {
                method: "POST",
                body: {
                    competitions: competitions.map((item) => ({
                        ...(item.id ? { id: item.id } : {}),
                        name: item.name, eventDate: item.eventDate, competitionType: item.competitionType,
                        results: filled(item).map((member) => {
                            const cell = cells[`${item.key}|${member.id}`];
                            return { memberId: member.id, finalRank: cell.rank === "" ? null : Number(cell.rank), points: Number(cell.points || 0) };
                        }),
                    })),
                    targetTotals,
                },
            });
            onSaved();
        } catch (err) { setError(errorMessage(err)); } finally { setSaving(false); }
    };

    return (
        <section className={styles.card}>
            <div className={styles.spread}>
                <h2 className={styles.cardTitle} style={{ margin: 0 }}>회원별 순위·포인트 표</h2>
                <button type="button" className={`${styles.button} ${styles.buttonNavy}`} onClick={() => setAdding(true)}>+ 과거 대회 추가</button>
            </div>
            <p className={`${styles.muted} ${styles.small}`}>칸마다 순위와 포인트(P)를 입력하세요. 참가하지 않은 회원은 비워두면 됩니다. “실제 총점”에 값을 넣으면 그 점수가 되도록 차이만큼 보정합니다.</p>
            {error && <div className={styles.error} role="alert">{error}</div>}
            <div className={styles.tableWrap}>
                <table className={styles.rankTable}>
                    <thead>
                        <tr>
                            <th className={styles.stickyName} style={{ left: 0 }}>회원</th>
                            {competitions.map((item) => (
                                <th key={item.key} className={styles.cellSmall}>
                                    {item.name}{"\n"}{item.eventDate} · {COMPETITION_TYPE_LABELS[item.competitionType]}
                                    {!item.id && <>{"\n"}<button type="button" className={styles.button} style={{ padding: "0.1rem 0.4rem" }}
                                        onClick={() => setCompetitions((list) => list.filter((c) => c.key !== item.key))}>삭제</button></>}
                                </th>
                            ))}
                            <th>현재P</th>
                            <th>실제 총점</th>
                        </tr>
                    </thead>
                    <tbody>
                        {members.map((member) => (
                            <tr key={member.id}>
                                <td className={styles.stickyName} style={{ left: 0 }}>{member.name}</td>
                                {competitions.map((item) => {
                                    const key = `${item.key}|${member.id}`;
                                    return (
                                        <td key={item.key} style={{ padding: "0.2rem", whiteSpace: "nowrap" }}>
                                            <input className={styles.input} style={{ width: "2.8rem", padding: "0.35rem 0.2rem", textAlign: "center" }} inputMode="numeric"
                                                placeholder="위" aria-label={`${member.name} ${item.name} 순위`} value={cells[key]?.rank ?? ""} onChange={(e) => setCell(key, "rank", e.target.value)} />
                                            <input className={styles.input} style={{ width: "3.2rem", padding: "0.35rem 0.2rem", textAlign: "center", marginLeft: "0.15rem" }} inputMode="numeric"
                                                placeholder="P" aria-label={`${member.name} ${item.name} 포인트`} value={cells[key]?.points ?? ""} onChange={(e) => setCell(key, "points", e.target.value)} />
                                        </td>
                                    );
                                })}
                                <td>{currentPoints.get(member.id) ?? 0}</td>
                                <td style={{ padding: "0.2rem" }}>
                                    <input className={styles.input} style={{ width: "4.2rem", padding: "0.35rem 0.2rem", textAlign: "center" }} inputMode="numeric"
                                        aria-label={`${member.name} 실제 총점`} value={targets[member.id] ?? ""} onChange={(e) => setTargets((t) => ({ ...t, [member.id]: digits(e.target.value, 7) }))} />
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            <div className={styles.row} style={{ marginTop: "0.75rem" }}>
                <button type="button" className={styles.button} onClick={onCancel}>취소</button>
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} style={{ flex: 1 }} disabled={saving} onClick={() => void save()}>{saving ? "저장 중…" : "저장"}</button>
            </div>
            {adding && <AddCompetitionDialog season={season} onClose={() => setAdding(false)} onAdd={(item) => {
                setCompetitions((list) => [...list, { ...item, key: `new-${Date.now()}`, id: null }]);
                setAdding(false);
            }} />}
        </section>
    );
}

function AddCompetitionDialog({ season, onClose, onAdd }: {
    season: NonNullable<SeasonRanking["season"]>; onClose: () => void; onAdd: (item: { name: string; eventDate: string; competitionType: CompType }) => void;
}) {
    const [name, setName] = useState("");
    const [date, setDate] = useState(season.startDate);
    const [type, setType] = useState<CompType>("INDIVIDUAL");
    const valid = name.trim().length > 0 && date >= season.startDate && date <= season.endDate;
    return (
        <Modal title="과거 대회 추가" onClose={onClose} footer={(
            <>
                <button type="button" className={styles.button} onClick={onClose}>취소</button>
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={!valid} onClick={() => onAdd({ name: name.trim(), eventDate: date, competitionType: type })}>추가</button>
            </>
        )}>
            <div className={styles.field}><label htmlFor="legacy-comp-name">대회명</label>
                <input id="legacy-comp-name" className={styles.input} maxLength={100} value={name} onChange={(e) => setName(e.target.value)} /></div>
            <div className={styles.grid2}>
                <div className={styles.field}><label htmlFor="legacy-comp-date">날짜</label>
                    <input id="legacy-comp-date" type="date" className={styles.input} min={season.startDate} max={season.endDate} value={date} onChange={(e) => setDate(e.target.value)} /></div>
                <div className={styles.field}><label htmlFor="legacy-comp-type">유형</label>
                    <select id="legacy-comp-type" className={styles.input} value={type} onChange={(e) => setType(e.target.value as CompType)}>
                        <option value="INDIVIDUAL">개인전</option><option value="TEAM">팀전</option><option value="EVENT">이벤트전</option>
                    </select></div>
            </div>
            <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>시즌 기간({season.startDate} ~ {season.endDate}) 안의 날짜만 넣을 수 있어요.</p>
        </Modal>
    );
}

function parseCsvLine(line: string) {
    const values: string[] = [];
    let buffer = "";
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
            if (quoted && line[i + 1] === '"') { buffer += '"'; i++; } else quoted = !quoted;
        } else if (char === "," && !quoted) { values.push(buffer); buffer = ""; } else buffer += char;
    }
    if (quoted) throw new Error("CSV 따옴표 형식을 확인해주세요.");
    values.push(buffer);
    return values;
}

/** Same CSV format as the app: member, points and, for detailed rows, date|month, competitionType, placement, note. */
function parseCsv(source: string, members: Member[]): { mode: "DETAILED" | "OPENING_BALANCE"; rows: ImportRow[] } {
    const lines = source.replace(/^\ufeff/, "").split(/\r?\n/).filter((line) => line.trim()).map(parseCsvLine);
    if (lines.length < 2) throw new Error("CSV 데이터가 없습니다.");
    const headers = lines[0].map((value) => value.trim().toLowerCase());
    const col = (name: string) => headers.indexOf(name);
    const memberIndex = col("member");
    const pointsIndex = col("points");
    const dateIndex = col("date") >= 0 ? col("date") : col("month");
    if (memberIndex < 0 || pointsIndex < 0) throw new Error("member, points 열이 필요합니다.");
    const detailed = dateIndex >= 0;
    const typeIndex = col("competitiontype");
    const placementIndex = col("placement");
    const noteIndex = col("note");
    if (detailed && (typeIndex < 0 || placementIndex < 0)) throw new Error("상세 CSV에는 date/month, competitionType, placement 열이 필요합니다.");
    const value = (row: string[], index: number) => index < 0 || index >= row.length ? "" : row[index].trim();
    const byName = new Map(members.map((member) => [member.name.trim(), member.id]));
    return {
        mode: detailed ? "DETAILED" : "OPENING_BALANCE",
        rows: lines.slice(1).map((row) => {
            const label = value(row, memberIndex);
            const type = value(row, typeIndex).toUpperCase();
            return {
                memberId: byName.get(label) ?? "", memberLabel: label,
                eventDate: value(row, dateIndex), competitionType: (["INDIVIDUAL", "TEAM", "EVENT"].includes(type) ? type : "INDIVIDUAL") as CompType,
                placement: digits(value(row, placementIndex)), points: digits(value(row, pointsIndex)), note: value(row, noteIndex),
            };
        }),
    };
}

const emptyRow = (): ImportRow => ({ memberId: "", eventDate: "", competitionType: "INDIVIDUAL", placement: "", points: "", note: "" });

function RowImport({ teamId, seasonId, members, onCancel, onSaved }: {
    teamId: string; seasonId: string; members: Member[]; onCancel: () => void; onSaved: () => void;
}) {
    const [mode, setMode] = useState<"DETAILED" | "OPENING_BALANCE">("DETAILED");
    const [rows, setRows] = useState<ImportRow[]>([emptyRow()]);
    const [note, setNote] = useState("");
    const [csv, setCsv] = useState("");
    const [preview, setPreview] = useState<Preview | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const base = `/teams/${teamId}/seasons/${seasonId}/legacy-imports`;
    const update = (index: number, patch: Partial<ImportRow>) => { setPreview(null); setRows((list) => list.map((row, i) => i === index ? { ...row, ...patch } : row)); };
    const body = () => ({
        mode, ...(note.trim() ? { note: note.trim() } : {}),
        rows: rows.map((row) => mode === "OPENING_BALANCE"
            ? { memberId: row.memberId, points: Number(row.points), ...(row.note.trim() ? { note: row.note.trim() } : {}) }
            : { memberId: row.memberId, eventDate: row.eventDate.trim(), competitionType: row.competitionType, placement: Number(row.placement), points: Number(row.points), ...(row.note.trim() ? { note: row.note.trim() } : {}) }),
    });
    const complete = rows.length > 0 && rows.every((row) => row.memberId && Number(row.points) > 0
        && (mode === "OPENING_BALANCE" || (/^\d{4}-\d{2}(-\d{2})?$/.test(row.eventDate.trim()) && Number(row.placement) >= 1)));

    const loadCsv = (text: string) => {
        try {
            const parsed = parseCsv(text, members);
            setMode(parsed.mode);
            setRows(parsed.rows);
            setPreview(null);
            const unmatched = parsed.rows.filter((row) => !row.memberId).length;
            setError(unmatched ? `이름이 회원과 맞지 않는 줄이 ${unmatched}개 있어요. 회원을 직접 골라주세요.` : null);
        } catch (err) { setError(errorMessage(err)); }
    };

    return (
        <section className={styles.card}>
            <h2 className={styles.cardTitle}>줄 단위 입력</h2>
            <div className={styles.segmented} role="group" aria-label="입력 방식">
                <button type="button" aria-pressed={mode === "DETAILED"} onClick={() => { setMode("DETAILED"); setPreview(null); }}>대회별 기록</button>
                <button type="button" aria-pressed={mode === "OPENING_BALANCE"} onClick={() => { setMode("OPENING_BALANCE"); setPreview(null); }}>현재 포인트만</button>
            </div>
            <p className={`${styles.muted} ${styles.small}`}>
                {mode === "DETAILED" ? "회원마다 날짜(또는 월), 경기 종류, 순위, 포인트를 한 줄씩 입력합니다." : "지금까지 쌓인 회원별 포인트만 한 번에 넣습니다. 회원당 한 줄이에요."}
            </p>
            <details style={{ marginBottom: "0.6rem" }}>
                <summary style={{ cursor: "pointer" }}>CSV로 가져오기</summary>
                <p className={`${styles.muted} ${styles.small}`}>첫 줄 머리글: <code>member,date,competitionType,placement,points,note</code> (현재 포인트만이면 <code>member,points</code>). 종류는 INDIVIDUAL/TEAM/EVENT.</p>
                <input type="file" accept=".csv,text/csv" aria-label="CSV 파일" onChange={async (e) => { const file = e.target.files?.[0]; if (file) loadCsv(await file.text()); }} />
                <textarea className={styles.input} rows={4} placeholder="또는 CSV 내용을 붙여넣으세요" value={csv} onChange={(e) => setCsv(e.target.value)} style={{ marginTop: "0.4rem" }} />
                <button type="button" className={styles.button} disabled={!csv.trim()} onClick={() => loadCsv(csv)}>붙여넣은 CSV 불러오기</button>
            </details>
            {error && <div className={styles.error} role="alert">{error}</div>}
            <ul className={styles.memberList}>
                {rows.map((row, index) => (
                    <li key={index} className={styles.memberRow} style={{ flexWrap: "wrap", gap: "0.3rem" }}>
                        <select className={styles.input} style={{ flex: "1 1 7rem" }} aria-label={`${index + 1}줄 회원`} value={row.memberId} onChange={(e) => update(index, { memberId: e.target.value })}>
                            <option value="">{row.memberLabel ? `확인 필요: ${row.memberLabel}` : "회원 선택"}</option>
                            {members.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
                        </select>
                        {mode === "DETAILED" && (
                            <>
                                <input className={styles.input} style={{ width: "7.2rem" }} placeholder="2026-01 또는 2026-01-15" aria-label={`${index + 1}줄 날짜`}
                                    value={row.eventDate} onChange={(e) => update(index, { eventDate: e.target.value })} />
                                <select className={styles.input} style={{ width: "5.6rem" }} aria-label={`${index + 1}줄 종류`} value={row.competitionType} onChange={(e) => update(index, { competitionType: e.target.value as CompType })}>
                                    <option value="INDIVIDUAL">개인전</option><option value="TEAM">팀전</option><option value="EVENT">이벤트전</option>
                                </select>
                                <input className={styles.input} style={{ width: "3.4rem" }} inputMode="numeric" placeholder="순위" aria-label={`${index + 1}줄 순위`}
                                    value={row.placement} onChange={(e) => update(index, { placement: digits(e.target.value) })} />
                            </>
                        )}
                        <input className={styles.input} style={{ width: "4.2rem" }} inputMode="numeric" placeholder="P" aria-label={`${index + 1}줄 포인트`}
                            value={row.points} onChange={(e) => update(index, { points: digits(e.target.value) })} />
                        <input className={styles.input} style={{ flex: "1 1 6rem" }} maxLength={500} placeholder="메모 (선택)" aria-label={`${index + 1}줄 메모`}
                            value={row.note} onChange={(e) => update(index, { note: e.target.value })} />
                        <button type="button" className={styles.button} aria-label={`${index + 1}줄 삭제`} onClick={() => { setPreview(null); setRows((list) => list.filter((_, i) => i !== index)); }}>✕</button>
                    </li>
                ))}
            </ul>
            <button type="button" className={styles.button} disabled={rows.length >= 1000} onClick={() => { setPreview(null); setRows((list) => [...list, emptyRow()]); }}>+ 줄 추가</button>
            <div className={styles.field} style={{ marginTop: "0.6rem" }}>
                <label htmlFor="legacy-note">이번 가져오기 메모 (선택)</label>
                <input id="legacy-note" className={styles.input} maxLength={500} value={note} onChange={(e) => { setNote(e.target.value); setPreview(null); }} />
            </div>
            {preview && (
                <div className={styles.notice} style={{ marginTop: "0.6rem" }}>
                    <strong>미리보기 · {preview.summary.totalRows}줄 · 총 {preview.summary.totalPoints}P</strong>
                    <ul style={{ margin: "0.4rem 0 0", paddingLeft: "1.1rem" }}>
                        {preview.memberChanges.map((item) => <li key={item.memberId}>{item.memberName}: {item.previousPoints}P + {item.importedPoints}P = {item.totalPoints}P</li>)}
                    </ul>
                </div>
            )}
            <div className={styles.row} style={{ marginTop: "0.75rem" }}>
                <button type="button" className={styles.button} onClick={onCancel}>취소</button>
                {preview ? (
                    <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} style={{ flex: 1 }} disabled={busy} onClick={async () => {
                        setBusy(true); setError(null);
                        try { await clubApi(base, { method: "POST", body: { ...body(), importHash: preview.importHash } }); onSaved(); }
                        catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
                    }}>등록</button>
                ) : (
                    <button type="button" className={`${styles.button} ${styles.buttonNavy}`} style={{ flex: 1 }} disabled={busy || !complete} onClick={async () => {
                        setBusy(true); setError(null);
                        try { setPreview(await clubApi<Preview>(`${base}/preview`, { method: "POST", body: body() })); }
                        catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
                    }}>{complete ? "입력 내용 확인 (미리보기)" : "빈 칸을 채워주세요"}</button>
                )}
            </div>
        </section>
    );
}

function ReverseDialog({ onClose, onSubmit }: { onClose: () => void; onSubmit: (reason: string) => Promise<void> }) {
    const [reason, setReason] = useState("");
    const [error, setError] = useState<string | null>(null);
    return (
        <Modal title="가져온 기록 취소" onClose={onClose} footer={(
            <>
                <button type="button" className={styles.button} onClick={onClose}>닫기</button>
                <button type="button" className={`${styles.button} ${styles.buttonDanger}`} disabled={!reason.trim()} onClick={async () => {
                    try { await onSubmit(reason.trim()); } catch (err) { setError(errorMessage(err)); }
                }}>취소 기록 남기기</button>
            </>
        )}>
            {error && <div className={styles.error}>{error}</div>}
            <p className={styles.muted} style={{ margin: 0 }}>이 묶음의 포인트가 시즌 순위에서 빠집니다. 기록 자체는 취소 이력으로 남아요.</p>
            <input className={styles.input} maxLength={500} placeholder="취소 사유" aria-label="취소 사유" value={reason} onChange={(e) => setReason(e.target.value)} />
        </Modal>
    );
}
