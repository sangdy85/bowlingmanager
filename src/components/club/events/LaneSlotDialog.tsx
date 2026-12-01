'use client';

import { useMemo, useState } from "react";
import styles from "../club.module.css";

const LANES = 24;
const SEATS = 6;

type Slot = { laneNumber: number; position: number };

export default function LaneSlotDialog({ initial, participantCount, onClose, onSave }: {
    initial: Slot[];
    participantCount: number;
    onClose: () => void;
    onSave: (slots: Slot[]) => Promise<void>;
}) {
    const [selected, setSelected] = useState<Set<string>>(() => new Set(initial.map((slot) => `${slot.laneNumber}:${slot.position}`)));
    const [from, setFrom] = useState(() => String(initial[0]?.laneNumber ?? 1));
    const [to, setTo] = useState(() => String(initial.at(-1)?.laneNumber ?? 2));
    const [perLane, setPerLane] = useState("4");
    const [saving, setSaving] = useState(false);

    const slots = useMemo(() => [...selected].map((key) => {
        const [laneNumber, position] = key.split(":").map(Number);
        return { laneNumber, position };
    }).sort((a, b) => a.laneNumber - b.laneNumber || a.position - b.position), [selected]);

    const toggle = (key: string) => setSelected((prev) => {
        const next = new Set(prev);
        if (next.has(key)) next.delete(key); else next.add(key);
        return next;
    });

    const applyQuickFill = () => {
        const start = Math.max(1, Math.min(LANES, Number(from) || 1));
        const end = Math.max(start, Math.min(LANES, Number(to) || start));
        const seats = Math.max(1, Math.min(SEATS, Number(perLane) || 1));
        const next = new Set<string>();
        for (let lane = start; lane <= end; lane += 1) {
            for (let position = 1; position <= seats; position += 1) next.add(`${lane}:${position}`);
        }
        setSelected(next);
    };

    const lanesToShow = useMemo(() => {
        const used = slots.map((slot) => slot.laneNumber);
        const max = Math.max(8, ...used, Number(to) || 0);
        return Array.from({ length: Math.min(LANES, max) }, (_, index) => index + 1);
    }, [slots, to]);

    const match = slots.length === participantCount;

    return (
        <div className={styles.dialogBackdrop} role="dialog" aria-modal="true" aria-labelledby="lane-slot-title" onClick={onClose}>
            <div className={styles.dialog} onClick={(e) => e.stopPropagation()}>
                <div className={styles.spread} style={{ marginBottom: "0.75rem" }}>
                    <h2 id="lane-slot-title" className={styles.cardTitle} style={{ margin: 0 }}>레인 좌석 설정</h2>
                    <button type="button" className={styles.button} onClick={onClose} aria-label="닫기">✕</button>
                </div>
                <div className={styles.card} style={{ marginBottom: "0.75rem" }}>
                    <p className={styles.fieldLabel} style={{ margin: "0 0 0.5rem" }}>빠르게 채우기</p>
                    <div className={styles.row}>
                        <input className={styles.input} style={{ width: "4.5rem" }} inputMode="numeric" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="시작 레인" />
                        <span>~</span>
                        <input className={styles.input} style={{ width: "4.5rem" }} inputMode="numeric" value={to} onChange={(e) => setTo(e.target.value)} aria-label="끝 레인" />
                        <span>번 레인, 레인당</span>
                        <input className={styles.input} style={{ width: "4rem" }} inputMode="numeric" value={perLane} onChange={(e) => setPerLane(e.target.value)} aria-label="레인당 인원" />
                        <span>명</span>
                        <button type="button" className={`${styles.button} ${styles.buttonNavy}`} onClick={applyQuickFill}>적용</button>
                    </div>
                </div>
                <div className={styles.spread} style={{ marginBottom: "0.5rem" }}>
                    <span className={match ? styles.muted : ""} style={match ? undefined : { color: "var(--destructive)", fontWeight: 700 }}>
                        선택 {slots.length}석 / 참가 {participantCount}명
                    </span>
                    <button type="button" className={styles.button} onClick={() => setSelected(new Set())}>전체 해제</button>
                </div>
                <div className={styles.laneGrid}>
                    {lanesToShow.map((lane) => {
                        const count = Array.from({ length: SEATS }, (_, i) => selected.has(`${lane}:${i + 1}`)).filter(Boolean).length;
                        return (
                            <div key={lane} className={styles.laneCard} data-selected={count > 0}>
                                <div className={styles.laneHead}><span>{lane}번</span><span className={styles.muted}>{count}석</span></div>
                                <div className={styles.seats}>
                                    {Array.from({ length: SEATS }, (_, i) => {
                                        const key = `${lane}:${i + 1}`;
                                        return (
                                            <button key={key} type="button" className={styles.seat} aria-pressed={selected.has(key)}
                                                aria-label={`${lane}번 레인 ${i + 1}번 좌석`} onClick={() => toggle(key)}>
                                                {i + 1}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        );
                    })}
                </div>
                {lanesToShow.length < LANES && (
                    <button type="button" className={styles.button} style={{ marginTop: "0.5rem" }} onClick={() => setTo(String(LANES))}>24번 레인까지 보기</button>
                )}
                <div className={styles.row} style={{ marginTop: "1rem" }}>
                    <button type="button" className={styles.button} onClick={onClose}>취소</button>
                    <button type="button" className={`${styles.button} ${styles.buttonPrimary}`} style={{ flex: 1 }} disabled={saving}
                        onClick={async () => { setSaving(true); try { await onSave(slots); } finally { setSaving(false); } }}>
                        {saving ? "저장 중…" : `${slots.length}석 저장`}
                    </button>
                </div>
            </div>
        </div>
    );
}
