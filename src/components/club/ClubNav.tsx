import Link from "next/link";
import styles from "./club.module.css";

export type ClubSection = "home" | "events" | "finance";

/** Section links shared by the web club pages. */
export default function ClubNav({ teamId, current }: { teamId: string; current: ClubSection }) {
    const items: { key: ClubSection; label: string; href: string }[] = [
        { key: "home", label: "동호회 홈", href: `/team/${teamId}` },
        { key: "events", label: "일정 · 참석", href: `/team/${teamId}/events` },
        { key: "finance", label: "회비", href: `/team/${teamId}/finance` },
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
