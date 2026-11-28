"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { decideAdminAccessAction, issueAdminInviteAction, revokeAdminInviteAction } from "@/app/actions/admin-access";
import styles from "./AdminSecurityConsole.module.css";

type Row = { id: string; center: string; applicant: string; expiresAt: string };
type Props = { centers: { id: string; name: string }[]; requests: Row[]; invites: (Row & { status: string; issuedAt: string })[]; events: { id: string; action: string; at: string }[] };
const date = (iso: string) => new Intl.DateTimeFormat("ko-KR", { timeZone: "Asia/Seoul", dateStyle: "short", timeStyle: "short" }).format(new Date(iso));

export default function AdminSecurityConsole({ centers, requests, invites, events }: Props) {
    const router = useRouter();
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState("");
    const [issued, setIssued] = useState<{ code: string; expiresAt: string } | null>(null);
    async function issue(event: React.FormEvent<HTMLFormElement>) {
        event.preventDefault(); setBusy(true); setMessage(""); setIssued(null);
        try {
            const result = await issueAdminInviteAction(new FormData(event.currentTarget));
            if (result.success) { setIssued({ code: result.code, expiresAt: result.expiresAt }); router.refresh(); }
            else setMessage(result.message);
        } catch { setMessage("처리하지 못했습니다. 다시 확인해주세요."); }
        finally { setBusy(false); }
    }
    async function decision(id: string, value: string) {
        setBusy(true); setMessage(""); const data = new FormData(); data.set("requestId", id); data.set("decision", value);
        try { const result = await decideAdminAccessAction(data); setMessage(result.success ? "요청을 처리했습니다. 대상 계정은 새로 로그인하거나 세션을 갱신해주세요." : result.message); router.refresh(); }
        catch { setMessage("요청을 처리하지 못했습니다."); } finally { setBusy(false); }
    }
    async function revoke(id: string) {
        setBusy(true); setMessage(""); const data = new FormData(); data.set("inviteId", id);
        try { const result = await revokeAdminInviteAction(data); setMessage(result.success ? "초대를 회수했습니다. 이미 승인된 관리자 권한은 유지됩니다." : result.message); router.refresh(); }
        catch { setMessage("초대를 회수하지 못했습니다."); } finally { setBusy(false); }
    }
    return <div className={styles.console}>
        <section className={styles.panel} aria-labelledby="invite-issue"><h2 id="invite-issue">초대 발급·재발급</h2>
            <p>이메일 인증을 마친 계정만 초대할 수 있습니다. 같은 센터·계정으로 재발급하면 이전 초대와 미승인 요청은 취소됩니다.</p>
            <form onSubmit={issue} className={styles.form}>
                <label>볼링장<select name="centerId" required disabled={busy || !centers.length}>{centers.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                <label>가입한 이메일<input name="email" type="email" required maxLength={254} autoComplete="off" disabled={busy} /></label>
                <button className="btn btn-primary" disabled={busy || !centers.length}>일회용 초대 발급</button>
            </form>
            {issued && <div className={styles.notice}><strong>이 화면에서만 확인할 수 있는 초대 코드</strong><code className={styles.code}>{issued.code}</code><p>유효 기한: {date(issued.expiresAt)} (한국 시간). 해당 계정에 직접 전달해주세요. 코드를 입력한 뒤에도 별도 승인이 필요합니다.</p><button className="btn btn-secondary" onClick={() => setIssued(null)}>코드 숨기기</button></div>}
        </section>
        {message && <p className={styles.notice} role="status">{message}</p>}
        <section className={styles.panel} aria-labelledby="pending-requests"><h2 id="pending-requests">승인 대기</h2>
            {!requests.length && <p>유효한 대기 요청이 없습니다.</p>}
            {requests.map(r => <div className={styles.row} key={r.id}><div><strong>{r.applicant} · {r.center}</strong><p>{date(r.expiresAt)}까지 승인 가능</p></div><div className={styles.buttons}><button className="btn btn-primary" disabled={busy} onClick={() => decision(r.id, "APPROVE")}>관리자 연결 승인</button><button className="btn btn-secondary" disabled={busy} onClick={() => decision(r.id, "REJECT")}>거절</button></div></div>)}
        </section>
        <section className={styles.panel} aria-labelledby="valid-invites"><h2 id="valid-invites">최근 초대 발급 이력</h2>
            {!invites.length && <p>발급한 초대가 없습니다.</p>}
            {invites.map(r => <div className={styles.row} key={r.id}><div><strong>{r.applicant} · {r.center}</strong>
                <p>{r.status} · {date(r.issuedAt)} 발급 · {date(r.expiresAt)} 만료</p></div>
                {r.status === "미사용" && <button className="btn btn-secondary" disabled={busy} onClick={() => revoke(r.id)}>초대 회수</button>}
            </div>)}
        </section>
        <section className={styles.panel} aria-labelledby="security-events"><h2 id="security-events">최근 보안 처리 기록</h2><p>최근 90일 중 최대 50건입니다. 원문 코드·이메일·IP·비밀번호는 기록하지 않습니다.</p>
            {!events.length && <p>기록이 없습니다.</p>}
            <ul>{events.map(e => <li key={e.id}>{date(e.at)} · {e.action}</li>)}</ul>
        </section>
    </div>;
}
