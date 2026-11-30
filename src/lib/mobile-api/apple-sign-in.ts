import { createHash } from "node:crypto";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { IOS_BUNDLE_ID } from "@/lib/apple-app-site-association";

const APPLE_ISSUER = "https://appleid.apple.com";
const appleKeys = createRemoteJWKSet(new URL(`${APPLE_ISSUER}/auth/keys`));

export type AppleIdentity = {
    subject: string;
    email: string;
};

export class AppleSignInError extends Error {}

/**
 * Verifies an identity token returned by Sign in with Apple on the iOS app.
 * The token must be signed by Apple, issued for this app's bundle id, carry
 * the SHA-256 of the nonce the app generated, and include a verified email,
 * which is how accounts are matched (the same rule as Google/Naver on the web).
 */
export async function verifyAppleIdentityToken(identityToken: string, rawNonce: string): Promise<AppleIdentity> {
    let payload: Record<string, unknown>;
    try {
        ({ payload } = await jwtVerify(identityToken, appleKeys, {
            issuer: APPLE_ISSUER,
            audience: process.env.APPLE_BUNDLE_ID || IOS_BUNDLE_ID,
        }));
    } catch {
        throw new AppleSignInError("Apple identity token verification failed.");
    }

    const expectedNonce = createHash("sha256").update(rawNonce).digest("hex");
    if (payload.nonce !== expectedNonce) {
        throw new AppleSignInError("Apple identity token nonce mismatch.");
    }

    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    const emailVerified = payload.email_verified === true || payload.email_verified === "true";
    if (!email || !emailVerified || typeof payload.sub !== "string" || !payload.sub) {
        throw new AppleSignInError("Apple identity token has no verified email.");
    }

    return { subject: payload.sub, email };
}

/** Apple sends the name only on the first authorization, as separate parts. */
export function appleDisplayName(givenName: unknown, familyName: unknown): string {
    const part = (value: unknown) => (typeof value === "string" ? value.replace(/\s/g, "").slice(0, 30) : "");
    const name = `${part(familyName)}${part(givenName)}`;
    return name || "사용자";
}
