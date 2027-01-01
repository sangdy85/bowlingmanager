'use client';

import { useState, type ReactNode } from "react";
import styles from "./club.module.css";

/** Bottom sheet on phones, centered dialog on wider screens. */
export function Modal({ title, onClose, children, footer }: {
    title: string; onClose: () => void; children: ReactNode; footer?: ReactNode;
}) {
    return (
        <div className={styles.dialogBackdrop} role="dialog" aria-modal="true" aria-label={title} onClick={onClose}>
            <div className={styles.dialog} onClick={(e) => e.stopPropagation()}>
                <div className={styles.spread} style={{ marginBottom: "0.75rem" }}>
                    <h2 className={styles.cardTitle} style={{ margin: 0 }}>{title}</h2>
                    <button type="button" className={styles.button} onClick={onClose} aria-label="닫기">✕</button>
                </div>
                <div className={styles.stack}>{children}</div>
                {footer && <div className={styles.row} style={{ marginTop: "1rem", justifyContent: "flex-end" }}>{footer}</div>}
            </div>
        </div>
    );
}

export type ConfirmRequest = {
    title: string;
    description: string;
    /** Extra warning lines shown in red. */
    warnings?: string[];
    /** When set, the user must type this text (the event title) before confirming. */
    typeToConfirm?: string;
    confirmLabel?: string;
    danger?: boolean;
    onConfirm: () => Promise<unknown> | void;
};

/** Confirmation dialog, optionally requiring the event title to be typed for destructive steps. */
export function ConfirmDialog({ request, onClose }: { request: ConfirmRequest; onClose: () => void }) {
    const [typed, setTyped] = useState("");
    const [busy, setBusy] = useState(false);
    const ready = !request.typeToConfirm || typed === request.typeToConfirm;
    return (
        <Modal title={request.title} onClose={onClose} footer={(
            <>
                <button type="button" className={styles.button} onClick={onClose}>취소</button>
                <button type="button" disabled={!ready || busy}
                    className={`${styles.button} ${request.danger ? styles.buttonDanger : styles.buttonPrimary}`}
                    onClick={async () => {
                        setBusy(true);
                        try { await request.onConfirm(); } finally { setBusy(false); onClose(); }
                    }}>
                    {busy ? "처리 중…" : request.confirmLabel ?? "확인"}
                </button>
            </>
        )}>
            <p style={{ margin: 0 }}>{request.description}</p>
            {request.warnings?.filter(Boolean).map((line) => (
                <p key={line} style={{ margin: 0, color: "var(--destructive)", fontWeight: 800 }}>{line}</p>
            ))}
            {request.typeToConfirm && (
                <div className={styles.field}>
                    <label htmlFor="confirm-title">확인하려면 제목 “{request.typeToConfirm}”을 입력하세요.</label>
                    <input id="confirm-title" className={styles.input} value={typed} autoComplete="off"
                        onChange={(e) => setTyped(e.target.value)} />
                </div>
            )}
        </Modal>
    );
}
