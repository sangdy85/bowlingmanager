/* 볼링매니저 service worker.
 * Kept deliberately small: it makes the site installable, shows an offline
 * notice when the network is gone, and handles web push notifications.
 * Pages are never cached, so a deploy is visible immediately. */
const OFFLINE_CACHE = "bm-offline-v1";
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
    event.waitUntil(caches.open(OFFLINE_CACHE).then((cache) => cache.addAll([OFFLINE_URL, "/icons/icon-192.png"])));
    self.skipWaiting();
});

self.addEventListener("activate", (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(keys.filter((key) => key !== OFFLINE_CACHE).map((key) => caches.delete(key)));
        await self.clients.claim();
    })());
});

self.addEventListener("fetch", (event) => {
    const request = event.request;
    if (request.method !== "GET" || request.mode !== "navigate") return;
    event.respondWith(fetch(request).catch(async () => {
        const cache = await caches.open(OFFLINE_CACHE);
        return (await cache.match(OFFLINE_URL)) || Response.error();
    }));
});

self.addEventListener("push", (event) => {
    let payload = {};
    try { payload = event.data ? event.data.json() : {}; } catch { payload = { body: event.data ? event.data.text() : "" }; }
    const title = payload.title || "볼링매니저";
    const options = {
        body: payload.body || "",
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        tag: payload.tag || undefined,
        data: { url: safePath(payload.url) },
    };
    event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    const target = new URL(safePath(event.notification.data && event.notification.data.url), self.location.origin).href;
    event.waitUntil((async () => {
        const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        for (const client of windows) {
            if (new URL(client.url).origin === self.location.origin && "focus" in client) {
                await client.focus();
                if ("navigate" in client) await client.navigate(target);
                return;
            }
        }
        await self.clients.openWindow(target);
    })());
});

function safePath(value) {
    return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "/team";
}
