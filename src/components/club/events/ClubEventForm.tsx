'use client';

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import styles from "../club.module.css";
import { clubApi, errorMessage } from "@/lib/club-web/api";
import { type ClubEvent, type DrawMode, GAME_TYPES, todayKst } from "@/lib/club-web/event-types";

type FormState = {
    title: string;
    date: string;
    time: string;
    location: string;
    gameType: string;
    attendanceEnabled: boolean;
    laneDrawEnabled: boolean;
    laneDrawMode: DrawMode;
    competitionEnabled: boolean;
    competitionType: "INDIVIDUAL" | "TEAM" | "EVENT";
    competitionMode: "OFFICIAL" | "MINI";
    competitionGameCount: number;
    /** TEAM only: per game, points for 1st..Nth place. */
    teamPoints: number[][];
};

const COMPETITION_TYPE_OPTIONS = [
    { value: "INDIVIDUAL", label: "개인전", hint: "최근 점수로 A~E조를 나눠 조별 순위를 매깁니다." },
    { value: "TEAM", label: "팀전", hint: "팀장이 드래프트로 팀을 꾸리고 게임마다 팀 순위 포인트를 받습니다." },
    { value: "EVENT", label: "이벤트전", hint: "참가자끼리 투표하고 개표로 보너스 점수를 더합니다." },
] as const;

function defaultTeamPoints(gameCount: number) {
    return Array.from({ length: gameCount }, (_, index) => gameCount >= 4 && index === gameCount - 1 ? [6, 4, 2, 1] : [5, 3, 2, 1]);
}

function defaultGameCount(type: FormState["competitionType"]) {
    return type === "INDIVIDUAL" ? 3 : 4;
}

const EMPTY: FormState = {
    title: "",
    date: todayKst(),
    time: "19:00",
    location: "",
    gameType: "정기전",
    attendanceEnabled: true,
    laneDrawEnabled: true,
    laneDrawMode: "BULK",
    competitionEnabled: false,
    competitionType: "INDIVIDUAL",
    competitionMode: "OFFICIAL",
    competitionGameCount: 3,
    teamPoints: defaultTeamPoints(3),
};

export default function ClubEventForm({ teamId, eventId, bowlerHiddenEnabled = false }: {
    teamId: string; eventId?: string; bowlerHiddenEnabled?: boolean;
}) {
    const router = useRouter();
    const [form, setForm] = useState<FormState>(EMPTY);
    const [existing, setExisting] = useState<ClubEvent | null>(null);
    const [loading, setLoading] = useState(Boolean(eventId));
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!eventId) return;
        let cancelled = false;
        clubApi<{ event: ClubEvent }>(`/teams/${teamId}/events/${eventId}`)
            .then(({ event }) => {
                if (cancelled) return;
                setExisting(event);
                setForm({
                    ...EMPTY,
                    title: event.title,
                    date: event.date,
                    time: event.time ?? "19:00",
                    location: event.location,
                    gameType: event.gameType ?? "",
                    attendanceEnabled: event.attendanceEnabled,
                    laneDrawEnabled: event.laneDrawEnabled,
                    laneDrawMode: event.laneDrawMode,
                    ...(event.competition?.enabled && event.competition.type ? {
                        competitionEnabled: true,
                        competitionType: event.competition.type as FormState["competitionType"],
                        competitionMode: (event.competition.mode ?? "OFFICIAL") as FormState["competitionMode"],
                        competitionGameCount: event.competition.gameCount ?? defaultGameCount(event.competition.type as FormState["competitionType"]),
                        teamPoints: event.competition.teamGamePointTables.length > 0
                            ? event.competition.teamGamePointTables.map((table) => table.points.map((item) => item.points))
                            : defaultTeamPoints(event.competition.gameCount ?? 4),
                    } : {}),
                });
            })
            .catch((err) => !cancelled && setError(errorMessage(err)))
            .finally(() => !cancelled && setLoading(false));
        return () => { cancelled = true; };
    }, [teamId, eventId]);

    const update = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((prev) => ({ ...prev, [key]: value }));
    const drawLocked = existing ? existing.laneDrawStatus !== "NOT_STARTED" : false;
    const hiddenAvailable = existing ? existing.bowlerHiddenEnabled : bowlerHiddenEnabled;
    const competitionLocked = Boolean(existing?.competition?.enabled && existing.competition.status !== "ATTENDANCE_OPEN");
    const competitionOn = form.competitionEnabled;
    const teamCompetition = competitionOn && form.competitionType === "TEAM";

    const setCompetitionType = (type: FormState["competitionType"]) => setForm((prev) => {
        const gameCount = defaultGameCount(type);
        return { ...prev, competitionType: type, competitionGameCount: gameCount, teamPoints: defaultTeamPoints(gameCount) };
    });
    const setGameCount = (gameCount: number) => setForm((prev) => ({
        ...prev, competitionGameCount: gameCount,
        teamPoints: Array.from({ length: gameCount }, (_, index) => prev.teamPoints[index] ?? defaultTeamPoints(gameCount)[index]),
    }));
    const setTeamPoint = (game: number, rank: number, raw: string) => {
        const value = Math.min(1000, Number(raw.replace(/\D/g, "") || 0));
        setForm((prev) => ({ ...prev, teamPoints: prev.teamPoints.map((row, i) => i === game ? row.map((v, r) => r === rank ? value : v) : row) }));
    };
    const setTeamRankCount = (count: number) => setForm((prev) => ({
        ...prev, teamPoints: prev.teamPoints.map((row) => Array.from({ length: count }, (_, r) => row[r] ?? 0)),
    }));

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setSaving(true);
        setError(null);
        const body = {
            title: form.title,
            date: form.date,
            time: form.time,
            location: form.location,
            gameType: form.gameType || null,
            attendanceEnabled: competitionOn ? true : form.attendanceEnabled,
            laneDrawEnabled: teamCompetition ? true : form.laneDrawEnabled,
            laneDrawMode: form.laneDrawMode,
            competitionEnabled: competitionOn,
            ...(competitionOn ? {
                competitionType: form.competitionType,
                competitionMode: form.competitionMode,
                competitionGameCount: form.competitionGameCount,
                rankPoints: [],
                ...(form.competitionType === "TEAM" ? {
                    teamGamePointTables: form.teamPoints.map((row, index) => ({
                        gameNumber: index + 1, points: row.map((points, rank) => ({ rank: rank + 1, points })),
                    })),
                } : {}),
            } : {}),
        };
        try {
            const saved = eventId
                ? await clubApi<{ event: ClubEvent }>(`/teams/${teamId}/events/${eventId}`, { method: "PATCH", body })
                : await clubApi<{ event: ClubEvent }>(`/teams/${teamId}/events`, { method: "POST", body });
            router.push(`/team/${teamId}/events/${saved.event.id}`);
            router.refresh();
        } catch (err) {
            setError(errorMessage(err));
            setSaving(false);
        }
    };

    if (loading) return <div className={styles.empty}>불러오는 중…</div>;

    return (
        <form className={`${styles.card} ${styles.form}`} onSubmit={submit}>
            {error && <div className={styles.error}>{error}</div>}
            <div className={styles.field}>
                <label htmlFor="event-title">제목</label>
                <input id="event-title" className={styles.input} value={form.title} maxLength={100} required
                    placeholder="예: 12월 정기전" onChange={(e) => update("title", e.target.value)} />
            </div>
            <div className={styles.grid2}>
                <div className={styles.field}>
                    <label htmlFor="event-date">날짜</label>
                    <input id="event-date" type="date" className={styles.input} value={form.date} required disabled={drawLocked}
                        onChange={(e) => update("date", e.target.value)} />
                </div>
                <div className={styles.field}>
                    <label htmlFor="event-time">시간</label>
                    <input id="event-time" type="time" className={styles.input} value={form.time} required
                        onChange={(e) => update("time", e.target.value)} />
                </div>
            </div>
            <div className={styles.field}>
                <label htmlFor="event-location">장소</label>
                <input id="event-location" className={styles.input} value={form.location} maxLength={120} required
                    placeholder="볼링장 이름" onChange={(e) => update("location", e.target.value)} />
            </div>
            <div className={styles.field}>
                <label htmlFor="event-type">경기 유형</label>
                <select id="event-type" className={styles.input} value={form.gameType} disabled={drawLocked}
                    onChange={(e) => update("gameType", e.target.value)}>
                    {GAME_TYPES.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
                    {form.gameType && !GAME_TYPES.some((item) => item.value === form.gameType) && (
                        <option value={form.gameType}>{form.gameType}</option>
                    )}
                </select>
            </div>
            <label className={styles.toggle}>
                <span>
                    <strong>참석 조사</strong>
                    <br /><span className={styles.muted}>회원이 참석/불참을 투표합니다.</span>
                </span>
                <input type="checkbox" checked={competitionOn || form.attendanceEnabled} disabled={drawLocked || competitionOn}
                    onChange={(e) => update("attendanceEnabled", e.target.checked)} />
            </label>
            <label className={styles.toggle}>
                <span>
                    <strong>레인 추첨</strong>
                    <br /><span className={styles.muted}>당일 레인과 좌석을 무작위로 배정합니다.</span>
                </span>
                <input type="checkbox" checked={teamCompetition || form.laneDrawEnabled} disabled={drawLocked || teamCompetition}
                    onChange={(e) => update("laneDrawEnabled", e.target.checked)} />
            </label>
            {(form.laneDrawEnabled || teamCompetition) && (
                <div className={styles.field}>
                    <label htmlFor="event-draw-mode">추첨 방식</label>
                    <select id="event-draw-mode" className={styles.input} value={form.laneDrawMode} disabled={drawLocked}
                        onChange={(e) => update("laneDrawMode", e.target.value as DrawMode)}>
                        <option value="BULK">운영진이 한 번에 추첨</option>
                        <option value="INDIVIDUAL">회원이 각자 직접 뽑기</option>
                    </select>
                </div>
            )}
            {drawLocked && <div className={styles.notice}>추첨이 시작되어 날짜와 추첨 설정은 바꿀 수 없습니다.</div>}
            {hiddenAvailable && (
                <fieldset disabled={competitionLocked} style={{ border: "1px solid var(--border)", borderRadius: 12, padding: "0.9rem", margin: 0 }} className={styles.stack}>
                    <legend style={{ fontWeight: 800, padding: "0 0.35rem" }}>Bowler Hidden 대회</legend>
                    <label className={styles.toggle}>
                        <span>
                            <strong>이 일정을 대회로 진행</strong>
                            <br /><span className={styles.muted}>참석 조사가 자동으로 켜지고, 결과가 시즌 포인트에 반영됩니다.</span>
                        </span>
                        <input type="checkbox" checked={competitionOn} onChange={(e) => update("competitionEnabled", e.target.checked)} />
                    </label>
                    {competitionOn && (
                        <>
                            <div className={styles.segmented} role="group" aria-label="대회 종류">
                                {COMPETITION_TYPE_OPTIONS.map((option) => (
                                    <button key={option.value} type="button" aria-pressed={form.competitionType === option.value}
                                        onClick={() => setCompetitionType(option.value)}>{option.label}</button>
                                ))}
                            </div>
                            <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>
                                {COMPETITION_TYPE_OPTIONS.find((option) => option.value === form.competitionType)?.hint}
                                {form.competitionType === "TEAM" ? " 팀전은 레인 추첨이 함께 켜집니다." : ""}
                            </p>
                            <div className={styles.grid2}>
                                <div className={styles.field}>
                                    <label htmlFor="competition-mode">적용 모드</label>
                                    <select id="competition-mode" className={styles.input} value={form.competitionMode}
                                        onChange={(e) => update("competitionMode", e.target.value as FormState["competitionMode"])}>
                                        <option value="OFFICIAL">정식 (시즌 포인트 반영)</option>
                                        <option value="MINI">미니 (기록만)</option>
                                    </select>
                                </div>
                                <div className={styles.field}>
                                    <label htmlFor="competition-games">게임 수</label>
                                    <select id="competition-games" className={styles.input} value={form.competitionGameCount}
                                        onChange={(e) => setGameCount(Number(e.target.value))}>
                                        {Array.from({ length: 12 }, (_, index) => <option key={index} value={index + 1}>{index + 1}게임</option>)}
                                    </select>
                                </div>
                            </div>
                            {form.competitionType === "TEAM" && (
                                <div className={styles.stack}>
                                    <div className={styles.spread}>
                                        <span className={styles.fieldLabel}>게임별 팀 순위 포인트</span>
                                        <select className={styles.input} style={{ width: "7rem" }} aria-label="포인트 받는 순위 수"
                                            value={form.teamPoints[0]?.length ?? 4} onChange={(e) => setTeamRankCount(Number(e.target.value))}>
                                            {[2, 3, 4, 5, 6, 7, 8].map((count) => <option key={count} value={count}>{count}위까지</option>)}
                                        </select>
                                    </div>
                                    {form.teamPoints.map((row, game) => (
                                        <div key={game} className={styles.row} style={{ flexWrap: "wrap" }}>
                                            <span style={{ width: "2.6rem", fontWeight: 700 }}>{game + 1}G</span>
                                            {row.map((value, rank) => (
                                                <input key={rank} className={styles.input} inputMode="numeric" value={value}
                                                    style={{ width: "3.4rem", textAlign: "center" }} aria-label={`${game + 1}게임 ${rank + 1}위 포인트`}
                                                    onChange={(e) => setTeamPoint(game, rank, e.target.value)} />
                                            ))}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </>
                    )}
                    {competitionLocked && (
                        <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>
                            대회가 진행 중이라 대회 설정은 바꿀 수 없어요. 게임 수는 일정 상세의 관리자 운영 도구에서 바꿀 수 있습니다.
                        </p>
                    )}
                </fieldset>
            )}
            <div className={styles.row}>
                <button type="button" className={styles.button} onClick={() => router.back()}>취소</button>
                <button type="submit" className={`${styles.button} ${styles.buttonPrimary}`} disabled={saving} style={{ flex: 1 }}>
                    {saving ? "저장 중…" : "저장"}
                </button>
            </div>
        </form>
    );
}
