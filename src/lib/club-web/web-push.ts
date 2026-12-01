'use client';

import { clubApi } from "@/lib/club-web/api";

export type PushState =
    | "unsupported"        // browser has no web push
    | "needs-install"      // iPhone/iPad Safari: push only works from the home-screen app
    | "not-configured"     // server has no VAPID key yet
    | "denied"             // user blocked notifications
    | "off"
    | "on";

export function isIos(): boolean {
    if (typeof navigator === "undefined") return false;
    return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isStandalone(): boolean {
    return (navigator as Navigator & { standalone?: boolean }).standalone === true
        || window.matchMedia("(display-mode: standalone)").matches;
}

async function publicKey(): Promise<string | null> {
    const data = await clubApi<{ publicKey: string | null }>("/push/web-config");
    return data.publicKey;
}

async function registration(): Promise<ServiceWorkerRegistration> {
    const existing = await navigator.serviceWorker.getRegistration("/");
    if (existing) return existing;
    await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    return navigator.serviceWorker.ready;
}

export async function getPushState(): Promise<PushState> {
    if (typeof window === "undefined") return "unsupported";
    const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    if (!supported) return isIos() && !isStandalone() ? "needs-install" : "unsupported";
    if (isIos() && !isStandalone()) return "needs-install";
    if (Notification.permission === "denied") return "denied";
    if (!(await publicKey())) return "not-configured";
    const subscription = await (await registration()).pushManager.getSubscription();
    return subscription && Notification.permission === "granted" ? "on" : "off";
}

export async function enablePush(): Promise<PushState> {
    const key = await publicKey();
    if (!key) return "not-configured";
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return permission === "denied" ? "denied" : "off";
    const reg = await registration();
    const subscription = await reg.pushManager.getSubscription()
        ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(key) });
    await clubApi("/push/devices", { method: "POST", body: { platform: "WEB", token: JSON.stringify(subscription.toJSON()) } });
    return "on";
}

/** Stops push for this browser. Also used on logout so the next account does not get the previous one's alerts. */
export async function disablePush(): Promise<void> {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;
    const reg = await navigator.serviceWorker.getRegistration("/");
    const subscription = await reg?.pushManager.getSubscription();
    if (!subscription) return;
    try {
        await clubApi("/push/devices", { method: "DELETE", body: { platform: "WEB", token: JSON.stringify(subscription.toJSON()) } });
    } finally {
        await subscription.unsubscribe().catch(() => false);
    }
}

/** Re-sends the current subscription so a rotated endpoint stays registered to this account. */
export async function refreshPushRegistration(): Promise<void> {
    if (typeof window === "undefined" || !("serviceWorker" in navigator) || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;
    const reg = await navigator.serviceWorker.getRegistration("/");
    const subscription = await reg?.pushManager.getSubscription();
    if (!subscription) return;
    await clubApi("/push/devices", { method: "POST", body: { platform: "WEB", token: JSON.stringify(subscription.toJSON()) } }).catch(() => undefined);
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
    const padded = `${value}${"=".repeat((4 - (value.length % 4)) % 4)}`.replace(/-/g, "+").replace(/_/g, "/");
    const raw = atob(padded);
    const bytes = new Uint8Array(new ArrayBuffer(raw.length));
    for (let index = 0; index < raw.length; index += 1) bytes[index] = raw.charCodeAt(index);
    return bytes;
}
