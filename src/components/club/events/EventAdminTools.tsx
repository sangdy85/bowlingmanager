'use client';

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import styles from "../club.module.css";
import { clubApi, errorMessage } from "@/lib/club-web/api";
import { ConfirmDialog, type ConfirmRequest, Modal } from "../Modal";

type AdminParticipant = { participantId: string; memberId: string | null; guestId: string | null; name: string; assignmentType?: string | null };
type AdminState = {
    title: string;
    competitionType: string | null;
    competitionStatus: string | null;
    laneDrawStatus: string;
    gameCount: number | null;
    teamGamePointTables: { gameNumber: number; points: { rank: number; points: number }[] }[];
    scoreCount: number;
    activePublicationCount: number;
    financeLinkCount: number;
    teams: { id: string; name: string; captainMemberId: string; members: AdminParticipant[] }[];
    unassignedParticipants: AdminParticipant[];
    eventParticipants: { participantId: string; name: string; hasBallot: boolean }[];
    audits: { id: string; action: string; beforeStatus: string | null; afterStatus: string | null; createdAt: string }[];
};

type ConfirmOptions = {
    action: string; title: string; description: string; requireTitle?: boolean; clearScores?: boolean;
    includePublication?: boolean; extra?: Record<string, unknown>; danger?: boolean;
};

const ACTION_LABELS: Record<string, string> = {
    REOPEN_ATTENDANCE: "참석 마감 해제", CLEAR_INDIVIDUAL_GROUPS: "조 편성 초기화", RESET_TEAM_DRAFT: "드래프트 초기화",
    RESET_LANES: "레인 배정 초기화", ADMIN_TEAM_OVERRIDE: "팀 수동 편성", RESET_EVENT_PARTICIPANTS: "참가자 확정 초기화",
    RESET_EVENT_VOTING: "투표 다시 받기", RESET_EVENT_BALLOT: "개인 투표 초기화", UNDO_EVENT_REVEAL: "개표 되돌리기",
    RESET_EVENT_REVEAL: "개표 초기화", RANDOMIZE_LANES: "레인 무작위 배정", ADJUST_LANES: "레인 조정",
    REOPEN_PUBLICATION: "발표 다시 열기", CHANGE_GAME_COUNT: "게임 수 변경", CLEAR_SCORES: "점수 초기화",
};

function defaultTeamPoints(gameCount: number, index: number) {
    return gameCount >= 4 && index === gameCount - 1 ? [6, 4, 2, 1] : [5, 3, 2, 1];
}

/**
 * Owner/manager tools to undo or force competition steps (the app's "관리자 운영 도구").
 * Every operation is recorded in the event's admin audit log on the server.
 */
export default function EventAdminTools({ teamId, eventId, onChanged, refreshKey }: {
    teamId: string; eventId: string; onChanged: () => void; refreshKey?: string;
}) {
    const router = useRouter();
    const url = `/teams/${teamId}/events/${eventId}/admin-operations`;
    const [state, setState] = useState<AdminState | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [open, setOpen] = useState(false);
    const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
    const [dialog, setDialog] = useState<null | "gameCount" | "voting" | "teams">(null);

    const load = useCallback(async () => {
        try {
            setState(await clubApi<AdminState>(url));
            setError(null);
        } catch (err) {
            setError(errorMessage(err));
        }
    }, [url]);

    // Reload when opened and whenever the event's competition state changes elsewhere on the page.
    useEffect(() => { if (open) void load(); }, [open, load, refreshKey]);

    const runOp = useCallback(async (body: Record<string, unknown>, deleting = false) => {
        setBusy(true);
        setError(null);
        setDone(null);
        try {
            await clubApi(url, { method: "POST", body });
            if (deleting) {
                router.push(`/team/${teamId}/events`);
                router.refresh();
                return;
            }
            setDone(`${ACTION_LABELS[body.action as string] ?? "관리자 작업"}을 완료했습니다.`);
            onChanged();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
            if (!deleting) await load();
        }
    }, [url, router, teamId, onChanged, load]);

    const confirmed = (s: AdminState, options: ConfirmOptions) => {
        const clearing = Boolean(options.clearScores && s.scoreCount > 0);
        setConfirm({
            title: options.title, description: options.description, danger: options.danger,
            warnings: [
                clearing ? `현재 입력된 경기 점수 ${s.scoreCount}건이 삭제됩니다.` : "",
                options.includePublication && s.activePublicationCount > 0 ? "발표된 시즌 포인트가 취소됩니다." : "",
            ],
            typeToConfirm: options.requireTitle || clearing ? s.title : undefined,
            onConfirm: () => runOp({ action: options.action, ...(clearing ? { clearScores: true } : {}), ...(options.extra ?? {}) }),
        });
    };

    return (
        <section className={styles.card} aria-labelledby="admin-tools">
            <button type="button" id="admin-tools" className={styles.spread} onClick={() => setOpen((value) => !value)}
                style={{ width: "100%", background: "none", border: 0, padding: 0, cursor: "pointer", font: "inherit" }} aria-expanded={open}>
                <strong>관리자 운영 도구</strong>
                <span className={styles.muted}>{open ? "접기 ▲" : "펼치기 ▼"}</span>
            </button>
            {open && (
                <div className={styles.stack} style={{ marginTop: "0.75rem" }}>
                    <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>운영진 전용이에요. 모든 강제 작업은 작업 기록에 남습니다.</p>
                    {error && <div className={styles.error} role="alert">{error}</div>}
                    {done && <div className={styles.notice}>{done}</div>}
                    {!state ? <p className={styles.muted}>불러오는 중…</p> : <AdminButtons state={state} busy={busy} confirmed={confirmed}
                        openDialog={setDialog} runOp={runOp} setConfirm={setConfirm} />}
                </div>
            )}
            {confirm && <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />}
            {state && dialog === "gameCount" && <GameCountDialog state={state} onClose={() => setDialog(null)}
                onNext={(gameCount, tables) => {
                    setDialog(null);
                    const clearing = state.scoreCount > 0;
                    setConfirm({
                        title: `경기 수를 ${gameCount}게임으로 변경`,
                        description: state.competitionType === "TEAM" ? `팀전 게임별 포인트 표도 1~${gameCount}게임에 맞춰 바뀝니다.` : "결과 계산은 바뀐 경기 수를 기준으로 합니다.",
                        warnings: [clearing ? `현재 입력된 경기 점수 ${state.scoreCount}건이 삭제됩니다.` : ""],
                        typeToConfirm: clearing ? state.title : undefined,
                        onConfirm: () => runOp({
                            action: "CHANGE_GAME_COUNT", gameCount, ...(clearing ? { clearScores: true } : {}),
                            ...(tables ? { teamGamePointTables: tables.map((points, index) => ({ gameNumber: index + 1, points: points.map((value, rank) => ({ rank: rank + 1, points: value })) })) } : {}),
                        }),
                    });
                }} />}
            {state && dialog === "voting" && <VotingResetDialog onClose={() => setDialog(null)}
                onNext={(preserveBallots, durationMinutes) => {
                    setDialog(null);
                    setConfirm({
                        title: "투표 단계 다시 열기", description: preserveBallots ? "지금까지의 투표는 그대로 두고 투표를 다시 엽니다." : "지금까지의 투표를 모두 지우고 다시 받습니다.",
                        typeToConfirm: state.title,
                        onConfirm: () => runOp({ action: "RESET_EVENT_VOTING", preserveBallots, durationMinutes }),
                    });
                }} />}
            {state && dialog === "teams" && <TeamOverrideDialog state={state} onClose={() => setDialog(null)}
                onNext={(assignments) => {
                    setDialog(null);
                    const clearing = state.scoreCount > 0;
                    setConfirm({
                        title: "수동 팀 편성 저장", description: "지금 레인 배정은 초기화되고 팀별 레인 배정을 다시 해야 합니다.",
                        warnings: [clearing ? `현재 입력된 경기 점수 ${state.scoreCount}건이 삭제됩니다.` : ""],
                        typeToConfirm: clearing ? state.title : undefined,
                        onConfirm: () => runOp({ action: "ADMIN_TEAM_OVERRIDE", ...(clearing ? { clearScores: true } : {}), assignments }),
                    });
                }} />}
        </section>
    );
}

function AdminButtons({ state, busy, confirmed, openDialog, runOp, setConfirm }: {
    state: AdminState; busy: boolean;
    confirmed: (s: AdminState, options: ConfirmOptions) => void;
    openDialog: (dialog: "gameCount" | "voting" | "teams") => void;
    runOp: (body: Record<string, unknown>, deleting?: boolean) => Promise<void>;
    setConfirm: (request: ConfirmRequest) => void;
}) {
    const type = state.competitionType;
    const status = state.competitionStatus;
    const published = status === "PUBLISHED" || state.activePublicationCount > 0;
    const canResetEvent = type === "EVENT" && ["EVENT_READY", "REVEALING", "FINAL_READY"].includes(status ?? "");
    const canResetTeam = type === "TEAM" && ["DRAFT_READY", "DRAFT_IN_PROGRESS", "LUCKY_DRAW", "TEAMS_FINALIZED", "LANES_ASSIGNED"].includes(status ?? "");
    const canReopen = type === "INDIVIDUAL" ? status === "GROUPS_READY"
        : type === "TEAM" ? ["ATTENDANCE_LOCKED", "DRAFT_READY", "DRAFT_IN_PROGRESS", "LUCKY_DRAW", "TEAMS_FINALIZED", "LANES_ASSIGNED"].includes(status ?? "")
            : type === "EVENT" ? canResetEvent : false;
    const btn = (label: string, onClick: () => void, danger = false) => (
        <button type="button" className={`${styles.button} ${danger ? styles.buttonDanger : ""}`} disabled={busy} onClick={onClick}>{label}</button>
    );
    const s = state;
    return (
        <>
            <div className={styles.row} style={{ flexWrap: "wrap" }}>
                <span className={styles.badge}>{status ?? "일반 일정"}</span>
                <span className={styles.badge}>{state.gameCount == null ? "게임 수 미설정" : `${state.gameCount}게임`}</span>
                <span className={styles.badge}>점수 {state.scoreCount}건</span>
                {state.activePublicationCount > 0 && <span className={`${styles.badge} ${styles.badgeWarning}`}>발표됨</span>}
            </div>
            {state.gameCount == null && type && <p style={{ margin: 0, fontWeight: 700 }}>이 대회의 게임 수를 먼저 정해주세요. 정하기 전에는 점수를 입력할 수 없어요.</p>}
            <div className={styles.stack}>
                {published ? btn("발표 결과 다시 열기", () => confirmed(s, {
                    action: "REOPEN_PUBLICATION", title: "발표 결과 다시 열기", description: "시즌 포인트 발표를 취소하고 발표 직전 단계로 돌아갑니다.",
                    requireTitle: true, includePublication: true, danger: true,
                }), true) : (
                    <>
                        {canReopen && btn("참석 마감 해제", () => confirmed(s, {
                            action: "REOPEN_ATTENDANCE", title: "참석 마감 해제",
                            description: type === "TEAM" && status !== "ATTENDANCE_LOCKED" ? "지금의 팀 편성과 레인 배정이 초기화됩니다. 참석 정보는 그대로예요."
                                : type === "EVENT" ? "이벤트전 참가자 확정과 투표가 초기화됩니다. 참석 정보는 그대로예요." : "참석 정보를 그대로 두고 참석 조사를 다시 엽니다.",
                            requireTitle: (type === "TEAM" && status !== "ATTENDANCE_LOCKED") || type === "EVENT", clearScores: true,
                        }))}
                        {type === "INDIVIDUAL" && status === "GROUPS_READY" && btn("조 편성 초기화", () => confirmed(s, {
                            action: "CLEAR_INDIVIDUAL_GROUPS", title: "조 편성 초기화", description: "운영진이 정한 수동 조만 지웁니다.",
                        }))}
                        {canResetTeam && btn("팀 드래프트 전체 초기화", () => confirmed(s, {
                            action: "RESET_TEAM_DRAFT", title: "팀 드래프트 초기화", description: "처음부터 다시 시작해요. 이전 드래프트 기록은 남아 있습니다.",
                            requireTitle: true, clearScores: true, danger: true,
                        }), true)}
                        {type === "TEAM" && ["TEAMS_FINALIZED", "LANES_ASSIGNED"].includes(status ?? "") && btn("팀 수동 편성", () => openDialog("teams"))}
                        {state.laneDrawStatus !== "NOT_STARTED" && btn("레인 배정 초기화", () => confirmed(s, {
                            action: "RESET_LANES", title: "레인 배정 초기화", description: "배정만 지우고 설정한 레인 좌석은 그대로 둡니다.", clearScores: true,
                        }))}
                        {canResetEvent && (
                            <>
                                {btn("이벤트전 참가자 확정 초기화", () => confirmed(s, {
                                    action: "RESET_EVENT_PARTICIPANTS", title: "참가자 확정 초기화", description: "투표와 참가자 확정을 지우고 참석 단계로 돌아갑니다.",
                                    requireTitle: true, clearScores: true, danger: true,
                                }), true)}
                                {btn("투표 초기화 및 다시 받기", () => openDialog("voting"))}
                            </>
                        )}
                        {type === "EVENT" && status === "EVENT_READY" && state.eventParticipants.filter((item) => item.hasBallot).map((item) => (
                            <button key={item.participantId} type="button" className={styles.button} disabled={busy}
                                onClick={() => confirmed(s, {
                                    action: "RESET_EVENT_BALLOT", title: `${item.name} 투표 초기화`, description: "이 참가자의 투표만 지우고 다시 투표할 수 있게 합니다.",
                                    extra: { voterParticipantId: item.participantId },
                                })}>{item.name} 투표 초기화</button>
                        ))}
                        {type && btn("경기 게임 수 변경", () => openDialog("gameCount"))}
                        {state.scoreCount > 0 && btn(`경기 점수 초기화 (${state.scoreCount}건)`, () => confirmed(s, {
                            action: "CLEAR_SCORES", title: "경기 점수 초기화", description: "저장된 경기 점수를 지웁니다. 되돌릴 수 없어요.",
                            requireTitle: true, clearScores: true, danger: true,
                        }), true)}
                    </>
                )}
                <hr style={{ border: 0, borderTop: "1px solid var(--border)", width: "100%" }} />
                {btn(type ? "대회 삭제" : "일정 삭제", () => setConfirm({
                    title: type ? "대회 영구 삭제" : "일정 영구 삭제", danger: true, confirmLabel: "삭제",
                    description: "참석, 참가자, 팀, 드래프트, 투표와 레인 정보가 함께 삭제됩니다.",
                    warnings: [
                        state.scoreCount > 0 ? `경기 점수 ${state.scoreCount}건도 삭제됩니다.` : "",
                        state.activePublicationCount > 0 ? "발표된 시즌 포인트가 취소됩니다." : "",
                        state.financeLinkCount > 0 ? "게임비·회비 기록은 남고 일정 연결만 해제됩니다." : "",
                    ],
                    typeToConfirm: state.title,
                    onConfirm: () => runOp({ action: "DELETE_EVENT", confirmTitle: state.title, ...(state.scoreCount > 0 ? { clearScores: true } : {}) }, true),
                }), true)}
            </div>
            {state.audits.length > 0 && (
                <details>
                    <summary className={styles.muted} style={{ cursor: "pointer" }}>최근 관리자 작업 기록</summary>
                    <ul className={styles.memberList}>
                        {state.audits.slice(0, 8).map((audit) => (
                            <li key={audit.id} className={styles.memberRow}>
                                <span>{ACTION_LABELS[audit.action] ?? audit.action}</span>
                                <span className={`${styles.muted} ${styles.small}`}>
                                    {audit.beforeStatus ?? "-"} → {audit.afterStatus ?? "삭제"} · {new Date(audit.createdAt).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" })}
                                </span>
                            </li>
                        ))}
                    </ul>
                </details>
            )}
        </>
    );
}

function GameCountDialog({ state, onClose, onNext }: {
    state: AdminState; onClose: () => void; onNext: (gameCount: number, tables: number[][] | null) => void;
}) {
    const [count, setCount] = useState(state.gameCount ?? 3);
    const team = state.competitionType === "TEAM";
    const [tables, setTables] = useState<number[][]>(() => state.teamGamePointTables.map((table) => table.points.map((item) => item.points)));
    const effective = Array.from({ length: count }, (_, index) => tables[index] ?? defaultTeamPoints(count, index));
    return (
        <Modal title="경기 게임 수" onClose={onClose} footer={(
            <>
                <button type="button" className={styles.button} onClick={onClose}>취소</button>
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={count === state.gameCount}
                    onClick={() => onNext(count, team ? effective : null)}>다음</button>
            </>
        )}>
            <select className={styles.input} value={count} aria-label="게임 수" onChange={(e) => setCount(Number(e.target.value))}>
                {Array.from({ length: 12 }, (_, index) => <option key={index} value={index + 1}>{index + 1}게임</option>)}
            </select>
            {team && (
                <>
                    <p className={styles.fieldLabel} style={{ margin: 0 }}>팀전 게임별 포인트 (1위부터)</p>
                    {effective.map((points, gameIndex) => (
                        <div key={gameIndex} className={styles.row} style={{ flexWrap: "wrap" }}>
                            <span style={{ width: "3.2rem", fontWeight: 700 }}>{gameIndex + 1}G</span>
                            {points.map((value, rankIndex) => (
                                <input key={rankIndex} className={styles.input} style={{ width: "3.6rem" }} inputMode="numeric" value={value}
                                    aria-label={`${gameIndex + 1}게임 ${rankIndex + 1}위 포인트`}
                                    onChange={(e) => {
                                        const parsed = Number(e.target.value.replace(/\D/g, "") || 0);
                                        if (parsed > 1000) return;
                                        setTables(() => effective.map((row, i) => i === gameIndex ? row.map((v, r) => r === rankIndex ? parsed : v) : row));
                                    }} />
                            ))}
                        </div>
                    ))}
                </>
            )}
        </Modal>
    );
}

function VotingResetDialog({ onClose, onNext }: { onClose: () => void; onNext: (preserve: boolean, duration: number) => void }) {
    const [preserve, setPreserve] = useState(false);
    const [duration, setDuration] = useState(20);
    return (
        <Modal title="투표 다시 받기" onClose={onClose} footer={(
            <>
                <button type="button" className={styles.button} onClick={onClose}>취소</button>
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} onClick={() => onNext(preserve, duration)}>다시 열기</button>
            </>
        )}>
            <div className={styles.segmented}>
                <button type="button" aria-pressed={!preserve} onClick={() => setPreserve(false)}>전체 초기화</button>
                <button type="button" aria-pressed={preserve} onClick={() => setPreserve(true)}>지금 투표 유지</button>
            </div>
            <div className={styles.field}>
                <label htmlFor="vote-duration">새 투표 시간</label>
                <select id="vote-duration" className={styles.input} value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                    {[10, 20, 30, 60].map((minutes) => <option key={minutes} value={minutes}>{minutes}분</option>)}
                </select>
            </div>
        </Modal>
    );
}

function TeamOverrideDialog({ state, onClose, onNext }: {
    state: AdminState; onClose: () => void; onNext: (assignments: { participantId: string; competitionTeamId: string }[]) => void;
}) {
    const participants = [...state.teams.flatMap((team) => team.members), ...state.unassignedParticipants];
    const captains = new Set(state.teams.map((team) => team.captainMemberId));
    const [assigned, setAssigned] = useState<Record<string, string>>(() => Object.fromEntries(
        state.teams.flatMap((team) => team.members.map((member) => [member.participantId, team.id])),
    ));
    const sizes = state.teams.map((team) => Object.values(assigned).filter((id) => id === team.id).length);
    const complete = participants.every((item) => assigned[item.participantId]);
    return (
        <Modal title="팀 수동 편성" onClose={onClose} footer={(
            <>
                <button type="button" className={styles.button} onClick={onClose}>취소</button>
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={!complete}
                    onClick={() => onNext(Object.entries(assigned).map(([participantId, competitionTeamId]) => ({ participantId, competitionTeamId })))}>다음</button>
            </>
        )}>
            <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>
                {state.teams.map((team, index) => `${team.name} ${sizes[index]}명`).join(" · ")}{new Set(sizes).size > 1 ? " (팀 인원이 달라요)" : ""}
            </p>
            <ul className={styles.memberList}>
                {participants.map((item) => (
                    <li key={item.participantId} className={styles.memberRow}>
                        <span className={styles.memberName}>{item.name}{item.assignmentType === "ADMIN_OVERRIDE" ? " · 조정됨" : ""}</span>
                        <select className={styles.input} style={{ width: "8rem" }} aria-label={`${item.name} 팀`}
                            disabled={item.memberId != null && captains.has(item.memberId)} value={assigned[item.participantId] ?? ""}
                            onChange={(e) => setAssigned((current) => ({ ...current, [item.participantId]: e.target.value }))}>
                            <option value="" disabled>선택</option>
                            {state.teams.map((team) => <option key={team.id} value={team.id}>{team.name}</option>)}
                        </select>
                    </li>
                ))}
            </ul>
        </Modal>
    );
}
