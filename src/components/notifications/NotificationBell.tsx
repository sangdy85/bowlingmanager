'use client';

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { clubApi } from "@/lib/club-web/api";
import { refreshPushRegistration } from "@/lib/club-web/web-push";

/** Bell with an unread dot, shown in the top bar for signed-in users. */
export default function NotificationBell({ className, onNavigate }: { className?: string; onNavigate?: () => void }) {
    const pathname = usePathname();
    const [unread, setUnread] = useState(false);

    useEffect(() => {
        let cancelled = false;
        const check = () => clubApi<{ items: { readAt: string | null }[] }>("/notifications?page=1&limit=20")
            .then((data) => { if (!cancelled) setUnread(data.items.some((item) => !item.readAt)); })
            .catch(() => undefined);
        void check();
        const onRead = () => void check();
        window.addEventListener("bm:notifications-read", onRead);
        return () => { cancelled = true; window.removeEventListener("bm:notifications-read", onRead); };
    }, [pathname]);

    useEffect(() => { void refreshPushRegistration(); }, []);

    return (
        <Link href="/notifications" className={className} onClick={onNavigate} aria-label={unread ? "알림 (읽지 않은 알림 있음)" : "알림"}
            style={{ position: "relative", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
            </svg>
            {unread && <span aria-hidden="true" style={{ position: "absolute", top: 2, right: 2, width: 8, height: 8, borderRadius: 99, background: "#e5484d" }} />}
        </Link>
    );
}
