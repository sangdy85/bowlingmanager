import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
    return {
        id: "/",
        name: "볼링매니저",
        short_name: "볼링매니저",
        description: "동호회 정기전과 기록, 참석 투표, 회비 관리까지 한곳에서.",
        lang: "ko",
        start_url: "/team?source=pwa",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        background_color: "#f3f6fa",
        theme_color: "#172e47",
        icons: [
            { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
            { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
            { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
    };
}
