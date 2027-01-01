'use client';

import { useCallback, useEffect, useMemo, useState } from "react";
import styles from "../club.module.css";
import { ClubApiError, clubApi, errorMessage } from "@/lib/club-web/api";
import {
    type EventCompetition, type IndividualCompetition, type TeamCompetition,
    EVENT_STATUS_LABELS, EVENT_VOTE_PICKS, INDIVIDUAL_STATUS_LABELS, remainingLabel, TEAM_STATUS_LABELS,
} from "@/lib/club-web/competition-types";
import ShareImagePanel from "@/components/share/ShareImagePanel";
import CompetitionManage, { errorCode } from "./CompetitionManage";
import type { BandShareTable } from "@/lib/band/share-table";

type Props = {
    teamId: string; eventId: string; type: string; mode: string | null; parentStatus: string; manager: boolean; onChanged: () => void; shareTitle?: string;
    attendance?: { memberId: string; name: string; status: string }[] | null;
};

const LIVE_STATUSES = new Set(["VOTING_OPEN", "REVEALING", "DRAFT_IN_PROGRESS", "LUCKY_DRAW"]);

/**
 * Bowler Hidden card. Members follow the competition and take their own steps (EVENT
 * vote, captain pick); owners and managers also get the organizer tools below it.
 */
export default function CompetitionCard({ teamId, eventId, type, mode, parentStatus, manager, onChanged, shareTitle, attendance = null }: Props) {
    const path = type === "EVENT" ? "competition/event" : type === "TEAM" ? "competition/team" : "competition";
    const url = `/teams/${teamId}/events/${eventId}/${path}`;
    const [state, setState] = useState<unknown>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [loadedAt, setLoadedAt] = useState(() => Date.now());

    const load = useCallback(async () => {
        try {
            setState(await clubApi<unknown>(url));
            setLoadedAt(Date.now());
            setLoadError(null);
        } catch (err) {
            setLoadError(err instanceof ClubApiError && err.code === "NOT_PARTICIPANT"
                ? "참석이 확정된 참가자만 대회 진행 상황을 볼 수 있어요."
                : errorMessage(err));
        }
    }, [url]);

    useEffect(() => { void load(); }, [load, parentStatus]);

    const status = (state as { status?: string } | null)?.status ?? parentStatus;
    useEffect(() => {
        const interval = window.setInterval(() => {
            if (document.visibilityState === "visible") void load();
        }, LIVE_STATUSES.has(status) ? 5_000 : 30_000);
        return () => window.clearInterval(interval);
    }, [load, status]);

    const act = useCallback(async (body: Record<string, unknown>) => {
        setBusy(true);
        setError(null);
        try {
            await clubApi(url, { method: "POST", body });
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            await load();
            onChanged();
            setBusy(false);
        }
    }, [url, load, onChanged]);

    const run = useCallback(async (call: () => Promise<unknown>) => {
        setBusy(true);
        setError(null);
        try {
            await call();
            return { ok: true };
        } catch (err) {
            setError(errorMessage(err));
            return { ok: false, code: errorCode(err) };
        } finally {
            await load();
            onChanged();
            setBusy(false);
        }
    }, [load, onChanged]);

    const labels = type === "EVENT" ? EVENT_STATUS_LABELS : type === "TEAM" ? TEAM_STATUS_LABELS : INDIVIDUAL_STATUS_LABELS;
    const title = type === "EVENT" ? "이벤트전" : type === "TEAM" ? "팀전" : "개인전";

    return (
        <section className={styles.card} aria-labelledby="competition-card">
            <h2 id="competition-card" className={styles.cardTitle}>
                <span>Bowler Hidden {title}{mode === "MINI" ? " · 미니" : ""}</span>
                <span className={`${styles.badge} ${styles.badgePrimary}`}>{labels[status] ?? status}</span>
            </h2>
            {error && <div className={styles.error} role="alert" style={{ marginBottom: "0.6rem" }}>{error}</div>}
            {loadError && !state ? (
                <p className={styles.muted} style={{ margin: 0 }}>{loadError}</p>
            ) : !state ? (
                <p className={styles.muted} style={{ margin: 0 }}>불러오는 중…</p>
            ) : type === "EVENT" ? (
                <EventSection state={state as EventCompetition} busy={busy} loadedAt={loadedAt} act={act} />
            ) : type === "TEAM" ? (
                <TeamSection state={state as TeamCompetition} busy={busy} act={act} />
            ) : (
                <IndividualSection state={state as IndividualCompetition} />
            )}
            {state != null && (() => {
                const table = resultShareTable(type, state, `${shareTitle ?? "볼링 모임"} · ${title} 결과`);
                return table ? (
                    <div style={{ marginTop: "0.75rem" }}>
                        <ShareImagePanel
                            buttonLabel="경기 결과 이미지로 공유"
                            pagePath={`/team/${teamId}/events/${eventId}`}
                            shareTitle={`${shareTitle ?? "볼링 모임"} ${title} 결과`}
                            shareDescription={`${table.rows.length}${table.rowUnit ?? "명"} 결과 · 볼링매니저에서 순위와 점수를 확인하세요.`}
                            table={() => table}
                        />
                    </div>
                ) : null;
            })()}
            {manager && state != null && (
                <CompetitionManage type={type} state={state} attendance={attendance} teamId={teamId} eventId={eventId} busy={busy} run={run} />
            )}
        </section>
    );
}

/** Shareable result table once results are final (or complete for team play); null before that. */
function resultShareTable(type: string, state: unknown, title: string): BandShareTable | null {
    if (type === "EVENT") {
        const event = state as EventCompetition;
        const ranking = event.ranking ?? [];
        if (event.status !== "PUBLISHED" || ranking.length === 0) return null;
        return {
            kind: "MATCH_RESULT", title,
            columns: [{ label: "순위", width: 70, bold: true }, { label: "이름", width: 180, bold: true }, { label: "실점수", width: 90 }, { label: "득표", width: 70 }, { label: "보너스", width: 80 }, { label: "최종", width: 90, bold: true }],
            rows: ranking.map((row) => ({ cells: [String(row.rank), row.name, String(row.actualScore), String(row.voteCount), fmt(row.voteBonus), fmt(row.finalScore)], highlight: row.rank === 1 })),
            twoColumns: false,
        };
    }
    if (type === "TEAM") {
        const team = state as TeamCompetition;
        if (!(team.results.complete || team.status === "PUBLISHED") || team.results.teams.length === 0) return null;
        const members = new Map(team.teams.map((item) => [item.id, item.members.map((member) => member.name).join(", ")]));
        const rows = [...team.results.teams]
            .map((item) => ({ ...item, rank: item.finalRank ?? item.finalRankPreview ?? null }))
            .sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
        return {
            kind: "MATCH_RESULT", title, rowUnit: "팀",
            columns: [{ label: "순위", width: 70, bold: true }, { label: "팀", width: 140, bold: true }, { label: "팀원", width: 340 }, { label: "승점", width: 80, bold: true }, { label: "핀", width: 90 }],
            rows: rows.map((row) => ({ cells: [row.rank == null ? "-" : String(row.rank), row.name, members.get(row.competitionTeamId) ?? "", String(row.totalPoints), String(row.appliedPins)], highlight: row.rank === 1 })),
            twoColumns: false,
        };
    }
    const individual = state as IndividualCompetition;
    if (individual.status !== "PUBLISHED" || individual.overall.length === 0) return null;
    return {
        kind: "MATCH_RESULT", title,
        columns: [{ label: "순위", width: 70, bold: true }, { label: "이름", width: 160, bold: true }, { label: "게임별", width: 260 }, { label: "합계", width: 90, bold: true }, { label: "평균", width: 80 }],
        rows: individual.overall.map((row) => ({ cells: [String(row.rank), row.name, row.scores.join(" / ") || "-", String(row.total), row.average == null ? "-" : String(row.average)], highlight: row.rank === 1 })),
        twoColumns: false,
    };
}

/* ---------- EVENT (vote) ---------- */

function EventSection({ state, busy, loadedAt, act }: {
    state: EventCompetition; busy: boolean; loadedAt: number; act: (body: Record<string, unknown>) => Promise<void>;
}) {
    const [picked, setPicked] = useState<string[]>([]);
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (state.status !== "VOTING_OPEN") return;
        const timer = window.setInterval(() => setNow(Date.now()), 30_000);
        return () => window.clearInterval(timer);
    }, [state.status]);

    if (state.status === "PUBLISHED") return <EventResults state={state} />;

    const others = (state.participants ?? []).filter((item) => item.participantId !== state.myParticipantId);
    const names = new Map((state.participants ?? []).map((item) => [item.participantId, item.name]));
    const mySelections = state.voting?.mySelections ?? [];
    const toggle = (id: string) => setPicked((current) => current.includes(id)
        ? current.filter((item) => item !== id)
        : current.length >= EVENT_VOTE_PICKS ? current : [...current, id]);
    const remaining = remainingLabel(state.voteCloseAt, state.serverNow, now, loadedAt);

    return (
        <div className={styles.stack}>
            {state.status === "ATTENDANCE_OPEN" && (
                <p className={styles.muted} style={{ margin: 0 }}>참석이 마감되면 참가자끼리 투표가 열립니다. 위에서 참석 여부를 먼저 알려주세요.</p>
            )}
            {(state.status === "SCHEDULED" || state.status === "EVENT_READY") && (
                <p className={styles.muted} style={{ margin: 0 }}>
                    투표는 {state.voteOpenAt ? formatTime(state.voteOpenAt) : "운영진이 시작하면"}에 열립니다.
                </p>
            )}
            {state.voting && state.status !== "ATTENDANCE_OPEN" && (
                <div className={styles.counts} style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
                    <div className={styles.countCell}><strong>{state.voting.submittedCount}</strong><span>투표 완료</span></div>
                    <div className={styles.countCell}><strong>{state.voting.pendingCount}</strong><span>미투표</span></div>
                    <div className={styles.countCell}><strong>{state.status === "VOTING_OPEN" ? remaining ?? "-" : "-"}</strong><span>마감까지</span></div>
                </div>
            )}

            {state.canVote ? (
                <div className={styles.stack}>
                    <p style={{ margin: 0, fontWeight: 700 }}>
                        오늘 잘 칠 것 같은 다른 참가자 {EVENT_VOTE_PICKS}명을 골라주세요. ({picked.length}/{EVENT_VOTE_PICKS})
                    </p>
                    <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>제출한 투표는 바꿀 수 없고, 결과 공개 전까지 누가 누구를 뽑았는지 보이지 않아요.</p>
                    <div className={styles.laneGrid} style={{ gridTemplateColumns: "repeat(auto-fill, minmax(7rem, 1fr))" }}>
                        {others.map((item) => (
                            <button key={item.participantId} type="button" className={styles.seat}
                                aria-pressed={picked.includes(item.participantId)}
                                disabled={busy || (!picked.includes(item.participantId) && picked.length >= EVENT_VOTE_PICKS)}
                                onClick={() => toggle(item.participantId)} style={{ padding: "0.6rem 0.4rem" }}>
                                {item.name}{item.participantKind === "GUEST" ? " (게스트)" : ""}
                            </button>
                        ))}
                    </div>
                    <button type="button" className={`${styles.button} ${styles.buttonPrimary} ${styles.buttonBlock}`}
                        disabled={busy || picked.length !== EVENT_VOTE_PICKS}
                        onClick={() => act({ action: "VOTE", selectedParticipantIds: picked }).then(() => setPicked([]))}>
                        {busy ? "제출 중…" : "투표 제출"}
                    </button>
                </div>
            ) : mySelections.length > 0 ? (
                <div className={styles.account}>
                    <strong>내 투표</strong>: {mySelections.map((id) => names.get(id) ?? "참가자").join(", ")}
                </div>
            ) : state.status === "VOTING_OPEN" && !state.isParticipant ? (
                <p className={styles.muted} style={{ margin: 0 }}>참가자로 등록되지 않아 투표할 수 없어요.</p>
            ) : null}

            {(state.status === "VOTING_CLOSED") && (
                <p className={styles.muted} style={{ margin: 0 }}>투표가 마감되었습니다. 운영진이 결과를 공개할 때까지 기다려주세요.</p>
            )}
            {(state.status === "REVEALING" || state.status === "FINAL_READY") && state.reveal && (
                <div className={styles.stack}>
                    <p style={{ margin: 0, fontWeight: 700 }}>
                        결과 공개 중 · {state.reveal.revealedCount}/{state.reveal.totalCount}명
                    </p>
                    {state.reveal.revealed && state.reveal.revealed.length > 0 && (
                        <ul className={styles.memberList}>
                            {state.reveal.revealed.map((row) => (
                                <li key={row.participantId} className={styles.memberRow}>
                                    <span className={styles.memberName}>{row.name}</span>
                                    <span className={styles.muted}>{row.actualScore}점 · {row.voteCount}표</span>
                                </li>
                            ))}
                        </ul>
                    )}
                    {state.status === "FINAL_READY" && <p className={styles.muted} style={{ margin: 0 }}>최종 결과 발표를 기다리는 중입니다.</p>}
                </div>
            )}
        </div>
    );
}

function EventResults({ state }: { state: EventCompetition }) {
    const ranking = state.ranking ?? [];
    const mine = state.myResult;
    return (
        <div className={styles.stack}>
            {mine && (
                <div className={styles.myLane}>
                    <span>내 순위</span>
                    <strong>{mine.rank}위</strong>
                    <span>실점수 {mine.actualScore} + 투표 보너스 {fmt(mine.voteBonus)} = {fmt(mine.finalScore)}점{mine.seasonPoint ? ` · 시즌 ${mine.seasonPoint}P` : ""}</span>
                </div>
            )}
            <div className={styles.tableWrap}>
                <table className={styles.rankTable}>
                    <thead>
                        <tr><th className={styles.stickyRank}>순위</th><th className={styles.stickyName}>이름</th><th>실점수</th><th>득표</th><th>보너스</th><th>최종</th><th>시즌P</th></tr>
                    </thead>
                    <tbody>
                        {ranking.map((row) => (
                            <tr key={row.participantId} data-me={row.participantId === state.myParticipantId ? "true" : undefined}>
                                <td className={`${styles.stickyRank} ${row.rank <= 3 ? styles.podium : ""}`}>{row.rank}</td>
                                <td className={styles.stickyName}>{row.name}</td>
                                <td>{row.actualScore}</td><td>{row.voteCount}</td><td>{fmt(row.voteBonus)}</td>
                                <td><strong>{fmt(row.finalScore)}</strong></td><td>{row.seasonPoint || "-"}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

/* ---------- TEAM (captain draft) ---------- */

function TeamSection({ state, busy, act }: { state: TeamCompetition; busy: boolean; act: (body: Record<string, unknown>) => Promise<void> }) {
    const drafting = state.status === "DRAFT_IN_PROGRESS" || state.status === "LUCKY_DRAW";
    const teamRank = useMemo(() => new Map(state.results.teams.map((team) => [team.competitionTeamId, team])), [state.results.teams]);
    const showResults = state.results.complete || state.status === "PUBLISHED";
    const myTeam = state.teams.find((team) => team.id === state.myTeam);

    return (
        <div className={styles.stack}>
            {state.status === "ATTENDANCE_OPEN" && (
                <p className={styles.muted} style={{ margin: 0 }}>참석이 마감되면 팀장들이 순서대로 팀원을 뽑습니다.</p>
            )}
            {(state.status === "ATTENDANCE_LOCKED" || state.status === "DRAFT_READY") && (
                <p className={styles.muted} style={{ margin: 0 }}>곧 팀장 드래프트가 시작됩니다.</p>
            )}
            {myTeam && !drafting && (
                <div className={styles.account}>
                    내 팀: <strong>{myTeam.name}</strong> (팀장 {myTeam.captainName})
                </div>
            )}

            {drafting && state.currentTurn && (
                <div className={styles.myLane}>
                    <span>{state.currentTurn.pickNumber}번째 지명 · {state.currentTurn.roundNumber}라운드</span>
                    <strong style={{ fontSize: "1.6rem" }}>{state.isCurrentCaptain ? "내 차례예요" : `${state.currentTurn.captainName} 팀장 차례`}</strong>
                </div>
            )}

            {drafting && state.isCurrentCaptain && state.status === "DRAFT_IN_PROGRESS" && (
                <div className={styles.stack}>
                    <p style={{ margin: 0, fontWeight: 700 }}>우리 팀에 데려올 선수를 고르세요.</p>
                    <div className={styles.laneGrid} style={{ gridTemplateColumns: "repeat(auto-fill, minmax(7rem, 1fr))" }}>
                        {state.remainingParticipants.map((item) => (
                            <button key={item.participantId} type="button" className={styles.seat} disabled={busy}
                                style={{ padding: "0.6rem 0.4rem" }}
                                onClick={() => {
                                    if (window.confirm(`${item.name} 님을 지명할까요?`)) void act({ action: "PICK", participantId: item.participantId });
                                }}>
                                {item.name}{item.participantKind === "GUEST" ? " (게스트)" : ""}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            {drafting && state.isCurrentCaptain && state.status === "LUCKY_DRAW" && (
                <button type="button" className={`${styles.button} ${styles.buttonPrimary} ${styles.buttonBlock}`} disabled={busy}
                    onClick={() => act({ action: "LUCKY_DRAW" })}>
                    {busy ? "뽑는 중…" : "행운권 뽑기"}
                </button>
            )}
            {drafting && !state.isCurrentCaptain && state.remainingParticipants.length > 0 && (
                <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>
                    남은 참가자: {state.remainingParticipants.map((item) => item.name).join(", ")}
                </p>
            )}

            {state.teams.length > 0 && (
                <div className={styles.resultGrid}>
                    {state.teams.map((team) => {
                        const result = teamRank.get(team.id);
                        const rank = result?.finalRank ?? result?.finalRankPreview ?? null;
                        return (
                            <div key={team.id} className={styles.resultLane} data-mine={team.id === state.myTeam ? "true" : undefined}
                                style={team.id === state.myTeam ? { borderColor: "var(--primary)" } : undefined}>
                                <h4>
                                    <span>{team.name}{team.id === state.myTeam ? " · 내 팀" : ""}</span>
                                    {showResults && rank != null && <span className={styles.podiumText}>{rank}위</span>}
                                </h4>
                                <ol>
                                    {team.members.map((member, index) => (
                                        <li key={member.participantId}>
                                            <span>{index + 1}</span>
                                            {member.name}{member.memberId === team.captainMemberId ? " (팀장)" : ""}
                                            {member.laneSlot ? <em className={styles.muted} style={{ marginLeft: "auto", fontStyle: "normal" }}>{member.laneSlot.replace("-", "번 레인 ")}번</em> : null}
                                        </li>
                                    ))}
                                </ol>
                                {showResults && result && (
                                    <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0, padding: "0 0.6rem 0.45rem" }}>
                                        승점 {result.totalPoints} · 핀 {result.appliedPins}
                                        {(result.seasonPoint ?? result.seasonPointPreview) ? ` · 시즌 ${result.seasonPoint ?? result.seasonPointPreview}P` : ""}
                                    </p>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}

            {drafting && state.history.length > 0 && (
                <details>
                    <summary className={styles.muted} style={{ cursor: "pointer" }}>지명 기록 {state.history.length}건</summary>
                    <ol className={styles.small} style={{ margin: "0.4rem 0 0", paddingLeft: "1.2rem" }}>
                        {state.history.map((item) => (
                            <li key={item.id}>{item.teamName}: {item.pickType === "LUCKY_DRAW_MISS" ? "행운권 꽝" : item.selectedDisplayName ?? "-"}</li>
                        ))}
                    </ol>
                </details>
            )}

            {showResults && state.results.individual.length > 0 && <IndividualScores rows={state.results.individual.map((row) => ({
                key: row.participantId, rank: row.rank, name: row.name, scores: row.scores, total: row.total, average: row.average,
                mine: false,
            }))} title="개인 점수" />}
        </div>
    );
}

/* ---------- INDIVIDUAL (groups + ranking) ---------- */

function IndividualSection({ state }: { state: IndividualCompetition }) {
    const myGroup = state.myPreview?.finalGroup ?? null;
    const groups = useMemo(() => {
        const map = new Map<string, string[]>();
        for (const item of state.groupAssignments ?? []) {
            if (!item.effectiveGroup) continue;
            map.set(item.effectiveGroup, [...(map.get(item.effectiveGroup) ?? []), item.name]);
        }
        return [...map].sort(([left], [right]) => left.localeCompare(right));
    }, [state.groupAssignments]);
    const myMemberId = state.myPreview?.memberId ?? null;

    return (
        <div className={styles.stack}>
            {state.status === "ATTENDANCE_OPEN" && (
                <p className={styles.muted} style={{ margin: 0 }}>운영진이 조 편성을 마치면 내 조가 여기에 표시됩니다.</p>
            )}
            {state.groupAssignments && myGroup && state.status !== "PUBLISHED" && (
                <div className={styles.myLane}><span>내 조</span><strong>{myGroup}조</strong></div>
            )}
            {groups.length > 0 && state.status !== "PUBLISHED" && (
                <div className={styles.resultGrid}>
                    {groups.map(([group, names]) => (
                        <div key={group} className={styles.resultLane}>
                            <h4><span>{group}조</span><span className={styles.muted}>{names.length}명</span></h4>
                            <ol>{names.map((name, index) => <li key={`${group}-${index}`}><span>{index + 1}</span>{name}</li>)}</ol>
                        </div>
                    ))}
                </div>
            )}
            {state.overall.length > 0 && (
                <IndividualScores title={state.status === "PUBLISHED" ? "최종 순위" : "현재 순위"} showPoints rows={state.overall.map((row) => ({
                    key: row.participantId, rank: row.rank, name: row.name, scores: row.scores, total: row.total,
                    average: row.average, points: row.points, mine: myMemberId != null && row.memberId === myMemberId,
                }))} />
            )}
        </div>
    );
}

function IndividualScores({ rows, title, showPoints = false }: {
    title: string; showPoints?: boolean;
    rows: { key: string; rank: number; name: string; scores: number[]; total: number; average: number | null; points?: number; mine: boolean }[];
}) {
    const games = Math.max(0, ...rows.map((row) => row.scores.length));
    return (
        <div className={styles.stack}>
            <p style={{ margin: 0, fontWeight: 800 }}>{title}</p>
            <div className={styles.tableWrap}>
                <table className={styles.rankTable}>
                    <thead>
                        <tr>
                            <th className={styles.stickyRank}>순위</th><th className={styles.stickyName}>이름</th>
                            {Array.from({ length: games }, (_, index) => <th key={index}>{index + 1}G</th>)}
                            <th>합계</th><th>평균</th>{showPoints && <th>시즌P</th>}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row) => (
                            <tr key={row.key} data-me={row.mine ? "true" : undefined}>
                                <td className={`${styles.stickyRank} ${row.rank <= 3 ? styles.podium : ""}`}>{row.rank}</td>
                                <td className={styles.stickyName}>{row.name}</td>
                                {Array.from({ length: games }, (_, index) => <td key={index}>{row.scores[index] ?? "-"}</td>)}
                                <td><strong>{row.total}</strong></td><td>{row.average ?? "-"}</td>
                                {showPoints && <td>{row.points || "-"}</td>}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}

function formatTime(value: string) {
    return new Intl.DateTimeFormat("ko-KR", {
        timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit",
    }).format(new Date(value));
}

function fmt(value: number) {
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
}
