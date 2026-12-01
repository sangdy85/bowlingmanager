'use client';

import { useEffect, useState } from "react";
import styles from "./PwaSupport.module.css";

type InstallPromptEvent = Event & {
    prompt: () => Promise<void>;
    userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const DISMISS_KEY = "bm.pwa.install-hint.dismissedAt";
const DISMISS_DAYS = 14;

/**
 * Registers the service worker and offers a "홈 화면에 추가" hint.
 * iPhone Safari has no install prompt, so it gets short instructions instead;
 * Android Chrome gets a real install button.
 */
export default function PwaSupport() {
    const [mode, setMode] = useState<"hidden" | "ios" | "prompt">("hidden");
    const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);

    useEffect(() => {
        if ("serviceWorker" in navigator) {
            navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch((error) => {
                console.warn("Service worker registration failed", error);
            });
        }

        if (isStandalone() || recentlyDismissed()) return;

        if (isIosSafari()) {
            setMode("ios");
            return;
        }

        const onBeforeInstall = (event: Event) => {
            event.preventDefault();
            setInstallEvent(event as InstallPromptEvent);
            setMode("prompt");
        };
        const onInstalled = () => setMode("hidden");
        window.addEventListener("beforeinstallprompt", onBeforeInstall);
        window.addEventListener("appinstalled", onInstalled);
        return () => {
            window.removeEventListener("beforeinstallprompt", onBeforeInstall);
            window.removeEventListener("appinstalled", onInstalled);
        };
    }, []);

    if (mode === "hidden") return null;

    const dismiss = () => {
        try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* storage unavailable */ }
        setMode("hidden");
    };

    const install = async () => {
        if (!installEvent) return;
        await installEvent.prompt();
        await installEvent.userChoice.catch(() => null);
        setInstallEvent(null);
        setMode("hidden");
    };

    return (
        <div className={styles.banner} role="region" aria-label="홈 화면에 추가 안내">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className={styles.icon} src="/icons/icon-192.png" alt="" width={40} height={40} />
            <div className={styles.text}>
                <strong>볼링매니저를 앱처럼 쓰세요</strong>
                {mode === "ios" ? (
                    <span>
                        Safari 아래쪽의 <ShareIcon /> 공유 버튼을 누르고 <b>홈 화면에 추가</b>를 선택하면 앱처럼 열고 알림도 받을 수 있어요.
                    </span>
                ) : (
                    <span>홈 화면에 추가하면 앱처럼 열고 알림도 받을 수 있어요.</span>
                )}
            </div>
            <div className={styles.actions}>
                {mode === "prompt" && (
                    <button type="button" className={styles.install} onClick={install}>설치</button>
                )}
                <button type="button" className={styles.close} onClick={dismiss} aria-label="안내 닫기">✕</button>
            </div>
        </div>
    );
}

function ShareIcon() {
    return (
        <svg className={styles.shareIcon} viewBox="0 0 24 24" aria-label="공유" role="img">
            <path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M6 11H5a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-1"
                fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    );
}

export function isStandalone(): boolean {
    if (typeof window === "undefined") return false;
    const iosStandalone = (navigator as Navigator & { standalone?: boolean }).standalone === true;
    return iosStandalone || window.matchMedia("(display-mode: standalone)").matches;
}

function isIosSafari(): boolean {
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const otherBrowser = /CriOS|FxiOS|EdgiOS|KAKAOTALK|NAVER|Instagram|FBAN|Line\//i.test(ua);
    return ios && !otherBrowser;
}

function recentlyDismissed(): boolean {
    try {
        const at = Number(localStorage.getItem(DISMISS_KEY));
        return Number.isFinite(at) && at > 0 && Date.now() - at < DISMISS_DAYS * 24 * 60 * 60 * 1000;
    } catch {
        return false;
    }
}
