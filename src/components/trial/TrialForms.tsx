"use client";

import { useActionState, useEffect, useState } from "react";
import Link from "next/link";
import { removeBowlingTrialAction, reviewBowlingTrialAction, submitBowlingTrialAction } from "@/app/actions/bowling-trial";
import { trackAnalyticsEvent } from "@/lib/analytics-events";
import styles from "./Trial.module.css";

export function TrialForm() {
    const [state, action, pending] = useActionState(submitBowlingTrialAction, {});
    const [phone, setPhone] = useState(false);
    useEffect(() => {
        if (state.success) { setPhone(false); trackAnalyticsEvent("trial_application_complete"); }
    }, [state]);
    return <form action={action} className={styles.form} onFocus={() => trackAnalyticsEvent("trial_application_start")}>
        <label>볼링장 이름<input name="centerName" className="input" minLength={2} maxLength={100} required /></label>
        <label>연락 방법<select name="contactMethod" className="input" value={phone ? "PHONE" : "ACCOUNT_EMAIL"} onChange={event => setPhone(event.target.value === "PHONE")}>
            <option value="ACCOUNT_EMAIL">인증된 계정 이메일</option><option value="PHONE">전화</option>
        </select></label>
        {phone && <label>전화번호<input name="phone" type="tel" autoComplete="tel" className="input" minLength={8} maxLength={25} required /></label>}
        <label>신청 목적 또는 운영 방식<textarea name="purpose" className="input" rows={4} minLength={10} maxLength={600}
            placeholder="예: 상주리그 참가자와 점수 관리를 한곳에서 운영하려고 합니다." required /></label>
        <p>신청 검토와 연락에 필요한 정보만 입력해주세요. 계좌번호·참가자 정보·점수는 입력하지 마세요.</p>
        <label className={styles.checkbox}><input type="checkbox" name="privacyConsent" value="accepted" required />
            <span>체험 검토와 연락을 위한 개인정보 수집·이용에 동의합니다. <Link href="/privacy#bowling-trial">항목과 삭제 방법</Link></span></label>
        <div hidden aria-hidden="true"><input name="website" tabIndex={-1} autoComplete="off" /></div>
        {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
        <button className="btn btn-primary" disabled={pending}>{pending ? "접수 중…" : "무료 체험 신청"}</button>
    </form>;
}

export function RemoveTrial({ id }: { id: string }) {
    const [state, action, pending] = useActionState(removeBowlingTrialAction, {});
    return <details><summary>신청 기록 삭제</summary>
        <p>신청을 삭제하면 체험 검토가 중단됩니다. 이미 발급된 관리자 초대는 별도 절차로 관리됩니다.</p>
        <form action={action}><input type="hidden" name="id" value={id} />
            <button className="btn btn-secondary" disabled={pending}>신청 기록 삭제</button>
            {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
        </form>
    </details>;
}

export function ReviewTrial({ id, mode, centers = [], hasMatch = false, inviteActive = false }: {
    id?: string; mode: "review" | "invite" | "purge";
    centers?: { id: string; name: string; address: string }[]; hasMatch?: boolean; inviteActive?: boolean;
}) {
    const [state, action, pending] = useActionState(reviewBowlingTrialAction, {});
    const [decision, setDecision] = useState("APPROVE_EXISTING");
    return <form action={action} className={styles.form}>
        {id && <input type="hidden" name="id" value={id} />}
        {mode === "review" && <>
            <label>처리 유형<select name="decision" className="input" value={decision} onChange={event => setDecision(event.target.value)}>
                <option value="APPROVE_EXISTING">승인 · 기존 볼링장 연결</option>
                <option value="APPROVE_NEW" disabled={hasMatch}>승인 · 새 볼링장 생성</option>
                <option value="REJECT">거절</option>
            </select></label>
            {decision === "APPROVE_EXISTING" && <label>연결할 볼링장<select name="centerId" className="input" defaultValue="" required>
                <option value="" disabled>볼링장을 선택하세요</option>
                {centers.map(center => <option key={center.id} value={center.id}>{center.name} · {center.address}</option>)}
            </select></label>}
            {decision === "APPROVE_NEW" && <label>확인한 볼링장 주소<input name="address" className="input" minLength={5} maxLength={200} required /></label>}
            {decision !== "REJECT" && <label className={styles.checkbox}><input type="checkbox" name="verifiedCenter" value="yes" required />
                <span>볼링장과 신청자의 담당자 관계를 확인했습니다.</span></label>}
        </>}
        {mode !== "review" && <input type="hidden" name="decision" value={mode === "invite" ? "ISSUE" : "PURGE"} />}
        {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
        {state.code && <p>신청자 본인에게 전달할 일회용 초대코드 <code className={styles.code}>{state.code}</code></p>}
        {(!state.success || mode === "purge") && !(mode === "invite" && inviteActive) && <button className="btn btn-secondary" disabled={pending}>
            {pending ? "처리 중…" : mode === "invite" ? "B1 관리자 초대 발급" : mode === "purge" ? "보유 기한 경과 신청 삭제" : "선택한 상태로 처리"}
        </button>}
    </form>;
}
