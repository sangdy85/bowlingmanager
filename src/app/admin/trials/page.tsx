import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import { AdminAccessError } from "@/lib/admin-access-security";
import { trialReviewQueue } from "@/lib/bowling-trial";
import { DashboardHeader } from "@/components/dashboard/DashboardUI";
import { ReviewTrial } from "@/components/trial/TrialForms";
import styles from "@/components/trial/Trial.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "무료 체험 신청 관리 | 볼링매니저", robots: { index: false, follow: false } };
const labels: Record<string, string> = { PENDING: "검토 대기", APPROVED: "승인", REJECTED: "거절", EXPIRED: "기한 만료" };
const date = (value: Date) => new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Seoul" }).format(value);

export default async function TrialAdmin({ searchParams }: { searchParams: Promise<{ page?: string; view?: string }> }) {
    const { page: rawPage, view } = await searchParams;
    const history = view === "history";
    const page = /^\d{1,5}$/.test(rawPage ?? "") ? Math.max(0, Number(rawPage) - 1) : 0;
    const data = await trialReviewQueue((await auth())?.user?.id, page, history).catch(error => {
        if (error instanceof AdminAccessError) redirect("/");
        throw error;
    });
    const now = new Date();
    const href = (offset: number) => `/admin/trials?view=${history ? "history" : "pending"}&page=${offset + 1}`;
    return <>
        <DashboardHeader eyebrow="볼링장 관리" title="무료 체험 신청" description="담당자와 볼링장을 확인한 뒤 신청을 처리하고 관리자 초대를 발급하세요." />
        <nav className={styles.pagination} aria-label="신청 상태">
            <Link href="/admin/trials" aria-current={!history ? "page" : undefined}>검토 대기</Link>
            <Link href="/admin/trials?view=history" aria-current={history ? "page" : undefined}>처리·만료 내역</Link>
            <Link href="/admin/security">관리자 초대·승인</Link>
        </nav>
        {data.rows.length === 0 && <p>표시할 신청이 없습니다.</p>}
        <ul className={styles.cards}>
            {data.rows.map(row => {
                const center = data.centers.find(item => item.id === row.centerId);
                const inviteActive = row.invite && !row.invite.revokedAt && row.invite.expiresAt > now;
                return <li className={styles.card} key={row.id}>
                    <details><summary>{row.centerName} · {labels[row.status]}{row.duplicateCount > 1 ? " · 같은 이름 신청 있음" : ""}</summary>
                        <dl><dt>접수</dt><dd>{date(row.createdAt)}</dd>
                            <dt>연락 방법</dt><dd>{row.contactMethod === "PHONE" ? row.phone
                                : row.applicant.emailVerified ? row.applicant.email : "계정 이메일 인증 확인 필요"}</dd>
                            <dt>신청 목적</dt><dd>{row.purpose}</dd>
                            {row.matchingCenters.length > 0 && <><dt>같은 이름의 기존 볼링장</dt>
                                <dd>{row.matchingCenters.map(item => `${item.name} (${item.address})`).join(", ")}</dd></>}
                            {row.decidedAt && <><dt>처리 내역</dt><dd>{date(row.decidedAt)} · {row.reviewer?.name ?? "담당자 계정 삭제됨"} · {labels[row.status]}</dd></>}
                            {center && <><dt>연결된 볼링장</dt><dd>{center.name} · {center.address}</dd></>}
                            {row.invite && <><dt>B1 초대</dt><dd>{row.invite.revokedAt ? "취소됨" : row.invite.claimedAt ? "사용됨"
                                : inviteActive ? `미사용 · ${date(row.invite.expiresAt)} 만료` : "만료됨"}</dd></>}
                        </dl>
                        {row.status === "PENDING" && <ReviewTrial mode="review" id={row.id} centers={data.centers} hasMatch={row.matchingCenters.length > 0} />}
                        {row.status === "APPROVED" && center && row.applicant.emailVerified && <ReviewTrial mode="invite" id={row.id} inviteActive={!!inviteActive} />}
                    </details>
                </li>;
            })}
        </ul>
        <nav className={styles.pagination} aria-label="신청 목록 페이지">
            {page > 0 && <Link href={href(page - 1)}>이전 페이지</Link>}
            {data.hasNext && <Link href={href(page + 1)}>다음 페이지</Link>}
        </nav>
        <ReviewTrial mode="purge" />
    </>;
}
