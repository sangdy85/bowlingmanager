import { cookies } from "next/headers";
import { analyticsConfig, ANALYTICS_ORIGIN } from "@/lib/analytics-policy";
import { signupMarker, signupMarkerPath, validSignupMarker } from "@/lib/signup-analytics.server";

export async function POST(request: Request) {
    const headers = { "Cache-Control": "no-store" };
    if (!analyticsConfig().enabled || request.headers.get("origin") !== ANALYTICS_ORIGIN) {
        return new Response(null, { status: 404, headers });
    }
    const jar = await cookies();
    const valid = validSignupMarker(jar.get(signupMarker)?.value, process.env.AUTH_SECRET);
    if (valid) jar.set(signupMarker, "", { path: signupMarkerPath, maxAge: 0, secure: true, httpOnly: true, sameSite: "lax" });
    return new Response(null, { status: valid ? 204 : 404, headers });
}
