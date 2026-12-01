'use client';

import { WEB_FINANCE_ENABLED } from "@/lib/club-web/features";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import styles from "@/components/club/club.module.css";
import { clubApi, errorMessage } from "@/lib/club-web/api";
import PushToggleCard from "./PushToggleCard";

type NotificationItem = {
    id: string;
    type: string;
    title: string;
    body: string;
    teamId: string;
    eventId: string | null;
    data: Record<string, unknown>;
    createdAt: string;
    readAt: string | null;
};

type Page = { items: NotificationItem[]; pagination: { page: number; totalPages: number } };

export function notificationHref(item: Pick<NotificationItem, "teamId" | "eventId" | "data">): string {
    const safe = (value: unknown) => typeof value === "string" && /^[A-Za-z0-9_-]+$/.test(value) ? value : null;
    const teamId = safe(item.teamId);
    const eventId = safe(item.eventId);
    const chargeId = safe(item.data?.chargeId);
    if (!teamId) return "/notifications";
    if (chargeId && WEB_FINANCE_ENABLED) return `/team/${teamId}/finance/${chargeId}`;
    return eventId ? `/team/${teamId}/events/${eventId}` : `/team/${teamId}`;
}

function timeAgo(iso: string): string {
    const diff = Math.max(0, Date.now() - Date.parse(iso));
    const minutes = Math.floor(diff / 60_000);
    if (minutes < 1) return "방금";
    if (minutes < 60) return `${minutes}분 전`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}시간 전`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}일 전`;
    return new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", month: "long", day: "numeric" }).format(new Date(iso));
}

export default function NotificationCenter() {
    const router = useRouter();
    const [items, setItems] = useState<NotificationItem[] | null>(null);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async (nextPage: number) => {
        try {
            const data = await clubApi<Page>(`/notifications?page=${nextPage}&limit=20`);
            setItems((prev) => nextPage === 1 ? data.items : [...(prev ?? []), ...data.items]);
            setPage(data.pagination.page);
            setTotalPages(data.pagination.totalPages);
        } catch (err) {
            setError(errorMessage(err));
            setItems((prev) => prev ?? []);
        }
    }, []);

    useEffect(() => { void load(1); }, [load]);

    const open = async (item: NotificationItem) => {
        if (!item.readAt) {
            setItems((prev) => prev?.map((row) => row.id === item.id ? { ...row, readAt: new Date().toISOString() } : row) ?? null);
            void clubApi(`/notifications/${item.id}/read`, { method: "POST" }).catch(() => undefined);
            window.dispatchEvent(new Event("bm:notifications-read"));
        }
        router.push(notificationHref(item));
    };

    return (
        <div className={styles.stack}>
            <PushToggleCard />
            {error && <div className={styles.error}>{error}</div>}
            {items === null ? (
                <div className={styles.empty}>불러오는 중…</div>
            ) : items.length === 0 ? (
                <div className={`${styles.card} ${styles.empty}`}>아직 받은 알림이 없습니다.</div>
            ) : (
                <ul className={`${styles.card} ${styles.memberList}`} style={{ padding: "0 1rem" }}>
                    {items.map((item) => (
                        <li key={item.id} className={styles.memberRow} style={{ flexWrap: "nowrap" }}>
                            <button type="button" onClick={() => open(item)}
                                style={{ all: "unset", cursor: "pointer", display: "flex", gap: "0.6rem", width: "100%", alignItems: "flex-start" }}>
                                <span aria-hidden="true" style={{
                                    marginTop: "0.45rem", flex: "none", width: 8, height: 8, borderRadius: 99,
                                    background: item.readAt ? "transparent" : "var(--primary)",
                                }} />
                                <span style={{ display: "flex", flexDirection: "column", gap: "0.15rem", minWidth: 0 }}>
                                    <span className={styles.memberName} style={{ fontWeight: item.readAt ? 600 : 800 }}>{item.title}</span>
                                    <span className={styles.muted}>{item.body}</span>
                                    <span className={`${styles.muted} ${styles.small}`}>{timeAgo(item.createdAt)}</span>
                                </span>
                            </button>
                        </li>
                    ))}
                </ul>
            )}
            {items && page < totalPages && (
                <button type="button" className={styles.button} onClick={() => load(page + 1)}>더 보기</button>
            )}
        </div>
    );
}
