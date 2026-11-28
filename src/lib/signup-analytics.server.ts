import "server-only";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { analyticsConfig } from "./analytics-policy";

export const signupMarker = "bm_signup_measurement";
export const signupMarkerPath = "/api/analytics/signup-complete";
const lifetime = 120;
const signature = (value: string, secret: string) => createHmac("sha256", secret).update("signup-analytics:" + value).digest("hex");

export async function markSignupComplete() {
    const secret = process.env.AUTH_SECRET;
    if (!analyticsConfig().enabled || !secret) return;
    try {
        const value = `${Math.floor(Date.now() / 1000)}.${randomBytes(12).toString("hex")}`;
        (await cookies()).set(signupMarker, `${value}.${signature(value, secret)}`, {
            httpOnly: true, secure: true, sameSite: "lax", maxAge: lifetime, path: signupMarkerPath,
        });
    } catch {
        // An optional measurement marker must never affect registration or sign-in.
    }
}

export function validSignupMarker(token: string | undefined, secret: string | undefined, now = Date.now()) {
    if (!token || !secret || !/^\d{10}\.[a-f0-9]{24}\.[a-f0-9]{64}$/.test(token)) return false;
    const [stamp, nonce, mac] = token.split(".");
    const age = Math.floor(now / 1000) - Number(stamp);
    return age >= 0 && age <= lifetime &&
        timingSafeEqual(Buffer.from(mac, "hex"), Buffer.from(signature(`${stamp}.${nonce}`, secret), "hex"));
}
