import { NextRequest } from "next/server";
import { verifyKakaoAccessToken } from "@/lib/kakao-auth";
import { issueMobileTokenPair } from "@/lib/mobile-api/refresh-token";
import {
    internalServerErrorResponse,
    mobileApiError,
    mobileApiSuccess,
} from "@/lib/mobile-api/response";
import { findOrCreateSocialUser } from "@/lib/social-user";

export const dynamic = "force-dynamic";

/**
 * Exchanges a Kakao access token (obtained in the app through the native Kakao SDK)
 * for this service's own mobile token pair. The Kakao token itself is never stored.
 */
export async function POST(request: NextRequest) {
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return mobileApiError("INVALID_REQUEST", "요청 형식을 확인해주세요.", 400);
    }

    const accessToken = body && typeof body === "object" && !Array.isArray(body)
        ? (body as { accessToken?: unknown }).accessToken
        : undefined;
    if (typeof accessToken !== "string" || !accessToken || accessToken.length > 4096 || /\s/.test(accessToken)) {
        return mobileApiError("INVALID_REQUEST", "카카오 로그인 정보를 확인해주세요.", 400);
    }

    try {
        const result = await verifyKakaoAccessToken(accessToken);
        if (!result.ok) {
            switch (result.reason) {
                case "NOT_CONFIGURED":
                    return mobileApiError("KAKAO_LOGIN_UNAVAILABLE", "카카오 로그인을 사용할 수 없습니다.", 503);
                case "EMAIL_REQUIRED":
                    return mobileApiError(
                        "KAKAO_EMAIL_REQUIRED",
                        "카카오 로그인에는 이메일 제공 동의가 필요합니다. 다시 로그인하면서 이메일 제공에 동의해주세요.",
                        403,
                    );
                case "UPSTREAM_ERROR":
                    return mobileApiError("KAKAO_UNAVAILABLE", "카카오 서버에 연결하지 못했습니다. 잠시 후 다시 시도해주세요.", 502);
                default:
                    return mobileApiError("INVALID_CREDENTIALS", "카카오 로그인 정보를 확인해주세요.", 401);
            }
        }

        const user = await findOrCreateSocialUser(result.profile.email, result.profile.nickname);
        const tokens = await issueMobileTokenPair(user.id);
        return mobileApiSuccess(tokens);
    } catch (error) {
        console.error("Mobile API /auth/kakao failed:", error);
        return internalServerErrorResponse();
    }
}
