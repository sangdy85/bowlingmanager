/**
 * Server-side checks for a Kakao access token that the mobile app obtained
 * through the native Kakao SDK. The token is only trusted after Kakao confirms
 * it was issued to this service's own Kakao app (KAKAO_APP_ID).
 */

const KAKAO_API = "https://kapi.kakao.com";

export type KakaoVerifiedProfile = {
    kakaoId: string;
    email: string;
    nickname: string | null;
};

export type KakaoVerifyResult =
    | { ok: true; profile: KakaoVerifiedProfile }
    | { ok: false; reason: "NOT_CONFIGURED" | "INVALID_TOKEN" | "WRONG_APP" | "EMAIL_REQUIRED" | "UPSTREAM_ERROR" };

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export function kakaoAppIdFromEnv(): string | null {
    const value = process.env.KAKAO_APP_ID?.trim();
    return value ? value : null;
}

export function isKakaoLoginConfigured(): boolean {
    return Boolean(process.env.KAKAO_CLIENT_ID?.trim());
}

export async function verifyKakaoAccessToken(
    accessToken: string,
    options: { appId?: string | null; fetchImpl?: FetchLike } = {},
): Promise<KakaoVerifyResult> {
    const appId = options.appId === undefined ? kakaoAppIdFromEnv() : options.appId;
    if (!appId) return { ok: false, reason: "NOT_CONFIGURED" };

    const fetchImpl: FetchLike = options.fetchImpl ?? ((input, init) => fetch(input, init));
    const headers = { Authorization: `Bearer ${accessToken}` };

    let tokenInfo: { id?: unknown; app_id?: unknown };
    try {
        const response = await fetchImpl(`${KAKAO_API}/v1/user/access_token_info`, {
            headers,
            cache: "no-store",
        });
        if (response.status === 401 || response.status === 400) return { ok: false, reason: "INVALID_TOKEN" };
        if (!response.ok) return { ok: false, reason: "UPSTREAM_ERROR" };
        tokenInfo = await response.json();
    } catch {
        return { ok: false, reason: "UPSTREAM_ERROR" };
    }

    if (String(tokenInfo.app_id ?? "") !== appId) return { ok: false, reason: "WRONG_APP" };

    let me: {
        id?: unknown;
        kakao_account?: {
            email?: unknown;
            is_email_valid?: unknown;
            is_email_verified?: unknown;
            profile?: { nickname?: unknown };
        };
        properties?: { nickname?: unknown };
    };
    try {
        const response = await fetchImpl(`${KAKAO_API}/v2/user/me`, { headers, cache: "no-store" });
        if (response.status === 401 || response.status === 400) return { ok: false, reason: "INVALID_TOKEN" };
        if (!response.ok) return { ok: false, reason: "UPSTREAM_ERROR" };
        me = await response.json();
    } catch {
        return { ok: false, reason: "UPSTREAM_ERROR" };
    }

    if (String(me.id ?? "") !== String(tokenInfo.id ?? "") || !me.id) {
        return { ok: false, reason: "INVALID_TOKEN" };
    }

    const account = me.kakao_account ?? {};
    const email = typeof account.email === "string" ? account.email.trim() : "";
    if (!email || account.is_email_valid !== true || account.is_email_verified !== true) {
        return { ok: false, reason: "EMAIL_REQUIRED" };
    }

    const nicknameSource = account.profile?.nickname ?? me.properties?.nickname;
    const nickname = typeof nicknameSource === "string" && nicknameSource.trim() ? nicknameSource.trim() : null;

    return { ok: true, profile: { kakaoId: String(me.id), email, nickname } };
}
