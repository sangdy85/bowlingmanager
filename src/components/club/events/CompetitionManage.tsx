'use client';

import Link from "next/link";
import { useMemo, useState } from "react";
import styles from "../club.module.css";
import { ClubApiError, clubApi } from "@/lib/club-web/api";
import {
    type EventCompetition, type GroupingPreview, type IndividualCompetition, type TeamCompetition,
    EVENT_VOTE_PICKS, GROUPS,
} from "@/lib/club-web/competition-types";
import { ConfirmDialog, type ConfirmRequest, Modal } from "../Modal";
import LaneSlotDialog from "./LaneSlotDialog";

export type ManageRun = (call: () => Promise<unknown>) => Promise<{ ok: boolean; code?: string }>;

type Common = { teamId: string; eventId: string; busy: boolean; run: ManageRun };
type Act = (body: Record<string, unknown>) => ReturnType<ManageRun>;
type AttendanceRow = { memberId: string; name: string; status: string };

/**
 * Organizer steps for a Bowler Hidden competition, shown to owners and managers under
 * the competition card. Everything goes through the same /api/mobile/v1 routes the app uses.
 */
export default function CompetitionManage({ type, state, attendance, ...common }: Common & {
    type: string; state: unknown; attendance: AttendanceRow[] | null;
}) {
    const base = `/teams/${common.teamId}/events/${common.eventId}`;
    const path = type === "EVENT" ? `${base}/competition/event` : type === "TEAM" ? `${base}/competition/team` : `${base}/competition`;
    const act: Act = (body) => common.run(() => clubApi(path, { method: "POST", body }));
    const scoreLink = `/team/${common.teamId}/events/${common.eventId}/scores`;
    return (
        <div className={styles.stack} style={{ marginTop: "0.9rem", paddingTop: "0.9rem", borderTop: "1px dashed var(--border)" }}>
            <div className={styles.spread}>
                <strong>운영진 도구</strong>
                <Link href={scoreLink} className={styles.button}>경기 점수 입력</Link>
            </div>
            {type === "EVENT" ? <EventManage state={state as EventCompetition} act={act} {...common} />
                : type === "TEAM" ? <TeamManage state={state as TeamCompetition} act={act} attendance={attendance} {...common} />
                    : <IndividualManage state={state as IndividualCompetition} act={act} {...common} />}
        </div>
    );
}

/* ---------- INDIVIDUAL: groups and publish ---------- */

function groupingText(item: GroupingPreview) {
    if (item.autoGroupingScore == null) {
        return item.manualGroup ? `자동 산정 불가 · 수동 ${item.manualGroup}조` : "자동 산정 불가 · 조를 골라주세요";
    }
    const score = item.autoGroupingScore.toFixed(1);
    if (item.manualGroup && item.manualGroup !== item.autoGroup) return `${score}점 · 자동 ${item.autoGroup}조 → 수동 ${item.manualGroup}조`;
    return `${score}점 · ${item.autoGroup}조 (자동)`;
}

function IndividualManage({ state, act, busy }: Common & { state: IndividualCompetition; act: Act }) {
    const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
    const preview = state.participantPreview ?? [];
    const editable = state.status === "ATTENDANCE_OPEN";
    if (state.status === "PUBLISHED") {
        return <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>발표를 취소하려면 아래 관리자 운영 도구의 “발표 결과 다시 열기”를 사용하세요.</p>;
    }
    return (
        <div className={styles.stack}>
            {preview.length > 0 && (
                <>
                    <p className={styles.fieldLabel} style={{ margin: 0 }}>조 편성 ({state.missingGroupCount ?? 0}명 미배정)</p>
                    <ul className={styles.memberList}>
                        {preview.map((item) => (
                            <li key={`${item.participantKind}:${item.participantId}`} className={styles.memberRow}>
                                <span>
                                    <span className={styles.memberName}>{item.name}{item.participantKind === "GUEST" ? " (게스트)" : ""}</span>
                                    <br /><span className={`${styles.muted} ${styles.small}`}>
                                        {groupingText(item)}
                                        {item.recent12Average != null ? ` · 최근12 ${item.recent12Average}` : ""}
                                    </span>
                                </span>
                                <select className={styles.input} style={{ width: "5.2rem" }} aria-label={`${item.name} 조`}
                                    value={item.manualGroup ?? ""} disabled={!editable || busy}
                                    onChange={(e) => e.target.value && void act({
                                        action: "SET_MANUAL_GROUP", participantKind: item.participantKind,
                                        participantId: item.participantId, manualGroup: e.target.value,
                                    })}>
                                    <option value="">{item.effectiveGroup ? `${item.effectiveGroup}조` : "선택"}</option>
                                    {GROUPS.map((group) => <option key={group} value={group}>{group}조</option>)}
                                </select>
                            </li>
                        ))}
                    </ul>
                </>
            )}
            <div className={styles.grid2}>
                {editable && (
                    <button type="button" className={`${styles.button} ${styles.buttonNavy}`} disabled={busy || !state.groupAssignmentComplete}
                        onClick={() => void act({ action: "COMPLETE_GROUP_ASSIGNMENT" })}>
                        {state.groupAssignmentComplete ? "조 편성 완료" : "모든 참가자의 조를 정해주세요"}
                    </button>
                )}
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={busy}
                    onClick={() => setConfirm({
                        title: "경기 결과 발표", description: "점수를 기준으로 순위를 확정하고 시즌 포인트에 반영합니다. 발표 후 점수는 바꿀 수 없어요.",
                        confirmLabel: "발표", onConfirm: () => act({ action: "PUBLISH" }),
                    })}>
                    경기 결과 발표
                </button>
            </div>
            {confirm && <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />}
        </div>
    );
}

const num = (value: number) => Number.isInteger(value) ? String(value) : value.toFixed(1);

/* ---------- EVENT: participants, proxy votes, reveal, publish ---------- */

function EventManage({ state, act, busy }: Common & { state: EventCompetition; act: Act }) {
    const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
    const [proxyOpen, setProxyOpen] = useState(false);
    const [revealOpen, setRevealOpen] = useState(false);
    const [restartOffer, setRestartOffer] = useState(false);

    const prepare = async (restartVoting: boolean) => {
        const result = await act({ action: "PREPARE", ...(restartVoting ? { restartVoting: true } : {}) });
        setRestartOffer(!result.ok && result.code === "COMPETITION_ALREADY_STARTED");
    };

    return (
        <div className={styles.stack}>
            {state.status === "ATTENDANCE_OPEN" && (
                <>
                    <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={busy}
                        onClick={() => setConfirm({
                            title: "참석 마감 및 참가자 확정", description: "지금 참석으로 응답한 회원과 게스트를 참가자로 확정하고 투표를 엽니다.",
                            onConfirm: () => prepare(false),
                        })}>
                        참석 마감 및 참가자 확정
                    </button>
                    {restartOffer && (
                        <button type="button" className={`${styles.button} ${styles.buttonNavy}`} disabled={busy} onClick={() => void prepare(true)}>
                            경기 시작 시간이 지났어요. 지금부터 투표 받기
                        </button>
                    )}
                </>
            )}
            {state.status === "VOTING_OPEN" && (
                <button type="button" className={styles.button} disabled={busy} onClick={() => setProxyOpen(true)}>대리 투표 입력</button>
            )}
            {state.status === "VOTING_CLOSED" && (
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={busy || state.scoreComplete !== true}
                    onClick={() => setRevealOpen(true)}>
                    {state.scoreComplete ? "투표 결과 확인 (개표 시작)" : "모든 참가자의 점수를 먼저 입력해주세요"}
                </button>
            )}
            {state.status === "REVEALING" && (
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={busy}
                    onClick={() => void act({ action: "REVEAL_NEXT" })}>
                    다음 참가자 개표{state.reveal?.nextName ? ` (${state.reveal.nextName})` : ""}
                </button>
            )}
            {state.status === "FINAL_READY" && (
                <>
                    {state.finalPreview && state.finalPreview.length > 0 && (
                        <div className={styles.tableWrap}>
                            <table className={styles.rankTable}>
                                <thead><tr><th className={styles.stickyRank}>순위</th><th className={styles.stickyName}>이름</th><th>실점수</th><th>득표</th><th>보너스</th><th>최종</th></tr></thead>
                                <tbody>
                                    {state.finalPreview.map((row) => (
                                        <tr key={row.participantId}>
                                            <td className={styles.stickyRank}>{row.rank}</td><td className={styles.stickyName}>{row.name}</td>
                                            <td>{row.actualScore}</td><td>{row.voteCount}</td><td>{num(row.voteBonus)}</td><td><strong>{num(row.finalScore)}</strong></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={busy}
                        onClick={() => setConfirm({
                            title: "결과 발표", description: "결과를 발표하면 참가자들이 최종 순위를 확인할 수 있습니다.",
                            confirmLabel: "발표", onConfirm: () => act({ action: "PUBLISH" }),
                        })}>
                        결과 발표
                    </button>
                </>
            )}
            {state.ballotDetails && state.ballotDetails.length > 0 && (
                <details>
                    <summary className={styles.muted} style={{ cursor: "pointer" }}>투표 내역 {state.ballotDetails.length}건</summary>
                    <ul className={styles.memberList}>
                        {state.ballotDetails.map((ballot) => (
                            <li key={ballot.voterParticipantId} className={styles.memberRow}>
                                <span className={styles.memberName}>{ballot.voterName}{ballot.proxy ? " · 대리 입력" : ""}</span>
                                <span className={`${styles.muted} ${styles.small}`}>{ballot.choices.map((choice) => choice.name).join(", ")}</span>
                            </li>
                        ))}
                    </ul>
                </details>
            )}
            {proxyOpen && <ProxyVoteDialog state={state} onClose={() => setProxyOpen(false)}
                onSubmit={(voterParticipantId, selectedParticipantIds) => act({ action: "PROXY_VOTE", voterParticipantId, selectedParticipantIds })} />}
            {revealOpen && <RevealPolicyDialog onClose={() => setRevealOpen(false)}
                onSubmit={(nonVoterPolicy, tieBreakPolicy) => act({ action: "START_REVEAL", nonVoterPolicy, tieBreakPolicy })} />}
            {confirm && <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />}
        </div>
    );
}

function ProxyVoteDialog({ state, onClose, onSubmit }: {
    state: EventCompetition; onClose: () => void; onSubmit: (voter: string, picks: string[]) => Promise<unknown>;
}) {
    const participants = state.participants ?? [];
    const submitted = new Set(state.voting?.submittedParticipantIds ?? []);
    const voters = participants.filter((item) => !submitted.has(item.participantId));
    const [voter, setVoter] = useState(voters[0]?.participantId ?? "");
    const [picks, setPicks] = useState<string[]>([]);
    const toggle = (id: string) => setPicks((current) => current.includes(id)
        ? current.filter((item) => item !== id) : current.length >= EVENT_VOTE_PICKS ? current : [...current, id]);
    return (
        <Modal title="대리 투표" onClose={onClose} footer={(
            <>
                <button type="button" className={styles.button} onClick={onClose}>취소</button>
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={!voter || picks.length !== EVENT_VOTE_PICKS}
                    onClick={async () => { await onSubmit(voter, picks); onClose(); }}>대리 투표 완료</button>
            </>
        )}>
            {voters.length === 0 ? <p className={styles.muted}>모든 참가자가 투표했어요.</p> : (
                <>
                    <div className={styles.field}>
                        <label htmlFor="proxy-voter">누구의 투표인가요?</label>
                        <select id="proxy-voter" className={styles.input} value={voter} onChange={(e) => { setVoter(e.target.value); setPicks([]); }}>
                            {voters.map((item) => <option key={item.participantId} value={item.participantId}>{item.participantKind === "GUEST" ? `게스트 · ${item.name}` : item.name}</option>)}
                        </select>
                    </div>
                    <p className={styles.fieldLabel} style={{ margin: 0 }}>고를 참가자 ({picks.length}/{EVENT_VOTE_PICKS})</p>
                    <div className={styles.laneGrid} style={{ gridTemplateColumns: "repeat(auto-fill, minmax(7rem, 1fr))" }}>
                        {participants.filter((item) => item.participantId !== voter).map((item) => (
                            <button key={item.participantId} type="button" className={styles.seat} style={{ padding: "0.6rem 0.4rem" }}
                                aria-pressed={picks.includes(item.participantId)}
                                disabled={!picks.includes(item.participantId) && picks.length >= EVENT_VOTE_PICKS}
                                onClick={() => toggle(item.participantId)}>{item.name}</button>
                        ))}
                    </div>
                </>
            )}
        </Modal>
    );
}

function RevealPolicyDialog({ onClose, onSubmit }: { onClose: () => void; onSubmit: (nonVoter: string, tie: string) => Promise<unknown> }) {
    const [nonVoter, setNonVoter] = useState("INCLUDE_ACTUAL_ONLY");
    const [tie, setTie] = useState("ACTUAL_SCORE_THEN_ID");
    return (
        <Modal title="개표 정책 확인" onClose={onClose} footer={(
            <>
                <button type="button" className={styles.button} onClick={onClose}>취소</button>
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`}
                    onClick={async () => { await onSubmit(nonVoter, tie); onClose(); }}>개표 시작</button>
            </>
        )}>
            <div className={styles.field}>
                <label htmlFor="policy-nonvoter">미투표자 처리</label>
                <select id="policy-nonvoter" className={styles.input} value={nonVoter} onChange={(e) => setNonVoter(e.target.value)}>
                    <option value="INCLUDE_ACTUAL_ONLY">실제 점수만으로 순위 참여</option>
                    <option value="EXCLUDE_FROM_RANKING">최종 순위에서 제외</option>
                </select>
            </div>
            <div className={styles.field}>
                <label htmlFor="policy-tie">동점 처리</label>
                <select id="policy-tie" className={styles.input} value={tie} onChange={(e) => setTie(e.target.value)}>
                    <option value="ACTUAL_SCORE_THEN_ID">실제 점수가 높은 사람 우선</option>
                    <option value="STABLE_ID_ONLY">고정 순서</option>
                </select>
            </div>
        </Modal>
    );
}

/* ---------- TEAM: captains, draft, lanes, handicap, publish ---------- */

const LATE_STATUSES = new Set(["ATTENDANCE_LOCKED", "DRAFT_READY", "DRAFT_IN_PROGRESS", "LUCKY_DRAW", "TEAMS_FINALIZED", "LANES_ASSIGNED"]);

function TeamManage({ state, act, busy, run, teamId, eventId, attendance }: Common & {
    state: TeamCompetition; act: Act; attendance: AttendanceRow[] | null;
}) {
    const [dialog, setDialog] = useState<null | "captains" | "manual" | "pool" | "assign" | "adjust" | "late">(null);
    const [handicapTeam, setHandicapTeam] = useState<TeamCompetition["teams"][number] | null>(null);
    const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
    const participantCount = state.teams.reduce((sum, team) => sum + team.members.length, 0);
    const slots = state.laneSlots ?? [];
    const status = state.status;

    return (
        <div className={styles.stack}>
            <div className={styles.row} style={{ flexWrap: "wrap" }}>
                {status === "ATTENDANCE_OPEN" && (
                    <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={busy}
                        onClick={() => setConfirm({ title: "참석 마감", description: "참석 응답을 마감하고 팀장 지정 단계로 넘어갑니다.", onConfirm: () => act({ action: "LOCK_ATTENDANCE" }) })}>
                        참석 마감
                    </button>
                )}
                {status === "ATTENDANCE_LOCKED" && (
                    <>
                        <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={busy} onClick={() => setDialog("captains")}>팀장과 드래프트 순서 지정</button>
                        <button type="button" className={styles.button} disabled={busy} onClick={() => setDialog("manual")}>전체 수동 편성</button>
                    </>
                )}
                {status === "DRAFT_READY" && (
                    <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={busy} onClick={() => void act({ action: "START_DRAFT" })}>드래프트 시작</button>
                )}
                {status === "LUCKY_DRAW" && (
                    <button type="button" className={styles.button} disabled={busy} onClick={() => void act({ action: "AUTO_ASSIGN_REMAINDER" })}>남은 인원 자동 배정</button>
                )}
                {(status === "TEAMS_FINALIZED" || status === "LANES_ASSIGNED") && (
                    <button type="button" className={styles.button} disabled={busy}
                        onClick={() => status === "LANES_ASSIGNED"
                            ? setConfirm({ title: "레인 다시 설정", description: "사용 레인을 다시 설정하면 현재 레인 배정이 초기화됩니다.", confirmLabel: "계속", onConfirm: () => setDialog("pool") })
                            : setDialog("pool")}>
                        사용 레인/인원 {status === "LANES_ASSIGNED" ? "재설정" : "설정"} ({slots.length}석)
                    </button>
                )}
                {status === "TEAMS_FINALIZED" && (
                    <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={busy || slots.length < participantCount}
                        onClick={() => setDialog("assign")}>
                        {slots.length < participantCount ? `좌석 ${participantCount - slots.length}개 부족` : "팀별 레인 배정"}
                    </button>
                )}
                {status === "LANES_ASSIGNED" && (
                    <>
                        <button type="button" className={styles.button} disabled={busy} onClick={() => setDialog("adjust")}>레인 배정 조정</button>
                        <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={busy}
                            onClick={() => setConfirm({ title: "최종 팀전 결과 발표", description: "점수를 기준으로 팀 순위를 확정하고 시즌 포인트에 반영합니다.", confirmLabel: "발표", onConfirm: () => act({ action: "PUBLISH" }) })}>
                            최종 팀전 결과 발표
                        </button>
                    </>
                )}
                {LATE_STATUSES.has(status) && (
                    <button type="button" className={styles.button} disabled={busy} onClick={() => setDialog("late")}>늦은 참가자 추가</button>
                )}
            </div>
            {state.teams.length > 0 && status !== "PUBLISHED" && (
                <div className={styles.row} style={{ flexWrap: "wrap" }}>
                    <span className={`${styles.muted} ${styles.small}`}>팀 핸디캡:</span>
                    {state.teams.map((team) => (
                        <button key={team.id} type="button" className={styles.button} disabled={busy} onClick={() => setHandicapTeam(team)}>
                            {team.name} {team.teamHandicap}
                        </button>
                    ))}
                </div>
            )}
            {status === "PUBLISHED" && <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>발표를 취소하려면 아래 관리자 운영 도구의 “발표 결과 다시 열기”를 사용하세요.</p>}

            {dialog === "captains" && <CaptainDialog state={state} onClose={() => setDialog(null)}
                onSubmit={(memberIds) => act({ action: "CONFIGURE_CAPTAINS", captains: memberIds.map((memberId, index) => ({ memberId, draftOrder: index + 1 })) })} />}
            {dialog === "manual" && <ManualTeamsDialog state={state} onClose={() => setDialog(null)} onSubmit={(body) => act(body)} />}
            {dialog === "pool" && (
                <LaneSlotDialog initial={slots} participantCount={participantCount} onClose={() => setDialog(null)}
                    onSave={async (next) => {
                        const ordered = [...next].sort((a, b) => a.laneNumber - b.laneNumber || a.position - b.position);
                        const result = await run(() => clubApi(`/teams/${teamId}/events/${eventId}/lane-config`, {
                            method: "PUT", body: { slots: ordered, ...(status === "LANES_ASSIGNED" ? { resetAssignments: true } : {}) },
                        }));
                        if (result.ok) setDialog(null);
                    }} />
            )}
            {dialog === "assign" && <AssignLanesDialog state={state} onClose={() => setDialog(null)} onSubmit={(teams) => act({ action: "ASSIGN_LANES", teams })} />}
            {dialog === "adjust" && <AdjustLanesDialog state={state} onClose={() => setDialog(null)} onSubmit={(assignments) => act({ action: "ADJUST_LANES", assignments })} />}
            {dialog === "late" && <LateParticipantDialog status={status} attendance={attendance} onClose={() => setDialog(null)} onSubmit={(body) => act(body)} />}
            {handicapTeam && <HandicapDialog team={handicapTeam} onClose={() => setHandicapTeam(null)}
                onSubmit={(value) => act({ action: "SET_HANDICAP", competitionTeamId: handicapTeam.id, teamHandicap: value })} />}
            {confirm && <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />}
        </div>
    );
}

function CaptainDialog({ state, onClose, onSubmit }: { state: TeamCompetition; onClose: () => void; onSubmit: (memberIds: string[]) => Promise<unknown> }) {
    const [selected, setSelected] = useState<string[]>([]);
    const members = state.remainingParticipants.filter((item) => item.memberId);
    return (
        <Modal title="팀장과 드래프트 순서" onClose={onClose} footer={(
            <>
                <button type="button" className={styles.button} onClick={onClose}>취소</button>
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={selected.length < 2}
                    onClick={async () => { await onSubmit(selected); onClose(); }}>확정 ({selected.length}팀)</button>
            </>
        )}>
            <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>누르는 순서가 드래프트 순서가 됩니다. 팀장은 2명 이상이어야 해요.</p>
            <ul className={styles.memberList}>
                {members.map((item) => {
                    const order = selected.indexOf(item.memberId!);
                    return (
                        <li key={item.participantId} className={styles.memberRow}>
                            <span className={styles.memberName}>{item.name}</span>
                            <button type="button" className={`${styles.button} ${order >= 0 ? styles.buttonNavy : ""}`}
                                onClick={() => setSelected((current) => order >= 0 ? current.filter((id) => id !== item.memberId) : [...current, item.memberId!])}>
                                {order >= 0 ? `${order + 1}번 팀장` : "팀장 지정"}
                            </button>
                        </li>
                    );
                })}
            </ul>
        </Modal>
    );
}

function ManualTeamsDialog({ state, onClose, onSubmit }: { state: TeamCompetition; onClose: () => void; onSubmit: (body: Record<string, unknown>) => Promise<unknown> }) {
    const participants = state.remainingParticipants;
    const [captains, setCaptains] = useState<string[]>([]);
    const [teamOf, setTeamOf] = useState<Record<string, number>>({});
    const [step, setStep] = useState(0);
    const complete = participants.every((item) => teamOf[item.participantId] != null);
    const sizes = captains.map((_, index) => Object.values(teamOf).filter((team) => team === index + 1).length);
    const start = () => {
        const next: Record<string, number> = {};
        captains.forEach((id, index) => { next[id] = index + 1; });
        setTeamOf(next);
        setStep(1);
    };
    const submit = async () => {
        const byId = new Map(participants.map((item) => [item.participantId, item]));
        await onSubmit({
            action: "MANUAL_ASSIGN_TEAMS",
            captains: captains.map((id, index) => ({ memberId: byId.get(id)!.memberId, draftOrder: index + 1 })),
            assignments: participants.map((item) => ({
                participantKind: item.participantKind,
                ...(item.memberId ? { memberId: item.memberId } : {}),
                ...(item.guestId ? { guestId: item.guestId } : {}),
                teamOrder: teamOf[item.participantId],
            })),
        });
        onClose();
    };
    return (
        <Modal title="전체 수동 편성" onClose={onClose} footer={(
            <>
                <button type="button" className={styles.button} onClick={step === 0 ? onClose : () => setStep(0)}>{step === 0 ? "취소" : "이전"}</button>
                {step === 0
                    ? <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={captains.length < 2} onClick={start}>다음</button>
                    : <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={!complete} onClick={() => void submit()}>저장</button>}
            </>
        )}>
            {step === 0 ? (
                <>
                    <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>먼저 팀장을 고르세요. 누른 순서대로 TEAM 1, TEAM 2…가 됩니다.</p>
                    <ul className={styles.memberList}>
                        {participants.filter((item) => item.memberId).map((item) => {
                            const order = captains.indexOf(item.participantId);
                            return (
                                <li key={item.participantId} className={styles.memberRow}>
                                    <span className={styles.memberName}>{item.name}</span>
                                    <button type="button" className={`${styles.button} ${order >= 0 ? styles.buttonNavy : ""}`}
                                        onClick={() => setCaptains((current) => order >= 0 ? current.filter((id) => id !== item.participantId) : [...current, item.participantId])}>
                                        {order >= 0 ? `TEAM ${order + 1} 팀장` : "팀장 지정"}
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                </>
            ) : (
                <>
                    <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>
                        인원: {sizes.map((size, index) => `TEAM ${index + 1} ${size}명`).join(" · ")}
                        {new Set(sizes).size > 1 ? " (팀 인원이 달라요)" : ""}
                    </p>
                    <ul className={styles.memberList}>
                        {participants.map((item) => (
                            <li key={item.participantId} className={styles.memberRow}>
                                <span className={styles.memberName}>{item.name}{item.participantKind === "GUEST" ? " (게스트)" : ""}</span>
                                <select className={styles.input} style={{ width: "7rem" }} aria-label={`${item.name} 팀`}
                                    disabled={captains.includes(item.participantId)} value={teamOf[item.participantId] ?? ""}
                                    onChange={(e) => setTeamOf((current) => ({ ...current, [item.participantId]: Number(e.target.value) }))}>
                                    <option value="" disabled>선택</option>
                                    {captains.map((_, index) => <option key={index} value={index + 1}>TEAM {index + 1}</option>)}
                                </select>
                            </li>
                        ))}
                    </ul>
                </>
            )}
        </Modal>
    );
}

function moveItem<T>(list: T[], index: number, delta: number): T[] {
    const next = [...list];
    const target = index + delta;
    if (target < 0 || target >= next.length) return list;
    [next[index], next[target]] = [next[target], next[index]];
    return next;
}

function AssignLanesDialog({ state, onClose, onSubmit }: {
    state: TeamCompetition; onClose: () => void;
    onSubmit: (teams: { competitionTeamId: string; lanePriority: number; participantIds: string[] }[]) => Promise<unknown>;
}) {
    const slots = state.laneSlots ?? [];
    const [teams, setTeams] = useState(() => [...state.teams]
        .sort((a, b) => (a.lanePriority ?? a.draftOrder) - (b.lanePriority ?? b.draftOrder))
        .map((team) => ({ id: team.id, name: team.name, members: [...team.members] })));
    let offset = 0;
    return (
        <Modal title="팀별 레인 배정" onClose={onClose} footer={(
            <>
                <button type="button" className={styles.button} onClick={onClose}>취소</button>
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`}
                    onClick={async () => {
                        await onSubmit(teams.map((team, index) => ({
                            competitionTeamId: team.id, lanePriority: index + 1, participantIds: team.members.map((member) => member.participantId),
                        })));
                        onClose();
                    }}>이 순서로 배정</button>
            </>
        )}>
            <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>팀 순서와 팀 안의 선수 순서대로 앞 레인부터 자리가 채워집니다.</p>
            {teams.map((team, teamIndex) => {
                const start = offset;
                offset += team.members.length;
                return (
                    <div key={team.id} className={styles.card} style={{ padding: "0.6rem" }}>
                        <div className={styles.spread}>
                            <strong>{teamIndex + 1}. {team.name}</strong>
                            <span className={styles.row}>
                                <button type="button" className={styles.button} disabled={teamIndex === 0} aria-label="팀 위로" onClick={() => setTeams((list) => moveItem(list, teamIndex, -1))}>↑</button>
                                <button type="button" className={styles.button} disabled={teamIndex === teams.length - 1} aria-label="팀 아래로" onClick={() => setTeams((list) => moveItem(list, teamIndex, 1))}>↓</button>
                            </span>
                        </div>
                        <ul className={styles.memberList}>
                            {team.members.map((member, index) => {
                                const slot = slots[start + index];
                                return (
                                    <li key={member.participantId} className={styles.memberRow}>
                                        <span>{index + 1}. {member.name} <span className={styles.muted}>→ {slot ? `${slot.laneNumber}번 레인 ${slot.position}번` : "좌석 부족"}</span></span>
                                        <span className={styles.row}>
                                            <button type="button" className={styles.button} disabled={index === 0} aria-label="선수 위로"
                                                onClick={() => setTeams((list) => list.map((item, i) => i === teamIndex ? { ...item, members: moveItem(item.members, index, -1) } : item))}>↑</button>
                                            <button type="button" className={styles.button} disabled={index === team.members.length - 1} aria-label="선수 아래로"
                                                onClick={() => setTeams((list) => list.map((item, i) => i === teamIndex ? { ...item, members: moveItem(item.members, index, 1) } : item))}>↓</button>
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                    </div>
                );
            })}
        </Modal>
    );
}

function AdjustLanesDialog({ state, onClose, onSubmit }: {
    state: TeamCompetition; onClose: () => void; onSubmit: (assignments: { participantId: string; slotId: string }[]) => Promise<unknown>;
}) {
    const slots = state.laneSlots ?? [];
    const participants = useMemo(() => state.teams.flatMap((team) => team.members.map((member) => ({ ...member, teamName: team.name }))), [state.teams]);
    const [assigned, setAssigned] = useState<Record<string, string>>(() => {
        const byLabel = new Map(slots.map((slot) => [`${slot.laneNumber}-${slot.position}`, slot.id]));
        const initial: Record<string, string> = {};
        for (const member of participants) {
            const slotId = member.laneSlot ? byLabel.get(member.laneSlot) : undefined;
            if (slotId) initial[member.participantId] = slotId;
        }
        return initial;
    });
    const change = (participantId: string, slotId: string) => setAssigned((current) => {
        const next = { ...current };
        const previous = next[participantId];
        const occupant = Object.keys(next).find((id) => id !== participantId && next[id] === slotId);
        next[participantId] = slotId;
        if (occupant && previous) next[occupant] = previous;
        return next;
    });
    const complete = participants.every((item) => assigned[item.participantId]) && new Set(Object.values(assigned)).size === participants.length;
    return (
        <Modal title="레인 배정 조정" onClose={onClose} footer={(
            <>
                <button type="button" className={styles.button} onClick={onClose}>취소</button>
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={!complete}
                    onClick={async () => {
                        await onSubmit(participants.map((item) => ({ participantId: item.participantId, slotId: assigned[item.participantId] })));
                        onClose();
                    }}>저장</button>
            </>
        )}>
            <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>다른 사람이 쓰는 자리를 고르면 두 사람의 자리가 서로 바뀝니다.</p>
            <ul className={styles.memberList}>
                {participants.map((item) => (
                    <li key={item.participantId} className={styles.memberRow}>
                        <span><span className={styles.memberName}>{item.name}</span> <span className={`${styles.muted} ${styles.small}`}>{item.teamName}</span></span>
                        <select className={styles.input} style={{ width: "9rem" }} aria-label={`${item.name} 자리`}
                            value={assigned[item.participantId] ?? ""} onChange={(e) => change(item.participantId, e.target.value)}>
                            <option value="" disabled>선택</option>
                            {slots.map((slot) => <option key={slot.id} value={slot.id}>{slot.laneNumber}번 레인 {slot.position}번</option>)}
                        </select>
                    </li>
                ))}
            </ul>
        </Modal>
    );
}

function LateParticipantDialog({ status, attendance, onClose, onSubmit }: {
    status: string; attendance: AttendanceRow[] | null; onClose: () => void; onSubmit: (body: Record<string, unknown>) => Promise<unknown>;
}) {
    const available = (attendance ?? []).filter((item) => item.status !== "ATTENDING");
    const [kind, setKind] = useState<"MEMBER" | "GUEST">(available.length ? "MEMBER" : "GUEST");
    const [memberId, setMemberId] = useState(available[0]?.memberId ?? "");
    const [guestName, setGuestName] = useState("");
    const resetsDraft = status !== "ATTENDANCE_LOCKED";
    const canSubmit = kind === "MEMBER" ? Boolean(memberId) : guestName.trim().length > 0;
    return (
        <Modal title={resetsDraft ? "참가자 추가 및 팀 편성 초기화" : "늦은 참가자 추가"} onClose={onClose} footer={(
            <>
                <button type="button" className={styles.button} onClick={onClose}>취소</button>
                <button type="button" className={`${styles.button} ${resetsDraft ? styles.buttonDanger : styles.buttonPrimary}`} disabled={!canSubmit}
                    onClick={async () => {
                        await onSubmit(kind === "MEMBER"
                            ? { action: "ADD_LATE_PARTICIPANT", participantKind: "MEMBER", memberId }
                            : { action: "ADD_LATE_PARTICIPANT", participantKind: "GUEST", guestName: guestName.trim() });
                        onClose();
                    }}>{resetsDraft ? "추가하고 다시 편성" : "참가자 추가"}</button>
            </>
        )}>
            <p style={{ margin: 0, color: resetsDraft ? "var(--destructive)" : undefined, fontWeight: resetsDraft ? 700 : undefined }}>
                {resetsDraft
                    ? `새 참가자를 추가하면 지금까지의 팀장 지정과 드래프트 결과가 모두 초기화되고 팀장 지정부터 다시 해야 합니다.${status === "LANES_ASSIGNED" ? " 레인 배정도 초기화됩니다." : ""}`
                    : "참석 마감 후 참가자를 추가합니다. 아직 만든 팀이 없어 초기화되는 것은 없어요."}
            </p>
            <div className={styles.segmented}>
                <button type="button" aria-pressed={kind === "MEMBER"} onClick={() => setKind("MEMBER")}>회원</button>
                <button type="button" aria-pressed={kind === "GUEST"} onClick={() => setKind("GUEST")}>게스트</button>
            </div>
            {kind === "MEMBER" ? (
                available.length === 0 ? <p className={styles.muted} style={{ margin: 0 }}>추가할 수 있는 회원이 없어요.</p> : (
                    <select className={styles.input} value={memberId} aria-label="회원 선택" onChange={(e) => setMemberId(e.target.value)}>
                        {available.map((item) => <option key={item.memberId} value={item.memberId}>{item.name}</option>)}
                    </select>
                )
            ) : (
                <input className={styles.input} value={guestName} maxLength={40} placeholder="게스트 이름" aria-label="게스트 이름"
                    onChange={(e) => setGuestName(e.target.value)} />
            )}
        </Modal>
    );
}

function HandicapDialog({ team, onClose, onSubmit }: {
    team: TeamCompetition["teams"][number]; onClose: () => void; onSubmit: (value: number) => Promise<unknown>;
}) {
    const [value, setValue] = useState(String(team.teamHandicap));
    const parsed = Number(value);
    const valid = /^\d+$/.test(value) && Number.isSafeInteger(parsed);
    return (
        <Modal title={`${team.name} 핸디캡`} onClose={onClose} footer={(
            <>
                <button type="button" className={styles.button} onClick={onClose}>취소</button>
                <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={!valid}
                    onClick={async () => { await onSubmit(parsed); onClose(); }}>저장</button>
            </>
        )}>
            <input className={styles.input} inputMode="numeric" value={value} aria-label="팀 핸디캡 (게임당 핀)" onChange={(e) => setValue(e.target.value.trim())} />
            <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>게임마다 팀 점수에 더해지는 핀 수예요. 0 이상의 정수로 입력하세요.</p>
        </Modal>
    );
}

export function errorCode(error: unknown) {
    return error instanceof ClubApiError ? error.code : undefined;
}
