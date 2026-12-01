'use client';

import { useEffect, useState } from "react";
import styles from "@/components/club/club.module.css";
import { errorMessage } from "@/lib/club-web/api";
import { disablePush, enablePush, getPushState, type PushState } from "@/lib/club-web/web-push";

const DESCRIPTIONS: Record<PushState, string> = {
    unsupported: "이 브라우저는 푸시 알림을 지원하지 않아요. 알림은 이 화면에서 확인할 수 있어요.",
    "needs-install": "아이폰은 홈 화면에 추가한 볼링매니저에서만 알림을 받을 수 있어요. Safari 공유 버튼 → 홈 화면에 추가 후, 홈 화면 아이콘으로 열어서 알림을 켜주세요.",
    "not-configured": "푸시 알림을 준비 중이에요. 알림은 이 화면에서 확인할 수 있어요.",
    denied: "알림이 차단되어 있어요. 기기 설정에서 볼링매니저(또는 브라우저)의 알림을 허용해주세요.",
    off: "참석 투표 마감, 레인 추첨 시작, 회비 안내를 이 기기로 받아보세요.",
    on: "이 기기에서 알림을 받고 있어요.",
};

/** `compact` shows the card only when push can be switched on right now (used on the team home). */
export default function PushToggleCard({ compact = false }: { compact?: boolean }) {
    const [state, setState] = useState<PushState | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        getPushState().then(setState).catch(() => setState("unsupported"));
    }, []);

    if (state === null) return null;
    if (compact && state !== "off") return null;

    const toggle = async () => {
        setBusy(true);
        setError(null);
        try {
            if (state === "on") {
                await disablePush();
                setState("off");
            } else {
                setState(await enablePush());
            }
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <section className={styles.card} aria-labelledby="push-toggle" style={compact ? { marginBottom: "1rem" } : undefined}>
            <div className={styles.spread}>
                <h2 id="push-toggle" className={styles.cardTitle} style={{ margin: 0 }}>이 기기에서 알림 받기</h2>
                {(state === "on" || state === "off") && (
                    <button type="button" className={`${styles.button} ${state === "on" ? "" : styles.buttonPrimary}`} disabled={busy} onClick={toggle}>
                        {busy ? "처리 중…" : state === "on" ? "끄기" : "알림 켜기"}
                    </button>
                )}
            </div>
            <p className={styles.muted} style={{ margin: "0.5rem 0 0" }}>{DESCRIPTIONS[state]}</p>
            {error && <div className={styles.error} style={{ marginTop: "0.5rem" }}>{error}</div>}
        </section>
    );
}
