import { NextRequest } from "next/server";
import prisma from "@/lib/prisma";
import {
    AppleSignInError,
    appleDisplayName,
    verifyAppleIdentityToken,
} from "@/lib/mobile-api/apple-sign-in";
import { issueMobileTokenPair } from "@/lib/mobile-api/refresh-token";
import {
    internalServerErrorResponse,
    mobileApiError,
    mobileApiSuccess,
} from "@/lib/mobile-api/response";

export const dynamic = "force-dynamic";

type AppleLoginBody = {
    identityToken?: unknown;
    nonce?: unknown;
    givenName?: unknown;
    familyName?: unknown;
};

export async function POST(request: NextRequest) {
    let body: AppleLoginBody;
    try {
        const parsed: unknown = await request.json();
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error();
        body = parsed as AppleLoginBody;
    } catch {
        return mobileApiError("INVALID_REQUEST", "요청 형식을 확인해주세요.", 400);
    }

    if (
        typeof body.identityToken !== "string" || !body.identityToken || body.identityToken.length > 8192
        || typeof body.nonce !== "string" || body.nonce.length < 16 || body.nonce.length > 256
    ) {
        return mobileApiError("INVALID_REQUEST", "요청 형식을 확인해주세요.", 400);
    }

    try {
        const identity = await verifyAppleIdentityToken(body.identityToken, body.nonce);

        // Same account rule as the web Google/Naver login: match by verified email.
        let user = await prisma.user.findUnique({
            where: { email: identity.email },
            select: { id: true, emailVerified: true },
        });
        if (!user) {
            user = await prisma.user.create({
                data: {
                    email: identity.email,
                    name: appleDisplayName(body.givenName, body.familyName),
                    password: null,
                    emailVerified: new Date(),
                    role: "USER",
                },
                select: { id: true, emailVerified: true },
            });
        } else if (!user.emailVerified) {
            await prisma.user.update({ where: { id: user.id }, data: { emailVerified: new Date() } });
        }

        const tokens = await issueMobileTokenPair(user.id);
        return mobileApiSuccess(tokens);
    } catch (error) {
        if (error instanceof AppleSignInError) {
            return mobileApiError("INVALID_APPLE_TOKEN", "Apple 로그인 정보를 확인하지 못했습니다. 다시 시도해주세요.", 401);
        }
        console.error("Mobile API /auth/apple failed:", error);
        return internalServerErrorResponse();
    }
}
