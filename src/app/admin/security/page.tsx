import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AdminAccessError, getAdminSecurityOverview } from "@/lib/admin-access-security";
import AdminSecurityConsole from "@/components/admin/AdminSecurityConsole";
import { DashboardHeader } from "@/components/dashboard/DashboardUI";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const metadata: Metadata = { title: "관리자 연결 보안 | 볼링매니저", robots: { index: false, follow: false } };

export default async function AdminSecurityPage() {
    const data = await getAdminSecurityOverview((await auth())?.user?.id).catch(error => {
        if (error instanceof AdminAccessError) redirect("/");
        throw error;
    });
    const centerNames = new Map(data.centers.map(x => [x.id, x.name]));
    const userNames = new Map(data.users.map(x => [x.id, `${x.name} (${x.email})`]));
    const now = new Date();
    return <>
        <DashboardHeader eyebrow="ADMIN ACCESS SECURITY" title="관리자 초대·승인" description="계정에 묶인 일회용 초대와 별도 승인으로 볼링장 관리자를 연결합니다. 기존 관리자의 운영 권한은 유지됩니다." />
        <AdminSecurityConsole centers={data.centers}
            requests={data.requests.map(x => ({ id: x.id, center: centerNames.get(x.centerId) ?? "삭제된 센터", applicant: userNames.get(x.applicantUserId) ?? "삭제된 계정", expiresAt: x.expiresAt.toISOString() }))}
            invites={data.invites.map(x => ({
                id: x.id, center: centerNames.get(x.centerId) ?? "삭제된 센터", applicant: userNames.get(x.targetUserId) ?? "삭제된 계정",
                status: x.revokedAt ? "취소됨" : x.claimedAt ? "사용됨" : x.expiresAt <= now ? "만료됨" : "미사용",
                issuedAt: x.createdAt.toISOString(), expiresAt: x.expiresAt.toISOString(),
            }))}
            events={data.events.map(x => ({ id: x.id, action: x.action, at: x.createdAt.toISOString() }))} />
    </>;
}
