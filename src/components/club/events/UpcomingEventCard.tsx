'use client';

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import styles from "../club.module.css";
import { clubApi, errorMessage } from "@/lib/club-web/api";
import { type AttendanceStatus, type ClubEvent, dDayLabel, formatEventDate } from "@/lib/club-web/event-types";

/** Next team event with one-tap attendance voting, shown on the team home. */
export default function UpcomingEventCard({ teamId }: { teamId: string }) {
    const [event, setEvent] = useState<ClubEvent | null | undefined>(undefined);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        try {
            const data = await clubApi<{ events: ClubEvent[] }>(`/teams/${teamId}/events?scope=UPCOMING`);
            setEvent(data.events[0] ?? null);
        } catch {
            setEvent(null);
        }
    }, [teamId]);

    useEffect(() => { void load(); }, [load]);

    if (event === undefined) return null;

    const vote = async (status: AttendanceStatus) => {
        if (!event) return;
        setBusy(true);
        setError(null);
        try {
            await clubApi(`/teams/${teamId}/events/${event.id}/attendance`, { method: "PUT", body: { status } });
            await load();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <section className={styles.card} aria-labelledby="upcoming-event" style={{ marginBottom: "1rem" }}>
            <div className={styles.cardTitle}>
                <span id="upcoming-event">다가오는 일정</span>
                <Link href={`/team/${teamId}/events`} className={styles.backLink}>전체 일정 →</Link>
            </div>
            {!event ? (
                <p className={styles.muted} style={{ margin: 0 }}>예정된 일정이 없습니다.</p>
            ) : (
                <div className={styles.stack}>
                    <Link href={`/team/${teamId}/events/${event.id}`} style={{ textDecoration: "none", color: "inherit" }}>
                        <div className={styles.row}>
                            <span className={`${styles.badge} ${styles.badgeNavy}`}>{dDayLabel(event.date)}</span>
                            <strong>{event.title}</strong>
                        </div>
                        <span className={`${styles.muted} ${styles.small}`}>{formatEventDate(event.date, event.time)} · {event.location}</span>
                    </Link>
                    {event.myAssignment && (
                        <div className={styles.notice}>내 레인 <strong>{event.myAssignment.label}</strong></div>
                    )}
                    {event.attendanceEnabled && event.laneDrawStatus === "NOT_STARTED" && (
                        <div className={styles.voteButtons}>
                            <button type="button" className={`${styles.voteButton} ${styles.voteAttend}`}
                                aria-pressed={event.myAttendance === "ATTENDING"} disabled={busy} onClick={() => vote("ATTENDING")}>참석</button>
                            <button type="button" className={`${styles.voteButton} ${styles.voteAbsent}`}
                                aria-pressed={event.myAttendance === "NOT_ATTENDING"} disabled={busy} onClick={() => vote("NOT_ATTENDING")}>불참</button>
                        </div>
                    )}
                    {event.laneDrawStatus === "OPEN" && event.laneDrawMode === "INDIVIDUAL" && !event.myAssignment && event.myAttendance === "ATTENDING" && (
                        <Link href={`/team/${teamId}/events/${event.id}`} className={`${styles.button} ${styles.buttonNavy}`}>🎳 레인 뽑으러 가기</Link>
                    )}
                    {error && <div className={styles.error}>{error}</div>}
                </div>
            )}
        </section>
    );
}
