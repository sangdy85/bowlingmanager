'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import controls from './CenterControls.module.css';
import { updateChampTournamentInfo } from '@/app/actions/tournament-center';

interface ChampRoundSummary {
    roundNumber: number;
    locked: boolean;
}

interface ChampTournamentEditorProps {
    tournament: {
        id: string;
        name: string;
        description?: string | null;
        startDate: string;
        endDate: string;
        leagueTime?: string | null;
        maxParticipants: number;
        settings?: string | null;
    };
    rounds: ChampRoundSummary[];
    hasScores: boolean;
}

// YYYY-MM-DD of an ISO timestamp in Korean time, for <input type="date">.
function kstDateInput(iso: string | null | undefined) {
    if (!iso) return '';
    const date = new Date(iso);
    if (isNaN(date.getTime())) return '';
    return new Date(date.getTime() + 9 * 60 * 60000).toISOString().slice(0, 10);
}

const field = 'input input-bordered w-full';

export default function ChampTournamentEditor({ tournament, rounds, hasScores }: ChampTournamentEditorProps) {
    const router = useRouter();
    const [open, setOpen] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    let s: any = {};
    try { s = tournament.settings ? JSON.parse(tournament.settings) : {}; } catch { s = {}; }

    const currentRoundCount = rounds.length;
    const minRoundCount = Math.max(1, ...rounds.filter(r => r.locked).map(r => r.roundNumber));
    const [roundCount, setRoundCount] = useState(currentRoundCount || 1);

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setError('');
        const formData = new FormData(e.currentTarget);
        const nextCount = Number(formData.get('roundCount'));
        if (nextCount < currentRoundCount) {
            const removed = Array.from({ length: currentRoundCount - nextCount }, (_, i) => `${nextCount + i + 1}회차`).join(', ');
            if (!confirm(`${removed}를 삭제합니다. 계속할까요?`)) return;
        }
        setSaving(true);
        try {
            const res = await updateChampTournamentInfo(tournament.id, formData);
            if (!res.success) {
                setError(res.message || '저장하지 못했습니다.');
                return;
            }
            const notes = [
                res.addedRounds ? `${res.addedRounds}개 회차 추가` : '',
                res.removedRounds ? `${res.removedRounds}개 회차 삭제` : '',
            ].filter(Boolean).join(', ');
            alert(`대회 정보가 수정되었습니다.${notes ? ` (${notes})` : ''}${res.addedRounds ? '\n추가된 회차의 일정은 각 회차 관리 화면에서 설정해 주세요.' : ''}`);
            setOpen(false);
            router.refresh();
        } catch (err: any) {
            setError(err?.message || '저장하지 못했습니다.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            <button type="button" className="btn btn-primary" onClick={() => { setRoundCount(currentRoundCount || 1); setError(''); setOpen(true); }}>
                ✏️ 대회 정보 수정
            </button>

            {open && (
                <div className={controls.overlay}>
                    <div className={controls.dialog} role="dialog" aria-modal="true" aria-label="챔프전 대회 정보 수정">
                        <div className="flex justify-between items-center mb-6">
                            <h3>✏️ 챔프전 대회 정보 수정</h3>
                            <button type="button" onClick={() => setOpen(false)} aria-label="닫기">&times;</button>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-4">
                            <div className="space-y-2">
                                <label htmlFor="champ-name">대회 명칭</label>
                                <input id="champ-name" name="name" type="text" defaultValue={tournament.name} className={field} required />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label htmlFor="champ-start">시작 일자</label>
                                    <input id="champ-start" name="startDate" type="date" defaultValue={kstDateInput(tournament.startDate)} className={field} required />
                                </div>
                                <div className="space-y-2">
                                    <label htmlFor="champ-end">종료 일자</label>
                                    <input id="champ-end" name="endDate" type="date" defaultValue={kstDateInput(tournament.endDate)} className={field} required />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label htmlFor="champ-rounds">경기 회차 수 (현재 {currentRoundCount}회차)</label>
                                <input
                                    id="champ-rounds"
                                    name="roundCount"
                                    type="number"
                                    min={minRoundCount}
                                    max={100}
                                    value={roundCount}
                                    onChange={(e) => setRoundCount(parseInt(e.target.value) || 0)}
                                    className={field}
                                    required
                                />
                                <p className="text-xs text-secondary-foreground">
                                    늘리면 뒤에 새 회차가 추가되고, 줄이면 뒤쪽 회차가 삭제됩니다.
                                    {minRoundCount > 1 && ` 참가자나 점수 기록이 있는 ${minRoundCount}회차까지는 지울 수 없습니다.`}
                                </p>
                                {roundCount > currentRoundCount && (
                                    <p className="text-xs" style={{ color: '#1d4ed8', fontWeight: 700 }}>
                                        {currentRoundCount + 1}~{roundCount}회차가 추가됩니다. 일정은 각 회차 관리에서 설정해 주세요.
                                    </p>
                                )}
                                {roundCount < currentRoundCount && roundCount >= minRoundCount && (
                                    <p className="text-xs" style={{ color: '#b91c1c', fontWeight: 700 }}>
                                        {roundCount + 1}~{currentRoundCount}회차가 삭제됩니다.
                                    </p>
                                )}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label htmlFor="champ-datetext">일시 (텍스트)</label>
                                    <input id="champ-datetext" name="startDateText" type="text" defaultValue={s.startDateText || ''} className={field} placeholder="예: 매주 수요일 오전 10시" />
                                </div>
                                <div className="space-y-2">
                                    <label htmlFor="champ-time">대회 시간 (공통 시작 시간)</label>
                                    <input id="champ-time" name="leagueTime" type="time" defaultValue={tournament.leagueTime || ''} className={field} />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label htmlFor="champ-games">경기 방식 (게임 수)</label>
                                    <select id="champ-games" name="gameCount" defaultValue={s.gameCount || 3} className={field} disabled={hasScores}>
                                        {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}게임</option>)}
                                    </select>
                                    {hasScores && (
                                        <>
                                            <input type="hidden" name="gameCount" value={s.gameCount || 3} />
                                            <p className="text-xs text-secondary-foreground">점수가 입력된 회차가 있어 게임 수는 바꿀 수 없습니다.</p>
                                        </>
                                    )}
                                </div>
                                <div className="space-y-2">
                                    <label htmlFor="champ-max">참가 인원 (최대 정원)</label>
                                    <input id="champ-max" name="maxParticipants" type="number" min={1} defaultValue={tournament.maxParticipants || ''} className={field} required />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label htmlFor="champ-target">참가 대상</label>
                                    <input id="champ-target" name="target" type="text" defaultValue={s.target || ''} className={field} />
                                </div>
                                <div className="space-y-2">
                                    <label htmlFor="champ-fee">참가비</label>
                                    <input id="champ-fee" name="entryFeeText" type="text" defaultValue={s.entryFeeText || ''} className={field} />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label htmlFor="champ-bank">입금계좌</label>
                                <input id="champ-bank" name="bankAccount" type="text" defaultValue={s.bankAccount || ''} className={field} />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label htmlFor="champ-handi">핸디 적용 안내</label>
                                    <input id="champ-handi" name="handicapInfo" type="text" defaultValue={s.handicapInfo || ''} className={field} />
                                </div>
                                <div className="space-y-2">
                                    <label htmlFor="champ-minus">마이너스 핸디 안내</label>
                                    <input id="champ-minus" name="minusHandicapInfo" type="text" defaultValue={s.minusHandicapInfo || ''} className={field} />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label htmlFor="champ-pattern">대회 패턴</label>
                                <input id="champ-pattern" name="pattern" type="text" defaultValue={s.pattern || ''} className={field} />
                            </div>

                            <div className="space-y-2">
                                <label htmlFor="champ-gf">왕중왕전 진행 여부</label>
                                <select id="champ-gf" name="hasGrandFinale" defaultValue={s.hasGrandFinale || 'NONE'} className={field}>
                                    <option value="NONE">없음</option>
                                    <option value="CUMULATIVE">있음 (포인트 누적)</option>
                                    <option value="WINNERS">있음 (입상자 선정)</option>
                                </select>
                            </div>

                            <div className="space-y-2">
                                <label htmlFor="champ-desc">대회 상세 설명</label>
                                <textarea id="champ-desc" name="description" defaultValue={tournament.description || ''} className={`${field} min-h-[150px] p-4`} />
                            </div>

                            {error && (
                                <p role="alert" style={{ color: '#b91c1c', fontWeight: 700 }}>{error}</p>
                            )}

                            <div className="flex gap-4">
                                <button type="button" className="flex-1" onClick={() => setOpen(false)} disabled={saving}>취소</button>
                                <button type="submit" className="flex-1" disabled={saving} style={{ background: '#2563eb', color: '#fff', borderColor: '#2563eb', fontWeight: 800 }}>
                                    {saving ? '저장 중...' : '수정 완료'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </>
    );
}
