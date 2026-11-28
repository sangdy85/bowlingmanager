import Link from "next/link";
import type { Metadata } from "next";
import { auth } from "@/auth";
import { myBowlingTrials, trialApplicant } from "@/lib/bowling-trial";
import { RemoveTrial, TrialForm } from "@/components/trial/TrialForms";
import publicStyles from "@/components/public/Public.module.css";
import styles from "@/components/trial/Trial.module.css";
import { ADMIN_REGISTRATION_PATH } from "@/lib/admin-registration-navigation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "무료 체험 신청 | 볼링매니저", robots: { index: false, follow: false } };
const labels: Record<string, string> = { PENDING: "검토 대기", APPROVED: "체험 승인", REJECTED: "거절", EXPIRED: "검토 기한 만료" };
const date = (value: Date) => new Intl.DateTimeFormat("ko-KR", { dateStyle: "medium", timeZone: "Asia/Seoul" }).format(value);

export default async function TrialApplyPage() {
    const session = await auth();
    const id = await trialApplicant(session?.user?.id);
    const rows = id ? await myBowlingTrials(id) : [];
    const now = new Date();
    return <article className={`${publicStyles.surface} ${publicStyles.article}`}>
        <h1>볼링장 무료 체험 신청</h1>
        {!id ? <p>{session?.user?.id ? "이메일 인증을 마친 일반 회원 또는 센터 관리자 계정이 필요합니다."
            : <><Link href="/login">로그인</Link> 또는 <Link href="/register">회원가입</Link> 후 신청해주세요.</>}</p> : <>
            <TrialForm />
            <h2>내 신청 상태</h2>
            {rows.length === 0 ? <p>접수된 신청이 없습니다.</p> : <ul className={styles.cards}>
                {rows.map(row => <li key={row.id} className={styles.card}>
                    <strong>{row.centerName}</strong> · {labels[row.status]} · {date(row.createdAt)}
                    {row.status === "PENDING" && <p>{date(row.reviewBy)}까지 검토 예정입니다.</p>}
                    {row.status === "APPROVED" && <p>{row.invite?.revokedAt ? "초대가 취소되었습니다. 운영자에게 문의해주세요."
                        : row.invite && row.invite.expiresAt <= now ? "초대가 만료되었습니다. 운영자에게 새 초대를 요청하세요."
                        : row.invite?.claimedAt ? "초대가 사용되었습니다. 관리자 연결 상태를 확인하세요."
                        : row.invite ? "운영자가 전달한 초대코드로 관리자 연결을 신청하세요." : "운영자가 초대를 발급하면 연락드립니다."}{" "}
                        <Link href={ADMIN_REGISTRATION_PATH}>관리자 연결 확인</Link></p>}
                    {row.status === "REJECTED" && <p>검토가 종료되었습니다. 필요한 경우 운영자에게 문의해주세요.</p>}
                    {row.status === "EXPIRED" && <p>계속 체험을 원하시면 다시 신청해주세요.</p>}
                    <RemoveTrial id={row.id} />
                </li>)}
            </ul>}
        </>}
        <p><Link href="/trial">체험 안내로 돌아가기</Link></p>
    </article>;
}
