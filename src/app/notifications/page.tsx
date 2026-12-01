import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { DashboardShell } from "@/components/dashboard/DashboardUI";
import NotificationCenter from "@/components/notifications/NotificationCenter";
import styles from "@/components/club/club.module.css";

export const metadata = { title: "알림 | 볼링매니저" };

export default async function NotificationsPage() {
    const session = await auth();
    if (!session?.user?.id) redirect(`/login?callbackUrl=${encodeURIComponent("/notifications")}`);
    return (
        <DashboardShell current="team">
            <div className={styles.page} style={{ maxWidth: 720 }}>
                <h1 className={styles.title}>알림</h1>
                <NotificationCenter />
            </div>
        </DashboardShell>
    );
}
