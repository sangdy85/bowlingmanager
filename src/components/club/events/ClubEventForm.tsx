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
};

const EMPTY: FormState = {
    title: "",
    date: todayKst(),
    time: "19:00",
    location: "",
    gameType: "정기전",
    attendanceEnabled: true,
    laneDrawEnabled: true,
    laneDrawMode: "BULK",
};

export default function ClubEventForm({ teamId, eventId }: { teamId: string; eventId?: string }) {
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
                    title: event.title,
                    date: event.date,
                    time: event.time ?? "19:00",
                    location: event.location,
                    gameType: event.gameType ?? "",
                    attendanceEnabled: event.attendanceEnabled,
                    laneDrawEnabled: event.laneDrawEnabled,
                    laneDrawMode: event.laneDrawMode,
                });
            })
            .catch((err) => !cancelled && setError(errorMessage(err)))
            .finally(() => !cancelled && setLoading(false));
        return () => { cancelled = true; };
    }, [teamId, eventId]);

    const update = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((prev) => ({ ...prev, [key]: value }));
    const drawLocked = existing ? existing.laneDrawStatus !== "NOT_STARTED" : false;

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setSaving(true);
        setError(null);
        // Competition settings are managed in the app/admin tools; keep whatever the event already has.
        const competition = existing?.competition;
        const body = {
            title: form.title,
            date: form.date,
            time: form.time,
            location: form.location,
            gameType: form.gameType || null,
            attendanceEnabled: form.attendanceEnabled,
            laneDrawEnabled: form.laneDrawEnabled,
            laneDrawMode: form.laneDrawMode,
            competitionEnabled: Boolean(competition),
            ...(competition ? {
                competitionType: competition.type,
                competitionMode: competition.mode,
                competitionGameCount: competition.gameCount,
                teamGamePointTables: competition.teamGamePointTables,
                rankPoints: competition.rankPoints,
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
            {existing?.competition && (
                <div className={styles.notice}>Bowler Hidden 대회 설정은 그대로 유지됩니다. 대회 설정 변경은 관리자 도구에서 해주세요.</div>
            )}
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
                <input type="checkbox" checked={form.attendanceEnabled} disabled={drawLocked}
                    onChange={(e) => update("attendanceEnabled", e.target.checked)} />
            </label>
            <label className={styles.toggle}>
                <span>
                    <strong>레인 추첨</strong>
                    <br /><span className={styles.muted}>당일 레인과 좌석을 무작위로 배정합니다.</span>
                </span>
                <input type="checkbox" checked={form.laneDrawEnabled} disabled={drawLocked}
                    onChange={(e) => update("laneDrawEnabled", e.target.checked)} />
            </label>
            {form.laneDrawEnabled && (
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
            <div className={styles.row}>
                <button type="button" className={styles.button} onClick={() => router.back()}>취소</button>
                <button type="submit" className={`${styles.button} ${styles.buttonPrimary}`} disabled={saving} style={{ flex: 1 }}>
                    {saving ? "저장 중…" : "저장"}
                </button>
            </div>
        </form>
    );
}
