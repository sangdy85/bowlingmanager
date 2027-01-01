import Link from "next/link";
import styles from "./club.module.css";
import { WEB_FINANCE_ENABLED } from "@/lib/club-web/features";

export type ClubSection = "home" | "events" | "finance" | "season" | "members" | "settings";

/** Section links shared by the web club pages. */
export default function ClubNav({ teamId, current, manager = false }: { teamId: string; current: ClubSection; manager?: boolean }) {
    const items: { key: ClubSection; label: string; href: string }[] = [
        { key: "home", label: "동호회 홈", href: `/team/${teamId}` },
        { key: "events", label: "일정 · 참석", href: `/team/${teamId}/events` },
        { key: "season", label: "시즌 순위", href: `/team/${teamId}/season` },
        { key: "members", label: "회원 · 기록", href: `/team/${teamId}/members` },
        ...(WEB_FINANCE_ENABLED ? [{ key: "finance" as const, label: "회비", href: `/team/${teamId}/finance` }] : []),
        ...(manager ? [{ key: "settings" as const, label: "운영 설정", href: `/team/${teamId}/settings` }] : []),
    ];
    return (
        <nav className={styles.nav} aria-label="동호회 메뉴">
            {items.map((item) => (
                <Link key={item.key} href={item.href} className={styles.navLink} aria-current={current === item.key ? "page" : undefined}>
                    {item.label}
                </Link>
            ))}
        </nav>
    );
}
