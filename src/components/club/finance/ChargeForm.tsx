'use client';

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import styles from "../club.module.css";
import { clubApi, errorMessage } from "@/lib/club-web/api";
import { type ChargeType, type ChargeView, CHARGE_TYPE_LABELS } from "@/lib/club-web/finance-types";
import { type ClubEvent, formatEventDate, todayKst } from "@/lib/club-web/event-types";

type Member = { id: string; name: string };

export default function ChargeForm({ teamId, chargeId }: { teamId: string; chargeId?: string }) {
    const router = useRouter();
    const [members, setMembers] = useState<Member[]>([]);
    const [events, setEvents] = useState<ClubEvent[]>([]);
    const [existing, setExisting] = useState<ChargeView | null>(null);
    const [type, setType] = useState<ChargeType>("MONTHLY_DUES");
    const [title, setTitle] = useState(() => `${Number(todayKst().slice(5, 7))}월 회비`);
    const [amount, setAmount] = useState("");
    const [dueDate, setDueDate] = useState("");
    const [memo, setMemo] = useState("");
    const [eventId, setEventId] = useState("");
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [publish, setPublish] = useState(true);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const [memberData, upcoming, past] = await Promise.all([
                    clubApi<{ members: Member[] }>(`/teams/${teamId}/members`),
                    clubApi<{ events: ClubEvent[] }>(`/teams/${teamId}/events?scope=UPCOMING`),
                    clubApi<{ events: ClubEvent[] }>(`/teams/${teamId}/events?scope=PAST`),
                ]);
                if (cancelled) return;
                setMembers(memberData.members);
                setEvents([...past.events.slice(0, 10).reverse(), ...upcoming.events.slice(0, 10)]);
                if (chargeId) {
                    const view = await clubApi<ChargeView>(`/teams/${teamId}/finance/charges/${chargeId}`);
                    if (cancelled) return;
                    setExisting(view);
                    setType(view.charge.type);
                    setTitle(view.charge.title);
                    setAmount(String(view.charge.amount));
                    setDueDate(view.charge.dueDate ?? "");
                    setMemo(view.charge.memo ?? "");
                    setEventId(view.charge.eventId ?? "");
                    setSelected(new Set((view.targets ?? []).map((target) => target.memberId).filter((id): id is string => Boolean(id))));
                } else {
                    setSelected(new Set(memberData.members.map((member) => member.id)));
                }
            } catch (err) {
                if (!cancelled) setError(errorMessage(err));
            } finally {
                if (!cancelled) setLoading(false);
            }
        })();
        return () => { cancelled = true; };
    }, [teamId, chargeId]);

    const editing = Boolean(existing);
    const locked = existing ? existing.charge.status !== "DRAFT" || (existing.targets ?? []).some((target) => target.status !== "UNPAID") : false;
    const allSelected = useMemo(() => members.length > 0 && members.every((member) => selected.has(member.id)), [members, selected]);

    const toggle = (id: string) => setSelected((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id); else next.add(id);
        return next;
    });

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        setError(null);
        const parsedAmount = Number(amount.replace(/[^0-9]/g, ""));
        if (!Number.isInteger(parsedAmount) || parsedAmount < 1) { setError("금액을 확인해주세요."); return; }
        if (type === "EVENT_FEE" && !eventId) { setError("일정을 선택해주세요."); return; }
        if (type !== "EVENT_FEE" && selected.size === 0) { setError("납부 대상을 1명 이상 선택해주세요."); return; }
        setSaving(true);
        try {
            let id = chargeId;
            if (existing && chargeId) {
                const body: Record<string, unknown> = { title, dueDate: dueDate || null, memo: memo || null };
                if (!locked) {
                    if (parsedAmount !== existing.charge.amount) body.amount = parsedAmount;
                    if (type !== "EVENT_FEE") body.targetMemberIds = [...selected];
                }
                await clubApi(`/teams/${teamId}/finance/charges/${chargeId}`, { method: "PATCH", body });
            } else {
                const created = await clubApi<ChargeView>(`/teams/${teamId}/finance/charges`, {
                    method: "POST",
                    body: {
                        type, title, amount: parsedAmount, dueDate: dueDate || null, memo: memo || null,
                        ...(type === "EVENT_FEE" ? { eventId } : { targetMemberIds: [...selected] }),
                    },
                });
                id = created.charge.id;
                if (publish) await clubApi(`/teams/${teamId}/finance/charges/${id}`, { method: "PATCH", body: { status: "OPEN" } });
            }
            router.push(`/team/${teamId}/finance/${id}`);
            router.refresh();
        } catch (err) {
            setError(errorMessage(err));
            setSaving(false);
        }
    };

    if (loading) return <div className={styles.empty}>불러오는 중…</div>;

    return (
        <form className={`${styles.card} ${styles.form}`} onSubmit={submit}>
            {error && <div className={styles.error}>{error}</div>}
            <div className={styles.field}>
                <label htmlFor="charge-type">종류</label>
                <select id="charge-type" className={styles.input} value={type} disabled={editing}
                    onChange={(e) => setType(e.target.value as ChargeType)}>
                    {(Object.keys(CHARGE_TYPE_LABELS) as ChargeType[]).map((key) => <option key={key} value={key}>{CHARGE_TYPE_LABELS[key]}</option>)}
                </select>
            </div>
            <div className={styles.field}>
                <label htmlFor="charge-title">제목</label>
                <input id="charge-title" className={styles.input} value={title} maxLength={80} required onChange={(e) => setTitle(e.target.value)} />
            </div>
            <div className={styles.grid2}>
                <div className={styles.field}>
                    <label htmlFor="charge-amount">1인 금액 (원)</label>
                    <input id="charge-amount" className={styles.input} inputMode="numeric" value={amount} required disabled={locked}
                        placeholder="30000" onChange={(e) => setAmount(e.target.value)} />
                </div>
                <div className={styles.field}>
                    <label htmlFor="charge-due">납부 기한</label>
                    <input id="charge-due" type="date" className={styles.input} value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
                </div>
            </div>
            <div className={styles.field}>
                <label htmlFor="charge-memo">메모 (선택)</label>
                <textarea id="charge-memo" className={styles.input} rows={3} value={memo} maxLength={500} onChange={(e) => setMemo(e.target.value)} />
            </div>
            {type === "EVENT_FEE" ? (
                <div className={styles.field}>
                    <label htmlFor="charge-event">일정</label>
                    <select id="charge-event" className={styles.input} value={eventId} disabled={editing} onChange={(e) => setEventId(e.target.value)}>
                        <option value="">일정을 선택하세요</option>
                        {events.map((item) => <option key={item.id} value={item.id}>{formatEventDate(item.date, item.time)} · {item.title}</option>)}
                    </select>
                    <span className={`${styles.muted} ${styles.small}`}>현재 참석자와 게스트로 납부 대상이 만들어지고, 이후 참석이 바뀌어도 자동으로 바뀌지 않아요.</span>
                </div>
            ) : (
                <div className={styles.field}>
                    <div className={styles.spread}>
                        <span className={styles.fieldLabel}>납부 대상 ({selected.size}명)</span>
                        <button type="button" className={styles.button} disabled={locked}
                            onClick={() => setSelected(allSelected ? new Set() : new Set(members.map((member) => member.id)))}>
                            {allSelected ? "전체 해제" : "전체 선택"}
                        </button>
                    </div>
                    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(7.5rem, 1fr))", gap: "0.35rem" }}>
                        {members.map((member) => (
                            <label key={member.id} className={styles.toggle} style={{ padding: "0.5rem 0.65rem" }}>
                                <span>{member.name}</span>
                                <input type="checkbox" checked={selected.has(member.id)} disabled={locked} onChange={() => toggle(member.id)} />
                            </label>
                        ))}
                    </div>
                </div>
            )}
            {locked && <div className={styles.notice}>공개됐거나 납부 기록이 있어 금액과 대상은 바꿀 수 없어요.</div>}
            {!editing && (
                <label className={styles.toggle}>
                    <span><strong>바로 회원에게 공개</strong><br /><span className={styles.muted}>끄면 초안으로 저장돼 운영진만 볼 수 있어요.</span></span>
                    <input type="checkbox" checked={publish} onChange={(e) => setPublish(e.target.checked)} />
                </label>
            )}
            <div className={styles.row}>
                <button type="button" className={styles.button} onClick={() => router.back()}>취소</button>
                <button type="submit" className={`${styles.button} ${styles.buttonPrimary}`} style={{ flex: 1 }} disabled={saving}>
                    {saving ? "저장 중…" : editing ? "저장" : publish ? "만들고 공개" : "초안 저장"}
                </button>
            </div>
        </form>
    );
}
