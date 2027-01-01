'use client';

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import styles from "../club.module.css";
import { clubApi, errorMessage } from "@/lib/club-web/api";
import { ConfirmDialog, type ConfirmRequest, Modal } from "../Modal";
import { COMPETITION_TYPE_LABELS } from "@/lib/club-web/season-types";

type RankPoint = { rank: number; points: number };
type SeasonItem = {
    id: string; name: string; startDate: string; endDate: string; status: string;
    rankingMode: "DATA" | "IMAGE"; scoringMode: "PODIUM" | "FULL_RANK"; points: number[];
    pointTables: { individual: RankPoint[]; team: RankPoint[]; event: RankPoint[] };
    lifecycleStatus: "UPCOMING" | "ACTIVE" | "ENDED";
    finalRanking: unknown | null;
};
type Profile = {
    id: string; name: string; description: string | null; notice: string | null;
    myRole: string; seasonRankingEnabled: boolean; bowlerHiddenEnabled: boolean;
    activeSeason: SeasonItem | null;
};
type Member = { id: string; name: string; role: string; blindAt: string | null };
type ManualCompetition = {
    id: string; name: string; eventDate: string; competitionType: "INDIVIDUAL" | "TEAM" | "EVENT";
    results: { memberId: string; memberDisplayName: string; finalRank: number | null; points: number }[];
};

export const LIFECYCLE_LABELS: Record<string, string> = { UPCOMING: "시작 전", ACTIVE: "진행 중", ENDED: "종료" };

const kstDate = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
const points = (table: RankPoint[]) => table.length ? table.map((item) => item.points) : [5, 3, 1];
const rows = (list: number[]) => list.map((value, index) => ({ rank: index + 1, points: value }));

/** Owner/manager settings: team intro and notice, seasons, point tables and season data (the app's "팀 관리"). */
export default function TeamSettings({ teamId, initialSeasonId }: { teamId: string; initialSeasonId?: string }) {
    const router = useRouter();
    const [profile, setProfile] = useState<Profile | null>(null);
    const [seasons, setSeasons] = useState<SeasonItem[]>([]);
    const [seasonId, setSeasonId] = useState<string | null>(initialSeasonId ?? null);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<string | null>(null);
    const [creating, setCreating] = useState(false);

    const load = useCallback(async () => {
        try {
            const [nextProfile, list] = await Promise.all([
                clubApi<{ profile: Profile }>(`/teams/${teamId}/profile`).then((data) => data.profile),
                clubApi<{ seasons: SeasonItem[]; currentSeason: SeasonItem | null }>(`/teams/${teamId}/seasons`),
            ]);
            setProfile(nextProfile);
            setSeasons(list.seasons);
            setSeasonId((current) => current && list.seasons.some((item) => item.id === current)
                ? current : list.currentSeason?.id ?? nextProfile.activeSeason?.id ?? list.seasons[0]?.id ?? null);
        } catch (err) {
            setError(errorMessage(err));
        }
    }, [teamId]);

    useEffect(() => { void load(); }, [load]);

    if (!profile) return error ? <div className={styles.error}>{error}</div> : <div className={styles.empty}>불러오는 중…</div>;
    const season = seasons.find((item) => item.id === seasonId) ?? null;

    return (
        <div className={styles.stack}>
            {error && <div className={styles.error} role="alert">{error}</div>}
            {done && <div className={styles.notice}>{done}</div>}
            <SettingsForm key={`${season?.id ?? "none"}:${profile.description}:${profile.notice}`} teamId={teamId} profile={profile} season={season}
                onSaved={async (message) => { setDone(message); setError(null); await load(); router.refresh(); }}
                onError={setError} />

            {(profile.seasonRankingEnabled || profile.bowlerHiddenEnabled) && (
                <section className={styles.card}>
                    <div className={styles.spread}>
                        <h2 className={styles.cardTitle} style={{ margin: 0 }}>시즌 목록</h2>
                        <button type="button" className={`${styles.button} ${styles.buttonNavy}`} onClick={() => setCreating(true)}>+ 시즌 만들기</button>
                    </div>
                    {seasons.length === 0 ? <p className={styles.muted}>아직 만든 시즌이 없어요.</p> : (
                        <ul className={styles.memberList}>
                            {seasons.map((item) => (
                                <li key={item.id} className={styles.memberRow}>
                                    <span>
                                        <span className={styles.memberName}>{item.name}</span>
                                        <br /><span className={`${styles.muted} ${styles.small}`}>
                                            {item.startDate} ~ {item.endDate} · {LIFECYCLE_LABELS[item.lifecycleStatus] ?? item.lifecycleStatus}
                                            {profile.bowlerHiddenEnabled ? ` · ${item.rankingMode === "IMAGE" ? "이미지" : "데이터"}` : ""}
                                            {item.finalRanking ? " · 최종 순위 확정" : ""}
                                        </span>
                                    </span>
                                    <button type="button" className={`${styles.button} ${item.id === seasonId ? styles.buttonPrimary : ""}`}
                                        onClick={() => { setSeasonId(item.id); setDone(null); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                                        {item.id === seasonId ? "관리 중" : "관리"}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            )}

            {season && profile.bowlerHiddenEnabled && season.rankingMode === "DATA" && (
                <>
                    <section className={styles.card}>
                        <h2 className={styles.cardTitle}>시즌 데이터 관리</h2>
                        <div className={styles.stack}>
                            <Link className={styles.button} href={`/team/${teamId}/settings/points?seasonId=${season.id}`}>회원별 포인트 조정</Link>
                            <Link className={styles.button} href={`/team/${teamId}/settings/import?seasonId=${season.id}`}>과거 기록 가져오기 (회원별 시즌 순위 직접 입력)</Link>
                            <Link className={styles.button} href={`/team/${teamId}/season?seasonId=${season.id}`}>시즌 순위 보기 · 최종 순위 확정</Link>
                        </div>
                    </section>
                    <ManualCompetitions teamId={teamId} season={season} />
                </>
            )}
            {season && profile.bowlerHiddenEnabled && season.rankingMode === "IMAGE" && (
                <RankingImages teamId={teamId} season={season} />
            )}
            {creating && <CreateSeasonDialog teamId={teamId} hidden={profile.bowlerHiddenEnabled} onClose={() => setCreating(false)}
                onCreated={async (created) => { setCreating(false); setSeasonId(created.id); setDone(`${created.name}을(를) 만들었습니다.`); await load(); }} />}
        </div>
    );
}

function PointTableEditor({ title, value, onChange }: { title: string; value: number[]; onChange: (next: number[]) => void }) {
    return (
        <div className={styles.stack} style={{ gap: "0.4rem" }}>
            <span className={styles.fieldLabel}>{title}</span>
            <div className={styles.row} style={{ flexWrap: "wrap" }}>
                {value.map((item, index) => (
                    <label key={index} className={styles.row} style={{ gap: "0.2rem" }}>
                        <span className={`${styles.muted} ${styles.small}`}>{index + 1}위</span>
                        <input className={styles.input} inputMode="numeric" style={{ width: "3.6rem", textAlign: "center" }} value={item}
                            aria-label={`${title} ${index + 1}위`}
                            onChange={(e) => onChange(value.map((v, i) => i === index ? Math.min(1000, Number(e.target.value.replace(/\D/g, "") || 0)) : v))} />
                    </label>
                ))}
                <button type="button" className={styles.button} onClick={() => onChange([...value, 0])} disabled={value.length >= 100}>+ 순위</button>
                <button type="button" className={styles.button} onClick={() => onChange(value.slice(0, -1))} disabled={value.length <= 1}>−</button>
            </div>
        </div>
    );
}

function SettingsForm({ teamId, profile, season, onSaved, onError }: {
    teamId: string; profile: Profile; season: SeasonItem | null;
    onSaved: (message: string) => Promise<void>; onError: (message: string | null) => void;
}) {
    const hidden = profile.bowlerHiddenEnabled;
    const [description, setDescription] = useState(profile.description ?? "");
    const [notice, setNotice] = useState(profile.notice ?? "");
    const [ranking, setRanking] = useState(hidden || profile.seasonRankingEnabled);
    const [name, setName] = useState(season?.name ?? `${new Date().getFullYear()} 시즌`);
    const [start, setStart] = useState(season?.startDate ?? `${new Date().getFullYear()}-01-01`);
    const [end, setEnd] = useState(season?.endDate ?? `${new Date().getFullYear()}-12-31`);
    const [scoringMode, setScoringMode] = useState<SeasonItem["scoringMode"]>(season?.scoringMode ?? "PODIUM");
    const [rankingMode, setRankingMode] = useState<SeasonItem["rankingMode"]>(season?.rankingMode ?? "DATA");
    const [individual, setIndividual] = useState<number[]>(season ? (hidden ? points(season.pointTables.individual) : (season.points.length ? season.points : [5, 3, 1])) : [5, 3, 1]);
    const [team, setTeam] = useState<number[]>(season ? points(season.pointTables.team) : [5, 3, 1]);
    const [event, setEvent] = useState<number[]>(season ? points(season.pointTables.event) : [5, 3, 1]);
    const [saving, setSaving] = useState(false);
    const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);

    const changeRankingMode = (next: SeasonItem["rankingMode"]) => {
        if (next === rankingMode) return;
        if (!season) { setRankingMode(next); return; }
        setConfirm({
            title: "순위 관리 방식 변경",
            description: next === "IMAGE"
                ? "이미지 방식으로 바꾸면 기존 자동/수동 순위 데이터는 지워지지 않지만 종합 순위에는 보이지 않습니다."
                : "데이터 방식으로 바꾸면 등록한 순위표 이미지는 지워지지 않지만 종합 순위에는 데이터만 보입니다.",
            confirmLabel: next === "IMAGE" ? "이미지 방식으로 변경" : "데이터 방식으로 변경",
            onConfirm: async () => {
                try {
                    await clubApi(`/teams/${teamId}/seasons/${season.id}/ranking-mode`, { method: "PATCH", body: { rankingMode: next, confirmed: true } });
                    setRankingMode(next);
                    await onSaved("순위 관리 방식을 바꿨습니다.");
                } catch (err) { onError(errorMessage(err)); }
            },
        });
    };

    const save = async () => {
        setSaving(true);
        onError(null);
        try {
            await clubApi(`/teams/${teamId}/profile`, {
                method: "PATCH",
                body: {
                    description: description.trim(), notice: notice.trim(),
                    seasonRankingEnabled: hidden ? true : ranking,
                    ...(ranking ? {
                        season: {
                            ...(season ? { id: season.id } : {}),
                            name: name.trim(), startDate: start, endDate: end, scoringMode, rankingMode,
                            ...(hidden
                                ? { pointTables: { individual: rows(individual), team: rows(team), event: rows(event) } }
                                : { points: individual }),
                        },
                    } : {}),
                },
            });
            await onSaved("팀과 시즌 설정을 저장했습니다.");
        } catch (err) {
            onError(errorMessage(err));
        } finally {
            setSaving(false);
        }
    };

    return (
        <section className={`${styles.card} ${styles.form}`}>
            <h2 className={styles.cardTitle} style={{ margin: 0 }}>동호회 소개 · 공지</h2>
            <div className={styles.field}>
                <label htmlFor="team-description">팀 소개</label>
                <textarea id="team-description" className={styles.input} rows={3} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} />
            </div>
            <div className={styles.field}>
                <label htmlFor="team-notice">공지 사항</label>
                <textarea id="team-notice" className={styles.input} rows={3} maxLength={2000} value={notice} onChange={(e) => setNotice(e.target.value)} />
            </div>
            {!hidden && (
                <label className={styles.toggle}>
                    <span><strong>시즌제 순위표</strong><br /><span className={styles.muted}>시즌 기간 동안 포인트로 순위를 매깁니다.</span></span>
                    <input type="checkbox" checked={ranking} onChange={(e) => setRanking(e.target.checked)} />
                </label>
            )}
            {ranking && (
                <>
                    <h2 className={styles.cardTitle} style={{ margin: "0.5rem 0 0" }}>
                        {season ? `시즌 설정 · ${season.name}` : "시즌 설정 (새 시즌)"}
                        {season && <span className={`${styles.badge}`} style={{ marginLeft: "0.4rem" }}>{LIFECYCLE_LABELS[season.lifecycleStatus]}</span>}
                    </h2>
                    <div className={styles.field}>
                        <label htmlFor="season-name">시즌 이름</label>
                        <input id="season-name" className={styles.input} maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
                    </div>
                    <div className={styles.grid2}>
                        <div className={styles.field}>
                            <label htmlFor="season-start">시작일</label>
                            <input id="season-start" type="date" className={styles.input} value={start} onChange={(e) => setStart(e.target.value)} />
                        </div>
                        <div className={styles.field}>
                            <label htmlFor="season-end">종료일</label>
                            <input id="season-end" type="date" className={styles.input} value={end} onChange={(e) => setEnd(e.target.value)} />
                        </div>
                    </div>
                    {hidden ? (
                        <div className={styles.field}>
                            <span className={styles.fieldLabel}>순위 관리 방식</span>
                            <div className={styles.segmented} role="group" aria-label="순위 관리 방식">
                                <button type="button" aria-pressed={rankingMode === "DATA"} onClick={() => changeRankingMode("DATA")}>데이터로 관리</button>
                                <button type="button" aria-pressed={rankingMode === "IMAGE"} onClick={() => changeRankingMode("IMAGE")}>순위표 이미지로 관리</button>
                            </div>
                            <span className={`${styles.muted} ${styles.small}`}>
                                {rankingMode === "DATA" ? "대회 결과와 수동 입력으로 순위를 계산합니다." : "업로드한 순위표 이미지만 보여줍니다."}
                            </span>
                        </div>
                    ) : (
                        <div className={styles.field}>
                            <label htmlFor="season-scoring">점수 방식</label>
                            <select id="season-scoring" className={styles.input} value={scoringMode} onChange={(e) => setScoringMode(e.target.value as SeasonItem["scoringMode"])}>
                                <option value="PODIUM">입상 포인트</option>
                                <option value="FULL_RANK">전체 순위 포인트</option>
                            </select>
                        </div>
                    )}
                    {(!hidden || rankingMode === "DATA") && (
                        <PointTableEditor title={hidden ? "개인전 시즌 순위 포인트" : "시즌 순위 포인트"} value={individual} onChange={setIndividual} />
                    )}
                    {hidden && rankingMode === "DATA" && (
                        <>
                            <PointTableEditor title="팀전 시즌 순위 포인트" value={team} onChange={setTeam} />
                            <PointTableEditor title="이벤트전 시즌 순위 포인트" value={event} onChange={setEvent} />
                        </>
                    )}
                </>
            )}
            <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={saving} onClick={() => void save()}>
                {saving ? "저장 중…" : "저장"}
            </button>
            {confirm && <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />}
        </section>
    );
}

function CreateSeasonDialog({ teamId, hidden, onClose, onCreated }: {
    teamId: string; hidden: boolean; onClose: () => void; onCreated: (season: SeasonItem) => Promise<void>;
}) {
    const year = new Date().getFullYear();
    const [name, setName] = useState(`${year} 시즌`);
    const [start, setStart] = useState(`${year}-01-01`);
    const [end, setEnd] = useState(`${year}-12-31`);
    const [mode, setMode] = useState<"DATA" | "IMAGE">("DATA");
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const submit = async () => {
        if (!name.trim() || !start || !end) { setError("시즌 이름과 시작일·종료일을 확인해주세요."); return; }
        if (start >= end) { setError("종료일은 시작일보다 이후여야 합니다."); return; }
        setBusy(true);
        try {
            const created = await clubApi<SeasonItem>(`/teams/${teamId}/seasons`, {
                method: "POST", body: { name: name.trim(), startDate: start, endDate: end, ...(hidden ? { rankingMode: mode } : {}) },
            });
            await onCreated(created);
        } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
    };
    return (
        <Modal title="새 시즌 만들기" onClose={onClose} footer={(
            <>
                <button type="button" className={styles.button} onClick={onClose}>취소</button>
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={busy} onClick={() => void submit()}>생성</button>
            </>
        )}>
            {error && <div className={styles.error}>{error}</div>}
            <div className={styles.field}>
                <label htmlFor="new-season-name">시즌 이름</label>
                <input id="new-season-name" className={styles.input} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className={styles.grid2}>
                <div className={styles.field}><label htmlFor="new-season-start">시작일</label>
                    <input id="new-season-start" type="date" className={styles.input} value={start} onChange={(e) => setStart(e.target.value)} /></div>
                <div className={styles.field}><label htmlFor="new-season-end">종료일</label>
                    <input id="new-season-end" type="date" className={styles.input} value={end} onChange={(e) => setEnd(e.target.value)} /></div>
            </div>
            {hidden && (
                <div className={styles.segmented} role="group" aria-label="순위 관리 방식">
                    <button type="button" aria-pressed={mode === "DATA"} onClick={() => setMode("DATA")}>데이터</button>
                    <button type="button" aria-pressed={mode === "IMAGE"} onClick={() => setMode("IMAGE")}>이미지</button>
                </div>
            )}
            <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>다른 시즌과 기간이 겹치면 만들 수 없어요.</p>
        </Modal>
    );
}

function ManualCompetitions({ teamId, season }: { teamId: string; season: SeasonItem }) {
    const base = `/teams/${teamId}/seasons/${season.id}/manual-competitions`;
    const [list, setList] = useState<ManualCompetition[] | null>(null);
    const [members, setMembers] = useState<Member[]>([]);
    const [editing, setEditing] = useState<ManualCompetition | "new" | null>(null);
    const [error, setError] = useState<string | null>(null);
    const load = useCallback(async () => {
        try {
            const [data, memberData] = await Promise.all([
                clubApi<{ competitions: ManualCompetition[] }>(base),
                clubApi<{ members: Member[] }>(`/teams/${teamId}/members`),
            ]);
            setList(data.competitions);
            setMembers(memberData.members.filter((item) => !item.blindAt));
        } catch (err) { setError(errorMessage(err)); }
    }, [base, teamId]);
    useEffect(() => { void load(); }, [load]);
    return (
        <section className={styles.card}>
            <div className={styles.spread}>
                <h2 className={styles.cardTitle} style={{ margin: 0 }}>수동 대회</h2>
                <button type="button" className={styles.button} onClick={() => setEditing("new")}>+ 수동 대회 추가</button>
            </div>
            <p className={`${styles.muted} ${styles.small}`}>앱/웹 밖에서 치른 대회 결과를 회원별 순위와 포인트로 입력합니다.</p>
            {error && <div className={styles.error}>{error}</div>}
            {!list ? <p className={styles.muted}>불러오는 중…</p> : list.length === 0 ? <p className={styles.muted}>등록된 수동 대회가 없습니다.</p> : (
                <ul className={styles.memberList}>
                    {list.map((item) => (
                        <li key={item.id} className={styles.memberRow}>
                            <span>
                                <span className={styles.memberName}>{item.name}</span>
                                <br /><span className={`${styles.muted} ${styles.small}`}>{kstDate(item.eventDate)} · {COMPETITION_TYPE_LABELS[item.competitionType]} · {item.results.length}명</span>
                            </span>
                            <button type="button" className={styles.button} onClick={() => setEditing(item)}>수정</button>
                        </li>
                    ))}
                </ul>
            )}
            {editing && <ManualCompetitionEditor season={season} members={members} initial={editing === "new" ? null : editing}
                onClose={() => setEditing(null)}
                onSave={async (body) => {
                    if (editing === "new") await clubApi(base, { method: "POST", body });
                    else await clubApi(`${base}/${editing.id}`, { method: "PATCH", body });
                    setEditing(null);
                    await load();
                }} />}
        </section>
    );
}

function ManualCompetitionEditor({ season, members, initial, onClose, onSave }: {
    season: SeasonItem; members: Member[]; initial: ManualCompetition | null; onClose: () => void;
    onSave: (body: Record<string, unknown>) => Promise<void>;
}) {
    const [name, setName] = useState(initial?.name ?? "");
    const [date, setDate] = useState(initial ? kstDate(initial.eventDate) : season.startDate);
    const [type, setType] = useState<ManualCompetition["competitionType"]>(initial?.competitionType ?? "INDIVIDUAL");
    const [results, setResults] = useState<Record<string, { rank: string; points: string }>>(() => Object.fromEntries(
        (initial?.results ?? []).map((item) => [item.memberId, { rank: item.finalRank == null ? "" : String(item.finalRank), points: String(item.points) }]),
    ));
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const set = (memberId: string, key: "rank" | "points", value: string) => setResults((current) => ({
        ...current, [memberId]: { rank: current[memberId]?.rank ?? "", points: current[memberId]?.points ?? "", [key]: value.replace(/\D/g, "").slice(0, 6) },
    }));
    const entered = Object.entries(results).filter(([, value]) => value.points !== "" || value.rank !== "");
    const submit = async () => {
        if (!name.trim() || !date) { setError("대회명과 날짜를 입력해주세요."); return; }
        if (entered.length === 0) { setError("결과를 입력할 회원을 한 명 이상 채워주세요."); return; }
        setBusy(true);
        setError(null);
        try {
            await onSave({
                name: name.trim(), eventDate: date, competitionType: type,
                results: entered.map(([memberId, value]) => ({ memberId, finalRank: value.rank === "" ? null : Number(value.rank), points: Number(value.points || 0) })),
            });
        } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
    };
    return (
        <Modal title={initial ? "수동 대회 수정" : "수동 대회 추가"} onClose={onClose} footer={(
            <>
                <button type="button" className={styles.button} onClick={onClose}>취소</button>
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={busy} onClick={() => void submit()}>저장</button>
            </>
        )}>
            {error && <div className={styles.error}>{error}</div>}
            <div className={styles.field}><label htmlFor="manual-name">대회명</label>
                <input id="manual-name" className={styles.input} value={name} maxLength={100} onChange={(e) => setName(e.target.value)} /></div>
            <div className={styles.grid2}>
                <div className={styles.field}><label htmlFor="manual-date">날짜</label>
                    <input id="manual-date" type="date" className={styles.input} min={season.startDate} max={season.endDate} value={date} onChange={(e) => setDate(e.target.value)} /></div>
                <div className={styles.field}><label htmlFor="manual-type">대회 유형</label>
                    <select id="manual-type" className={styles.input} value={type} onChange={(e) => setType(e.target.value as ManualCompetition["competitionType"])}>
                        <option value="INDIVIDUAL">개인전</option><option value="TEAM">팀전</option><option value="EVENT">이벤트전</option>
                    </select></div>
            </div>
            <p className={styles.fieldLabel} style={{ margin: 0 }}>회원 결과 ({entered.length}명 입력) · 참가하지 않은 회원은 비워두세요</p>
            <ul className={styles.memberList}>
                {members.map((member) => (
                    <li key={member.id} className={styles.memberRow}>
                        <span className={styles.memberName}>{member.name}</span>
                        <span className={styles.row}>
                            <input className={styles.input} style={{ width: "3.6rem", textAlign: "center" }} inputMode="numeric" placeholder="순위"
                                aria-label={`${member.name} 순위`} value={results[member.id]?.rank ?? ""} onChange={(e) => set(member.id, "rank", e.target.value)} />
                            <input className={styles.input} style={{ width: "4.2rem", textAlign: "center" }} inputMode="numeric" placeholder="P"
                                aria-label={`${member.name} 포인트`} value={results[member.id]?.points ?? ""} onChange={(e) => set(member.id, "points", e.target.value)} />
                        </span>
                    </li>
                ))}
            </ul>
        </Modal>
    );
}

function RankingImages({ teamId, season }: { teamId: string; season: SeasonItem }) {
    const base = `/teams/${teamId}/seasons/${season.id}/ranking-images`;
    const [images, setImages] = useState<{ id: string; size: number; displayOrder: number }[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
    const input = useRef<HTMLInputElement>(null);
    const load = useCallback(async () => {
        try { setImages((await clubApi<{ images: { id: string; size: number; displayOrder: number }[] }>(base)).images); }
        catch (err) { setError(errorMessage(err)); }
    }, [base]);
    useEffect(() => { void load(); }, [load]);
    const upload = async (file: File) => {
        if (file.size > 5 * 1024 * 1024) { setError("순위표 이미지는 파일당 5MB 이하여야 합니다."); return; }
        setBusy(true);
        setError(null);
        const form = new FormData();
        form.append("image", file);
        try { await clubApi(base, { method: "POST", body: form }); await load(); }
        catch (err) { setError(errorMessage(err)); }
        finally { setBusy(false); if (input.current) input.current.value = ""; }
    };
    return (
        <section className={styles.card}>
            <div className={styles.spread}>
                <h2 className={styles.cardTitle} style={{ margin: 0 }}>순위표 이미지 ({images?.length ?? 0}/10)</h2>
                <button type="button" className={`${styles.button} ${styles.buttonNavy}`} disabled={busy || (images?.length ?? 0) >= 10} onClick={() => input.current?.click()}>
                    {busy ? "올리는 중…" : "+ 이미지 추가"}
                </button>
                <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
            </div>
            {error && <div className={styles.error}>{error}</div>}
            <div className={styles.stack} style={{ marginTop: "0.6rem" }}>
                {images?.map((image) => (
                    <figure key={image.id} style={{ margin: 0 }}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={`/api/mobile/v1${base}/${image.id}`} alt={`순위표 ${image.displayOrder + 1}`} style={{ width: "100%", borderRadius: "0.6rem" }} loading="lazy" />
                        <figcaption className={styles.spread}>
                            <span className={`${styles.muted} ${styles.small}`}>순위표 {image.displayOrder + 1} · {Math.ceil(image.size / 1024)}KB</span>
                            <button type="button" className={`${styles.button} ${styles.buttonDanger}`} onClick={() => setConfirm({
                                title: "순위표 이미지 삭제", description: "이 이미지를 삭제합니다.", danger: true, confirmLabel: "삭제",
                                onConfirm: async () => {
                                    try { await clubApi(`${base}/${image.id}`, { method: "DELETE" }); await load(); }
                                    catch (err) { setError(errorMessage(err)); }
                                },
                            })}>삭제</button>
                        </figcaption>
                    </figure>
                ))}
            </div>
            <Link href={`/team/${teamId}/season?seasonId=${season.id}`} className={styles.button} style={{ marginTop: "0.6rem" }}>시즌 순위 직접 지정 · 최종 순위 확정</Link>
            {confirm && <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />}
        </section>
    );
}
