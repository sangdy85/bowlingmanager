'use client';

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import styles from "../club.module.css";
import { clubApi, errorMessage } from "@/lib/club-web/api";
import { type ClubEvent, dDayLabel, DRAW_STATUS_LABELS } from "@/lib/club-web/event-types";

type Scope = "UPCOMING" | "PAST";

export default function ClubEventList({ teamId }: { teamId: string }) {
    const [scope, setScope] = useState<Scope>("UPCOMING");
    const [events, setEvents] = useState<ClubEvent[] | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async (next: Scope) => {
        setEvents(null);
        setError(null);
        try {
            const data = await clubApi<{ events: ClubEvent[] }>(`/teams/${teamId}/events?scope=${next}`);
            setEvents(data.events);
        } catch (err) {
            setError(errorMessage(err));
            setEvents([]);
        }
    }, [teamId]);

    useEffect(() => { void load(scope); }, [load, scope]);

    return (
        <section className={styles.stack} aria-label="일정 목록">
            <div className={styles.tabs} role="tablist">
                {(["UPCOMING", "PAST"] as const).map((item) => (
                    <button key={item} type="button" role="tab" aria-selected={scope === item}
                        className={`${styles.tab} ${scope === item ? styles.tabActive : ""}`}
                        onClick={() => setScope(item)}>
                        {item === "UPCOMING" ? "다가오는 일정" : "지난 일정"}
                    </button>
                ))}
            </div>
            {error && <div className={styles.error}>{error}</div>}
            {events === null ? (
                <div className={styles.empty}>불러오는 중…</div>
            ) : events.length === 0 ? (
                <div className={`${styles.card} ${styles.empty}`}>
                    {scope === "UPCOMING" ? "예정된 일정이 없습니다." : "지난 일정이 없습니다."}
                </div>
            ) : (
                <div className={styles.eventList}>
                    {events.map((event) => <EventRow key={event.id} event={event} teamId={teamId} past={scope === "PAST"} />)}
                </div>
            )}
        </section>
    );
}

function EventRow({ event, teamId, past }: { event: ClubEvent; teamId: string; past: boolean }) {
    const [, month, day] = event.date.split("-").map(Number);
    return (
        <Link href={`/team/${teamId}/events/${event.id}`} className={styles.eventItem}>
            <div className={styles.dateBox}>
                <span>{month}월</span>
                <strong>{day}</strong>
            </div>
            <div className={styles.eventBody}>
                <div className={styles.row}>
                    {!past && <span className={`${styles.badge} ${styles.badgeNavy}`}>{dDayLabel(event.date)}</span>}
                    {event.gameType && <span className={styles.badge}>{event.gameType}</span>}
                    {event.laneDrawEnabled && event.laneDrawStatus !== "NOT_STARTED" && (
                        <span className={`${styles.badge} ${styles.badgePrimary}`}>{DRAW_STATUS_LABELS[event.laneDrawStatus]}</span>
                    )}
                </div>
                <span className={styles.eventTitle}>{event.title}</span>
                <span className={`${styles.muted} ${styles.small}`}>
                    {event.time ?? ""} · {event.location}
                    {event.attendanceEnabled && ` · 참석 ${event.counts.attending}명`}
                </span>
            </div>
            {event.attendanceEnabled && <MyAttendanceBadge status={event.myAttendance} />}
        </Link>
    );
}

export function MyAttendanceBadge({ status }: { status: ClubEvent["myAttendance"] }) {
    if (status === "ATTENDING") return <span className={`${styles.badge} ${styles.badgePrimary}`}>참석</span>;
    if (status === "NOT_ATTENDING") return <span className={`${styles.badge} ${styles.badgeDanger}`}>불참</span>;
    return <span className={`${styles.badge} ${styles.badgeWarning}`}>미응답</span>;
}
