'use client';

/**
 * Thin wrapper around the Kakao JavaScript SDK for KakaoTalk sharing.
 * The SDK is loaded lazily on the first share, and only when
 * NEXT_PUBLIC_KAKAO_JS_KEY is set. The site domain must be registered under
 * 내 애플리케이션 > 플랫폼 > Web in Kakao Developers.
 */

const KAKAO_SDK_URL = "https://t1.kakaocdn.net/kakao_js_sdk/2.7.4/kakao.min.js";
import { SITE_ORIGIN, toSiteUrl } from "@/lib/site-url";

export { SITE_ORIGIN, toSiteUrl };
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
        uploadImage(settings: { file: File[] | FileList }): Promise<{ infos: { original: { url: string } } }>;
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

/**
 * Uploads a locally generated image to Kakao's image server (kept there for a limited
 * time) and shares it as the feed image, so the KakaoTalk message shows the picture.
 */
export async function shareImageToKakaoTalk(file: File, content: KakaoShareContent): Promise<void> {
    const key = kakaoJsKey();
    if (!key) throw new Error("Kakao JS key is not configured");
    const sdk = await loadKakaoSdk(key);
    let imageUrl: string | undefined;
    try {
        const uploaded = await sdk.Share.uploadImage({ file: [file] });
        imageUrl = uploaded?.infos?.original?.url;
    } catch (error) {
        // Fall back to the default card image; the link still leads to the page.
        console.warn("Kakao image upload failed", error);
    }
    await shareToKakaoTalk({ ...content, imageUrl: imageUrl ?? content.imageUrl });
}
