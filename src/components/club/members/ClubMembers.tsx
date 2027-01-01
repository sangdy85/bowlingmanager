'use client';

import { useCallback, useEffect, useState } from "react";
import styles from "../club.module.css";
import { clubApi, errorMessage } from "@/lib/club-web/api";
import { ConfirmDialog, type ConfirmRequest, Modal } from "../Modal";

type Member = { id: string; name: string; role: "OWNER" | "MANAGER" | "MEMBER"; handicap: number | null; blindAt: string | null };
type MemberDetail = {
    id: string; name: string; role: string; handicap: number | null; joinedAt: string; activityStartDate: string | null; year: number;
    attendanceRate: number; attended: number; activityCount: number; gameCount: number; total: number; average: number;
    monthlyAverages: (number | null)[]; medals: { gold: number; silver: number; bronze: number };
    recentRegularScores: { id: string; date: string; score: number }[];
};

const ROLE_LABELS: Record<string, string> = { OWNER: "동호회장", MANAGER: "운영진", MEMBER: "회원" };

/** Club member list with member detail; owners/managers can blind, change role and remove members (the app's "동호회 회원"). */
export default function ClubMembers({ teamId, myRole, myMemberId }: { teamId: string; myRole: string; myMemberId: string | null }) {
    const [members, setMembers] = useState<Member[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<string | null>(null);
    const [detail, setDetail] = useState<Member | null>(null);
    const [confirm, setConfirm] = useState<ConfirmRequest | null>(null);
    const [manageMode, setManageMode] = useState(false);
    const manager = myRole === "OWNER" || myRole === "MANAGER";

    const load = useCallback(async () => {
        try { setMembers((await clubApi<{ members: Member[] }>(`/teams/${teamId}/members`)).members); }
        catch (err) { setError(errorMessage(err)); }
    }, [teamId]);
    useEffect(() => { void load(); }, [load]);

    const act = async (call: () => Promise<unknown>, message: string) => {
        try { await call(); setDone(message); setError(null); await load(); }
        catch (err) { setError(errorMessage(err)); }
    };

    if (!members) return error ? <div className={styles.error}>{error}</div> : <div className={styles.empty}>불러오는 중…</div>;
    return (
        <section className={styles.card}>
            <div className={styles.spread}>
                <h2 className={styles.cardTitle} style={{ margin: 0 }}>회원 {members.length}명</h2>
                {manager && (
                    <button type="button" className={`${styles.button} ${manageMode ? styles.buttonNavy : ""}`} onClick={() => setManageMode((v) => !v)}>
                        {manageMode ? "관리 끝내기" : "회원 관리"}
                    </button>
                )}
            </div>
            {error && <div className={styles.error} role="alert" style={{ marginTop: "0.6rem" }}>{error}</div>}
            {done && <div className={styles.notice} style={{ marginTop: "0.6rem" }}>{done}</div>}
            <ul className={styles.memberList}>
                {members.map((member) => {
                    const isSelf = member.id === myMemberId;
                    const canBlind = manager && member.role !== "OWNER";
                    const canRole = myRole === "OWNER" && member.role !== "OWNER";
                    const canRemove = manager && member.role !== "OWNER" && !isSelf && (myRole === "OWNER" || member.role === "MEMBER");
                    return (
                        <li key={member.id} className={styles.memberRow} style={{ flexWrap: "wrap", gap: "0.35rem" }}>
                            <button type="button" onClick={() => setDetail(member)} style={{ background: "none", border: 0, padding: 0, textAlign: "left", cursor: "pointer", font: "inherit", color: "inherit" }}>
                                <span className={styles.memberName}>{member.name}</span>
                                {member.role !== "MEMBER" && <span className={`${styles.badge} ${styles.badgePrimary}`} style={{ marginLeft: "0.35rem" }}>{ROLE_LABELS[member.role]}</span>}
                                {member.blindAt && <span className={`${styles.badge} ${styles.badgeWarning}`} style={{ marginLeft: "0.35rem" }}>블라인드</span>}
                                <br /><span className={`${styles.muted} ${styles.small}`}>{member.handicap == null ? "핸디캡 없음" : `핸디캡 ${member.handicap}`}</span>
                            </button>
                            {manageMode && (canBlind || canRole || canRemove) && (
                                <span className={styles.row} style={{ flexWrap: "wrap", gap: "0.3rem" }}>
                                    {canRole && (
                                        <button type="button" className={styles.button} onClick={() => setConfirm({
                                            title: "권한 변경",
                                            description: member.role === "MANAGER" ? `${member.name}님을 일반 회원으로 바꿀까요?` : `${member.name}님을 운영진으로 지정할까요?`,
                                            onConfirm: () => act(() => clubApi(`/teams/${teamId}/members/${member.id}`, { method: "PATCH", body: { role: member.role === "MANAGER" ? "MEMBER" : "MANAGER" } }), "권한을 변경했습니다."),
                                        })}>{member.role === "MANAGER" ? "운영진 해제" : "운영진 지정"}</button>
                                    )}
                                    {canBlind && (
                                        <button type="button" className={styles.button} onClick={() => setConfirm({
                                            title: member.blindAt ? "블라인드 해제" : "회원 블라인드",
                                            description: member.blindAt
                                                ? "블라인드를 해제하면 별도 가입 절차 없이 현재 종합순위에 다시 표시됩니다."
                                                : "회원 자격과 기존 기록은 그대로 두고 현재 종합순위에서만 숨깁니다.",
                                            confirmLabel: member.blindAt ? "해제" : "블라인드",
                                            onConfirm: () => act(() => clubApi(`/teams/${teamId}/members/${member.id}/blind`, { method: "PATCH", body: { blind: !member.blindAt } }),
                                                member.blindAt ? "블라인드를 해제했습니다." : "블라인드 처리했습니다."),
                                        })}>{member.blindAt ? "블라인드 해제" : "블라인드"}</button>
                                    )}
                                    {canRemove && (
                                        <button type="button" className={`${styles.button} ${styles.buttonDanger}`} onClick={() => setConfirm({
                                            title: "팀원 제거", danger: true, confirmLabel: "제거",
                                            description: `${member.name}님을 동호회에서 제거할까요? 기존 기록은 ‘기록 관리’에서 비회원 기록으로 남습니다.`,
                                            onConfirm: () => act(() => clubApi(`/teams/${teamId}/members/${member.id}`, { method: "DELETE" }), "팀원을 제거했습니다."),
                                        })}>팀에서 제거</button>
                                    )}
                                </span>
                            )}
                        </li>
                    );
                })}
            </ul>
            {detail && <MemberDetailDialog teamId={teamId} member={detail} onClose={() => setDetail(null)} />}
            {confirm && <ConfirmDialog request={confirm} onClose={() => setConfirm(null)} />}
        </section>
    );
}

function MemberDetailDialog({ teamId, member, onClose }: { teamId: string; member: Member; onClose: () => void }) {
    const thisYear = Number(new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" }).slice(0, 4));
    const [year, setYear] = useState(thisYear);
    const [detail, setDetail] = useState<MemberDetail | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        setDetail(null);
        clubApi<{ member: MemberDetail }>(`/teams/${teamId}/members/${member.id}?year=${year}`)
            .then((data) => setDetail(data.member)).catch((err) => setError(errorMessage(err)));
    }, [teamId, member.id, year]);
    return (
        <Modal title={`${member.name} · 회원 상세`} onClose={onClose}>
            <div className={styles.row}>
                <button type="button" className={styles.button} onClick={() => setYear((y) => y - 1)} aria-label="이전 해">←</button>
                <strong>{year}년</strong>
                <button type="button" className={styles.button} disabled={year >= thisYear} onClick={() => setYear((y) => y + 1)} aria-label="다음 해">→</button>
            </div>
            {error && <div className={styles.error}>{error}</div>}
            {!detail ? <p className={styles.muted}>불러오는 중…</p> : (
                <>
                    <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>
                        {ROLE_LABELS[detail.role] ?? detail.role} · 가입 {detail.joinedAt.slice(0, 10)}
                        {detail.activityStartDate ? ` · 활동 시작 ${detail.activityStartDate}` : ""}
                        {detail.handicap != null ? ` · 핸디캡 ${detail.handicap}` : ""}
                    </p>
                    <div className={styles.grid2}>
                        <Stat label="정기전 에버리지" value={detail.average ? detail.average.toFixed(1) : "-"} />
                        <Stat label="참석률" value={`${Math.round(detail.attendanceRate)}% (${detail.attended}/${detail.activityCount})`} />
                        <Stat label="게임 수 · 총점" value={`${detail.gameCount}G · ${detail.total}`} />
                        <Stat label="메달" value={`🥇${detail.medals.gold} 🥈${detail.medals.silver} 🥉${detail.medals.bronze}`} />
                    </div>
                    <div className={styles.tableWrap}>
                        <table className={styles.rankTable}>
                            <thead><tr>{detail.monthlyAverages.map((_, index) => <th key={index}>{index + 1}월</th>)}</tr></thead>
                            <tbody><tr>{detail.monthlyAverages.map((value, index) => <td key={index}>{value == null ? "-" : value.toFixed(0)}</td>)}</tr></tbody>
                        </table>
                    </div>
                    <p className={styles.fieldLabel} style={{ margin: 0 }}>최근 정기전 기록</p>
                    {detail.recentRegularScores.length === 0 ? <p className={styles.muted} style={{ margin: 0 }}>정기전 기록이 없습니다.</p> : (
                        <ul className={styles.memberList}>
                            {detail.recentRegularScores.map((score) => (
                                <li key={score.id} className={styles.memberRow}><span>{score.date}</span><strong>{score.score}점</strong></li>
                            ))}
                        </ul>
                    )}
                </>
            )}
        </Modal>
    );
}

function Stat({ label, value }: { label: string; value: string }) {
    return (
        <div style={{ border: "1px solid var(--border)", borderRadius: "0.6rem", padding: "0.5rem 0.6rem" }}>
            <div className={`${styles.muted} ${styles.small}`}>{label}</div>
            <strong>{value}</strong>
        </div>
    );
}
