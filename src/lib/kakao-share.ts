'use client';

/**
 * Thin wrapper around the Kakao JavaScript SDK for KakaoTalk sharing.
 * The SDK is loaded lazily on the first share, and only when
 * NEXT_PUBLIC_KAKAO_JS_KEY is set. The site domain must be registered under
 * 내 애플리케이션 > 플랫폼 > Web in Kakao Developers.
 */

const KAKAO_SDK_URL = "https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js";
export const SITE_ORIGIN = "https://www.bowlingmanager.co.kr";
export const DEFAULT_KAKAO_SHARE_IMAGE = `${SITE_ORIGIN}/images/kakao-share.png`;

type KakaoLink = { mobileWebUrl: string; webUrl: string };

type KakaoSdk = {
    init(key: string): void;
    isInitialized(): boolean;
    Share: {
        sendDefault(settings: {
            objectType: "feed";
            content: { title: string; description: string; imageUrl: string; link: KakaoLink };
            buttons?: { title: string; link: KakaoLink }[];
        }): void;
    };
};

declare global {
    interface Window {
        Kakao?: KakaoSdk;
    }
}

export function kakaoJsKey(): string | null {
    const value = process.env.NEXT_PUBLIC_KAKAO_JS_KEY?.trim();
    return value ? value : null;
}

let sdkPromise: Promise<KakaoSdk> | null = null;

function loadKakaoSdk(key: string): Promise<KakaoSdk> {
    if (sdkPromise) return sdkPromise;
    sdkPromise = new Promise<KakaoSdk>((resolve, reject) => {
        const ready = () => {
            const sdk = window.Kakao;
            if (!sdk) {
                reject(new Error("Kakao SDK unavailable"));
                return;
            }
            if (!sdk.isInitialized()) sdk.init(key);
            resolve(sdk);
        };
        if (window.Kakao) {
            ready();
            return;
        }
        const script = document.createElement("script");
        script.src = KAKAO_SDK_URL;
        script.async = true;
        script.crossOrigin = "anonymous";
        script.onload = ready;
        script.onerror = () => reject(new Error("Kakao SDK failed to load"));
        document.head.appendChild(script);
    }).catch((error) => {
        sdkPromise = null;
        throw error;
    });
    return sdkPromise;
}

export type KakaoShareContent = {
    title: string;
    description: string;
    /** Absolute https URL on the registered site domain. */
    url: string;
    buttonTitle?: string;
    imageUrl?: string;
};

export function toSiteUrl(pathOrUrl: string): string {
    return new URL(pathOrUrl, SITE_ORIGIN).toString();
}

export async function shareToKakaoTalk(content: KakaoShareContent): Promise<void> {
    const key = kakaoJsKey();
    if (!key) throw new Error("Kakao JS key is not configured");
    const sdk = await loadKakaoSdk(key);
    const link = { mobileWebUrl: content.url, webUrl: content.url };
    sdk.Share.sendDefault({
        objectType: "feed",
        content: {
            title: content.title.slice(0, 200),
            description: content.description.slice(0, 200),
            imageUrl: content.imageUrl ?? DEFAULT_KAKAO_SHARE_IMAGE,
            link,
        },
        buttons: [{ title: content.buttonTitle ?? "자세히 보기", link }],
    });
}
