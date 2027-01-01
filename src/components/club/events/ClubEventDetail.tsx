'use client';

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import styles from "../club.module.css";
import { clubApi, errorMessage } from "@/lib/club-web/api";
import {
    type AttendanceStatus, type ClubEvent, type GameFee, type LaneAssignment,
    canManage, COMPETITION_LABELS, dDayLabel, DRAW_MODE_LABELS, DRAW_STATUS_LABELS,
    formatEventDate, GAME_FEE_LABELS, todayKst,
} from "@/lib/club-web/event-types";
import LaneSlotDialog from "./LaneSlotDialog";
import CompetitionCard from "./CompetitionCard";
import EventAdminTools from "./EventAdminTools";
import ShareImagePanel from "@/components/share/ShareImagePanel";
import type { BandShareTable } from "@/lib/band/share-table";

type Filter = "ATTENDING" | "NOT_ATTENDING" | "UNANSWERED" | "GUESTS";

export default function ClubEventDetail({ teamId, eventId }: { teamId: string; eventId: string }) {
    const [event, setEvent] = useState<ClubEvent | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const base = `/teams/${teamId}/events/${eventId}`;

    const reload = useCallback(async () => {
        try {
            const data = await clubApi<{ event: ClubEvent }>(base);
            setEvent(data.event);
            setLoadError(null);
        } catch (err) {
            setLoadError(errorMessage(err));
        }
    }, [base]);

    useEffect(() => { void reload(); }, [reload]);

    // Keep the screen fresh while others vote or draw, and when the user comes back to the tab.
    useEffect(() => {
        const onFocus = () => { if (document.visibilityState === "visible") void reload(); };
        document.addEventListener("visibilitychange", onFocus);
        const interval = window.setInterval(() => {
            if (document.visibilityState === "visible") void reload();
        }, event?.laneDrawStatus === "OPEN" ? 8_000 : 30_000);
        return () => {
            document.removeEventListener("visibilitychange", onFocus);
            window.clearInterval(interval);
        };
    }, [reload, event?.laneDrawStatus]);

    const run = useCallback(async (key: string, action: () => Promise<unknown>) => {
        setBusy(key);
        setError(null);
        try {
            await action();
            await reload();
        } catch (err) {
            setError(errorMessage(err));
            await reload();
        } finally {
            setBusy(null);
        }
    }, [reload]);

    if (loadError && !event) {
        return <div className={styles.error}>{loadError}</div>;
    }
    if (!event) return <div className={styles.empty}>불러오는 중…</div>;

    const manager = canManage(event.myRole);
    const adminRefreshKey = `${event.competition?.status ?? ""}|${event.laneDrawStatus}|${event.counts.attending}|${event.counts.guests}|${event.assignments.length}`;
    const competitionLocksAttendance = Boolean(event.competition && (event.competition.type === "TEAM" || event.competition.type === "EVENT")
        && event.competition.status !== "ATTENDANCE_OPEN");
    const attendanceLocked = event.laneDrawStatus !== "NOT_STARTED" || competitionLocksAttendance;

    return (
        <div className={styles.stack}>
            <section className={styles.card}>
                <div className={styles.row} style={{ marginBottom: "0.5rem" }}>
                    <span className={`${styles.badge} ${styles.badgeNavy}`}>{dDayLabel(event.date)}</span>
                    {event.gameType && <span className={styles.badge}>{event.gameType}</span>}
                    {event.competition?.type && (
                        <span className={`${styles.badge} ${styles.badgePrimary}`}>
                            {COMPETITION_LABELS[event.competition.type] ?? event.competition.type}
                            {event.competition.mode === "MINI" ? " · 미니" : ""}
                        </span>
                    )}
                </div>
                <div className={styles.spread}>
                    <h1 className={styles.title}>{event.title}</h1>
                    {manager && <Link href={`/team/${teamId}/events/${eventId}/edit`} className={styles.button}>수정</Link>}
                </div>
                <p className={styles.muted} style={{ margin: "0.4rem 0 0" }}>
                    {formatEventDate(event.date, event.time)} · {event.location}
                </p>
                {event.laneDrawEnabled && (
                    <p className={`${styles.muted} ${styles.small}`} style={{ margin: "0.25rem 0 0" }}>
                        레인 추첨: {DRAW_STATUS_LABELS[event.laneDrawStatus]} · {DRAW_MODE_LABELS[event.laneDrawMode]}
                    </p>
                )}
            </section>

            {error && <div className={styles.error} role="alert">{error}</div>}

            {event.attendanceEnabled && (
                <MyAttendanceCard event={event} locked={attendanceLocked} busy={busy}
                    onVote={(status) => run(`vote:${status}`, () => clubApi(`${base}/attendance`, { method: "PUT", body: { status } }))} />
            )}

            {event.attendanceEnabled && event.myAttendance === "ATTENDING" && (
                <GameFeeCard event={event} busy={busy}
                    onAction={(action) => run(`fee:${action}`, () => clubApi(`${base}/game-fee`, {
                        method: "POST",
                        body: {
                            action,
                            revision: event.myGameFee.revision,
                            ...(action === "REQUEST_TRANSFER" && event.gameFeeAccount
                                ? { accountId: event.gameFeeAccount.id, accountRevision: event.gameFeeAccount.revision } : {}),
                        },
                    }))} />
            )}

            {event.laneDrawEnabled && (
                <LaneDrawCard event={event} manager={manager} busy={busy} base={base} run={run} teamId={teamId} />
            )}

            {event.competition?.enabled && event.competition.type && (
                <CompetitionCard teamId={teamId} eventId={eventId} type={event.competition.type}
                    shareTitle={`${event.title} · ${formatEventDate(event.date)}`}
                    mode={event.competition.mode} parentStatus={event.competition.status} manager={manager} onChanged={reload}
                    attendance={event.attendance} />
            )}

            {event.attendanceEnabled && event.attendance && (
                <AttendanceListCard event={event} manager={manager} locked={attendanceLocked} busy={busy} base={base} run={run} />
            )}

            {manager && <EventAdminTools teamId={teamId} eventId={eventId} onChanged={reload} refreshKey={adminRefreshKey} />}
        </div>
    );
}

function MyAttendanceCard({ event, locked, busy, onVote }: {
    event: ClubEvent; locked: boolean; busy: string | null; onVote: (status: AttendanceStatus) => void;
}) {
    return (
        <section className={styles.card} aria-labelledby="my-attendance">
            <h2 id="my-attendance" className={styles.cardTitle}>
                <span>내 참석 여부</span>
                {event.myAttendance === "UNANSWERED" && <span className={`${styles.badge} ${styles.badgeWarning}`}>아직 응답 안 함</span>}
            </h2>
            <div className={styles.voteButtons}>
                <button type="button" className={`${styles.voteButton} ${styles.voteAttend}`}
                    aria-pressed={event.myAttendance === "ATTENDING"} disabled={locked || busy !== null}
                    onClick={() => onVote("ATTENDING")}>
                    {busy === "vote:ATTENDING" ? "저장 중…" : "참석"}
                </button>
                <button type="button" className={`${styles.voteButton} ${styles.voteAbsent}`}
                    aria-pressed={event.myAttendance === "NOT_ATTENDING"} disabled={locked || busy !== null}
                    onClick={() => onVote("NOT_ATTENDING")}>
                    {busy === "vote:NOT_ATTENDING" ? "저장 중…" : "불참"}
                </button>
            </div>
            {locked && <p className={`${styles.muted} ${styles.small}`} style={{ margin: "0.6rem 0 0" }}>참석 조사가 마감되어 변경할 수 없습니다.</p>}
        </section>
    );
}

function GameFeeCard({ event, busy, onAction }: {
    event: ClubEvent; busy: string | null;
    onAction: (action: "REQUEST_TRANSFER" | "REQUEST_CASH" | "CANCEL_REQUEST") => void;
}) {
    const fee = event.myGameFee;
    const account = event.gameFeeAccount;
    const [copied, setCopied] = useState(false);
    const copy = async () => {
        if (!account) return;
        try {
            await navigator.clipboard.writeText(account.accountNumber.replace(/[^0-9]/g, ""));
            setCopied(true);
            window.setTimeout(() => setCopied(false), 1500);
        } catch { /* clipboard unavailable */ }
    };
    return (
        <section className={styles.card} aria-labelledby="game-fee">
            <h2 id="game-fee" className={styles.cardTitle}>
                <span>게임비</span>
                <FeeBadge fee={fee} />
            </h2>
            {fee.status === "UNPAID" ? (
                <div className={styles.stack}>
                    {account ? (
                        <div className={styles.account}>
                            <div className={styles.spread}>
                                <span><strong>{account.bankName} {account.accountNumber}</strong><br />예금주 {account.holderName}</span>
                                <button type="button" className={styles.button} onClick={copy}>{copied ? "복사됨" : "계좌 복사"}</button>
                            </div>
                        </div>
                    ) : (
                        <p className={styles.muted} style={{ margin: 0 }}>운영진이 아직 게임비 계좌를 등록하지 않았어요. 현금 결제만 요청할 수 있습니다.</p>
                    )}
                    <div className={styles.grid2}>
                        <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={!account || busy !== null}
                            onClick={() => onAction("REQUEST_TRANSFER")}>이체했어요</button>
                        <button type="button" className={styles.button} disabled={busy !== null}
                            onClick={() => onAction("REQUEST_CASH")}>현금으로 낼게요</button>
                    </div>
                </div>
            ) : fee.status === "TRANSFER_REQUESTED" || fee.status === "CASH_REQUESTED" ? (
                <div className={styles.spread}>
                    <span className={styles.muted}>운영진이 확인하면 완료로 바뀝니다.</span>
                    <button type="button" className={styles.button} disabled={busy !== null} onClick={() => onAction("CANCEL_REQUEST")}>요청 취소</button>
                </div>
            ) : (
                <p className={styles.muted} style={{ margin: 0 }}>게임비 납부가 확인되었습니다.</p>
            )}
        </section>
    );
}

function FeeBadge({ fee }: { fee: GameFee }) {
    const tone = fee.status === "UNPAID" ? styles.badgeDanger
        : fee.status.endsWith("REQUESTED") ? styles.badgeWarning : styles.badgePrimary;
    return <span className={`${styles.badge} ${tone}`}>{GAME_FEE_LABELS[fee.status]}</span>;
}

function LaneDrawCard({ event, manager, busy, base, run, teamId }: {
    event: ClubEvent; manager: boolean; busy: string | null; base: string; teamId: string;
    run: (key: string, action: () => Promise<unknown>) => Promise<void>;
}) {
    const [slotDialog, setSlotDialog] = useState(false);
    const [rolling, setRolling] = useState<string | null>(null);
    const rollTimer = useRef<number | null>(null);
    const teamCompetition = event.competition?.type === "TEAM";
    const participantCount = event.counts.attending + event.counts.guests;
    const isToday = event.date === todayKst();
    const open = event.laneDrawStatus === "OPEN";
    const myDrawPending = open && event.laneDrawMode === "INDIVIDUAL" && event.myAttendance === "ATTENDING" && !event.myAssignment;
    const assignedGuestIds = new Set(event.assignments.map((item) => item.guestId).filter(Boolean));
    const pendingGuests = event.guests.filter((guest) => !assignedGuestIds.has(guest.id));

    useEffect(() => () => { if (rollTimer.current) window.clearInterval(rollTimer.current); }, []);

    const drawMine = async () => {
        const taken = new Set(event.assignments.map((item) => item.label));
        const free = event.slots.map((slot) => `${slot.laneNumber}-${slot.position}`).filter((label) => !taken.has(label));
        const pool = free.length ? free : ["?"];
        rollTimer.current = window.setInterval(() => setRolling(pool[Math.floor(Math.random() * pool.length)]), 80);
        const started = Date.now();
        await run("draw:mine", async () => {
            await clubApi(`${base}/draw/mine`, { method: "POST" });
            const wait = 1200 - (Date.now() - started);
            if (wait > 0) await new Promise((resolve) => window.setTimeout(resolve, wait));
        });
        if (rollTimer.current) window.clearInterval(rollTimer.current);
        rollTimer.current = null;
        setRolling(null);
    };

    return (
        <section className={styles.card} aria-labelledby="lane-draw">
            <h2 id="lane-draw" className={styles.cardTitle}>
                <span>레인 추첨</span>
                <span className={`${styles.badge} ${event.laneDrawStatus === "COMPLETED" ? styles.badgePrimary : ""}`}>{DRAW_STATUS_LABELS[event.laneDrawStatus]}</span>
            </h2>
            <div className={styles.stack}>
                {rolling ? (
                    <div className={styles.myLane}><span>추첨 중…</span><strong className={styles.drawSpin}>{rolling}</strong></div>
                ) : event.myAssignment ? (
                    <div className={styles.myLane}>
                        <span>내 레인</span>
                        <strong>{event.myAssignment.label}</strong>
                        <span className={styles.small}>{event.myAssignment.laneNumber}번 레인 {event.myAssignment.position}번째</span>
                    </div>
                ) : myDrawPending ? (
                    <button type="button" className={`${styles.button} ${styles.buttonNavy} ${styles.buttonBlock}`}
                        style={{ minHeight: "3.4rem", fontSize: "1.05rem" }} disabled={busy !== null} onClick={drawMine}>
                        🎳 내 레인 뽑기
                    </button>
                ) : event.laneDrawStatus === "NOT_STARTED" ? (
                    <p className={styles.muted} style={{ margin: 0 }}>
                        {event.laneDrawMode === "INDIVIDUAL" ? "운영진이 추첨을 열면 직접 레인을 뽑을 수 있어요." : "당일 운영진이 추첨하면 내 레인이 여기에 표시됩니다."}
                    </p>
                ) : null}

                {manager && !teamCompetition && (
                    <div className={styles.stack}>
                        <div className={styles.spread}>
                            <span className={styles.muted}>참가 {participantCount}명 · 좌석 {event.slots.length}개</span>
                            {event.laneDrawStatus === "NOT_STARTED" && (
                                <button type="button" className={styles.button} onClick={() => setSlotDialog(true)}>레인 좌석 설정</button>
                            )}
                        </div>
                        {event.laneDrawStatus === "NOT_STARTED" && (
                            <>
                                <button type="button" className={`${styles.button} ${styles.buttonPrimary} ${styles.buttonBlock}`}
                                    disabled={busy !== null || !isToday || participantCount === 0 || participantCount !== event.slots.length}
                                    onClick={() => run("draw:start", () => clubApi(`${base}/draw/start`, { method: "POST" }))}>
                                    {busy === "draw:start" ? "추첨 중…" : event.laneDrawMode === "INDIVIDUAL" ? "추첨 열기 (회원이 직접 뽑기)" : "추첨 시작"}
                                </button>
                                {!isToday ? (
                                    <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>추첨은 일정 당일에만 시작할 수 있어요.</p>
                                ) : participantCount !== event.slots.length ? (
                                    <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>참가자(회원+게스트) 수와 좌석 수가 같아야 추첨할 수 있어요.</p>
                                ) : null}
                            </>
                        )}
                        {open && event.laneDrawMode === "INDIVIDUAL" && (
                            <>
                                {pendingGuests.length > 0 && (
                                    <div className={styles.row}>
                                        <span className={`${styles.muted} ${styles.small}`}>게스트 대신 뽑기:</span>
                                        {pendingGuests.map((guest) => (
                                            <button key={guest.id} type="button" className={styles.button} disabled={busy !== null}
                                                onClick={() => run(`draw:guest:${guest.id}`, () => clubApi(`${base}/draw/guests/${guest.id}`, { method: "POST" }))}>
                                                {guest.name}
                                            </button>
                                        ))}
                                    </div>
                                )}
                                <button type="button" className={`${styles.button} ${styles.buttonBlock}`} disabled={busy !== null}
                                    onClick={() => run("draw:remaining", () => clubApi(`${base}/draw/remaining`, { method: "POST" }))}>
                                    남은 참가자 한 번에 배정
                                </button>
                            </>
                        )}
                    </div>
                )}
                {manager && teamCompetition && event.laneDrawStatus !== "COMPLETED" && (
                    <p className={`${styles.muted} ${styles.small}`} style={{ margin: 0 }}>팀전은 팀 확정 후 아래 대회 카드의 운영진 도구에서 팀별로 레인을 배정합니다.</p>
                )}

                {event.assignments.length > 0 && <LaneResults assignments={event.assignments} myId={event.myAssignment?.id ?? null} />}
                {event.assignments.length > 0 && (
                    <ShareImagePanel
                        buttonLabel="레인 추첨표 이미지로 공유"
                        pagePath={`/team/${teamId}/events/${event.id}`}
                        shareTitle={`${event.title} 레인 추첨표`}
                        shareDescription={`${formatEventDate(event.date, event.time)} · ${event.location} · 참가 ${event.assignments.length}명`}
                        table={() => laneShareTable(event)}
                    />
                )}
            </div>
            {slotDialog && (
                <LaneSlotDialog
                    initial={event.slots}
                    participantCount={participantCount}
                    onClose={() => setSlotDialog(false)}
                    onSave={async (slots) => {
                        await run("slots", () => clubApi(`${base}/lane-config`, { method: "PUT", body: { slots } }));
                        setSlotDialog(false);
                    }}
                />
            )}
        </section>
    );
}

function laneShareTable(event: ClubEvent): BandShareTable {
    const rows = [...event.assignments]
        .sort((a, b) => a.laneNumber - b.laneNumber || a.position - b.position)
        .map((item) => ({ cells: [`${item.laneNumber}번`, String(item.position), item.guestId ? `${item.name} (게스트)` : item.name] }));
    return {
        kind: "LANE_ASSIGNMENT",
        title: `${event.title} 레인 추첨표 · ${formatEventDate(event.date, event.time)}`,
        columns: [{ label: "레인", width: 90, bold: true }, { label: "순서", width: 70 }, { label: "이름", width: 260, bold: true }],
        rows,
        twoColumns: rows.length > 27,
    };
}

function LaneResults({ assignments, myId }: { assignments: LaneAssignment[]; myId: string | null }) {
    const lanes = useMemo(() => {
        const map = new Map<number, LaneAssignment[]>();
        for (const item of assignments) map.set(item.laneNumber, [...(map.get(item.laneNumber) ?? []), item]);
        return [...map.entries()].sort((a, b) => a[0] - b[0]).map(([lane, items]) => [lane, items.sort((a, b) => a.position - b.position)] as const);
    }, [assignments]);
    return (
        <div className={styles.resultGrid} aria-label="추첨 결과">
            {lanes.map(([lane, items]) => (
                <div key={lane} className={styles.resultLane}>
                    <h4>{lane}번 레인</h4>
                    <ol>
                        {items.map((item) => (
                            <li key={item.id} data-me={item.id === myId}>
                                <span>{item.position}</span>{item.name}{item.guestId ? " (게스트)" : ""}
                            </li>
                        ))}
                    </ol>
                </div>
            ))}
        </div>
    );
}

function AttendanceListCard({ event, manager, locked, busy, base, run }: {
    event: ClubEvent; manager: boolean; locked: boolean; busy: string | null; base: string;
    run: (key: string, action: () => Promise<unknown>) => Promise<void>;
}) {
    const [filter, setFilter] = useState<Filter>("ATTENDING");
    const [guestName, setGuestName] = useState("");
    const rows = (event.attendance ?? []).filter((item) => filter !== "GUESTS" && item.status === filter);
    const cells: { key: Filter; label: string; count: number }[] = [
        { key: "ATTENDING", label: "참석", count: event.counts.attending },
        { key: "NOT_ATTENDING", label: "불참", count: event.counts.notAttending },
        { key: "UNANSWERED", label: "미응답", count: event.counts.unanswered },
        { key: "GUESTS", label: "게스트", count: event.counts.guests },
    ];

    return (
        <section className={styles.card} aria-labelledby="attendance-list">
            <h2 id="attendance-list" className={styles.cardTitle}>참석 현황</h2>
            <div className={styles.counts}>
                {cells.map((cell) => (
                    <button key={cell.key} type="button" className={styles.countCell} data-active={filter === cell.key}
                        style={{ border: 0, cursor: "pointer" }} onClick={() => setFilter(cell.key)}>
                        <strong>{cell.count}</strong><span>{cell.label}</span>
                    </button>
                ))}
            </div>
            {filter === "GUESTS" ? (
                <div className={styles.stack} style={{ marginTop: "0.75rem" }}>
                    {event.guests.length === 0 && <p className={styles.muted} style={{ margin: 0 }}>등록된 게스트가 없습니다.</p>}
                    <ul className={styles.memberList}>
                        {event.guests.map((guest) => (
                            <li key={guest.id} className={styles.memberRow}>
                                <span className={styles.memberName}>{guest.name}</span>
                                {manager && !locked && (
                                    <button type="button" className={`${styles.button} ${styles.buttonDanger}`} disabled={busy !== null}
                                        onClick={() => run(`guest:del:${guest.id}`, () => clubApi(`${base}/guests/${guest.id}`, { method: "DELETE" }))}>
                                        삭제
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>
                    {manager && !locked && (
                        <form className={styles.row} onSubmit={(e) => {
                            e.preventDefault();
                            const name = guestName.trim();
                            if (!name) return;
                            void run("guest:add", async () => {
                                await clubApi(`${base}/guests`, { method: "POST", body: { name } });
                                setGuestName("");
                            });
                        }}>
                            <input className={styles.input} style={{ flex: 1, minWidth: 0 }} value={guestName} maxLength={30}
                                placeholder="게스트 이름" onChange={(e) => setGuestName(e.target.value)} />
                            <button type="submit" className={`${styles.button} ${styles.buttonPrimary}`} disabled={busy !== null || !guestName.trim()}>추가</button>
                        </form>
                    )}
                </div>
            ) : (
                <ul className={styles.memberList} style={{ marginTop: "0.5rem" }}>
                    {rows.length === 0 && <li className={styles.muted} style={{ padding: "0.75rem 0" }}>해당하는 회원이 없습니다.</li>}
                    {rows.map((row) => (
                        <li key={row.memberId} className={styles.memberRow}>
                            <span className={styles.row}>
                                <span className={styles.memberName}>{row.name}</span>
                                {row.status === "ATTENDING" && row.gameFee && <FeeBadge fee={row.gameFee} />}
                            </span>
                            {manager && (
                                <span className={styles.row}>
                                    {row.gameFee && (row.gameFee.status === "TRANSFER_REQUESTED" || row.gameFee.status === "CASH_REQUESTED") && (
                                        <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} disabled={busy !== null}
                                            onClick={() => run(`fee:confirm:${row.memberId}`, () => clubApi(`${base}/game-fee`, {
                                                method: "POST",
                                                body: {
                                                    action: row.gameFee!.status === "TRANSFER_REQUESTED" ? "CONFIRM_TRANSFER" : "CONFIRM_CASH",
                                                    memberId: row.memberId,
                                                    revision: row.gameFee!.revision,
                                                },
                                            }))}>
                                            납부 확인
                                        </button>
                                    )}
                                    {!locked && (
                                        <span className={styles.segmented} role="group" aria-label={`${row.name} 참석 상태`}>
                                            {(["ATTENDING", "NOT_ATTENDING", "UNANSWERED"] as const).map((status) => (
                                                <button key={status} type="button" aria-pressed={row.status === status} disabled={busy !== null}
                                                    onClick={() => run(`member:${row.memberId}`, () => clubApi(`${base}/attendance/${row.memberId}`, { method: "PUT", body: { status } }))}>
                                                    {status === "ATTENDING" ? "참석" : status === "NOT_ATTENDING" ? "불참" : "미응답"}
                                                </button>
                                            ))}
                                        </span>
                                    )}
                                </span>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
