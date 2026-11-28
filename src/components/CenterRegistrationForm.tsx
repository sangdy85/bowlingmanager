'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { getMyAdminAccessStatusAction, requestAdminAccessAction } from '@/app/actions/admin-access';
import { leaveCenter } from '@/app/actions/center';

type Requests = Extract<Awaited<ReturnType<typeof getMyAdminAccessStatusAction>>, { success: true }>['requests'];

const labels: Record<string, string> = {
    PENDING: '승인 대기', APPROVED: '승인됨', REJECTED: '거절됨', REVOKED: '취소됨', EXPIRED: '만료됨',
};
const date = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' });

export default function CenterRegistrationForm({ currentUserRole, signedIn }: { currentUserRole?: string; signedIn: boolean }) {
    const { update } = useSession();
    const router = useRouter();
    const [code, setCode] = useState('');
    const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
    const [requests, setRequests] = useState<Requests | null>(null);
    const [isLoading, setIsLoading] = useState(false);

    const loadRequests = async () => {
        const result = await getMyAdminAccessStatusAction();
        if (!result.success) throw new Error(result.message);
        setRequests(result.requests);
    };

    const handleJoin = async (event: React.FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setIsLoading(true);
        setStatus(null);
        try {
            const result = await requestAdminAccessAction(new FormData(event.currentTarget));
            setStatus({ type: result.success ? 'success' : 'error', message: result.message });
            if (result.success) {
                setCode('');
                setRequests(null);
            }
        } catch {
            setStatus({ type: 'error', message: '신청을 처리하지 못했습니다. 신청 상태를 확인해주세요.' });
        } finally {
            setIsLoading(false);
        }
    };

    const handleStatus = async () => {
        setIsLoading(true);
        setStatus(null);
        try {
            await loadRequests();
            await update();
            router.refresh();
        } catch {
            setStatus({ type: 'error', message: '신청 상태를 확인하지 못했습니다. 잠시 후 다시 시도해주세요.' });
        } finally {
            setIsLoading(false);
        }
    };

    const handleLeave = async () => {
        if (!confirm('지정된 모든 볼링장의 관리자 권한을 해지하시겠습니까?')) return;
        setIsLoading(true);
        setStatus(null);
        try {
            await leaveCenter();
            setRequests(null);
            await update();
            router.refresh();
            setStatus({ type: 'success', message: '지정 관리자 연결을 해지했습니다.' });
        } catch {
            setStatus({ type: 'error', message: '권한 해지 상태를 확인해주세요.' });
        } finally {
            setIsLoading(false);
        }
    };

    if (!signedIn) return <p>관리자 초대를 신청하려면 기존 회원 계정으로 로그인해주세요.</p>;
    if (currentUserRole === 'SUPER_ADMIN') return <Link href="/admin/security">관리자 초대·승인</Link>;

    return (
        <div className="flex flex-col gap-4">
            {currentUserRole === 'CENTER_ADMIN' && <p>현재 센터 관리자 계정입니다. 아래에서 연결 상태를 확인할 수 있으며, 다른 센터 연결에는 별도의 초대와 최종 승인이 필요합니다.</p>}
            <form onSubmit={handleJoin} className="flex flex-col gap-2">
                <label className="label" htmlFor="centerAdminInvite">관리자 초대 코드</label>
                <div className="flex flex-wrap gap-2">
                    <input className="input flex-1" id="centerAdminInvite" name="code" placeholder="BM2-…"
                        value={code} onChange={event => setCode(event.target.value)} required maxLength={36}
                        autoComplete="off" spellCheck={false} autoCapitalize="none" disabled={isLoading} />
                    <button type="submit" className="btn btn-primary" disabled={isLoading}>관리자 신청</button>
                </div>
                <p className="text-sm text-muted-foreground">이메일 인증을 마친 계정에 발급된 일회용 코드입니다. 최고 관리자가 승인하면 권한이 적용됩니다.</p>
            </form>
            {status && <p role="status" className={status.type === 'error' ? 'text-destructive' : 'text-primary'}>{status.message}</p>}
            <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-secondary" onClick={handleStatus} disabled={isLoading}>신청 상태 확인</button>
                {currentUserRole === 'CENTER_ADMIN' && <button type="button" className="btn btn-secondary text-destructive"
                    onClick={handleLeave} disabled={isLoading}>지정 관리자 권한 해지</button>}
            </div>
            {requests?.length === 0 && <p>신청 이력이 없습니다.</p>}
            {!!requests?.length && <ul className="space-y-2" aria-label="내 관리자 신청 이력">
                {requests.map(request => <li key={request.id}>
                    <strong>{request.center}</strong> · {labels[request.status] ?? '상태 확인 필요'} · {date.format(new Date(request.requestedAt))}
                    {request.managedCenterId && <> · <Link href={`/centers/${request.managedCenterId}`}>볼링장 관리 열기</Link></>}
                </li>)}
            </ul>}
        </div>
    );
}
