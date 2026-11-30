import { appleAppSiteAssociation } from "@/lib/apple-app-site-association";

export const dynamic = "force-dynamic";

// Served at /.well-known/apple-app-site-association so iOS opens team invite
// links in the app (the Android equivalent is public/.well-known/assetlinks.json)
// and offers saved website passwords on the app's login screen.
export function GET() {
    const body = appleAppSiteAssociation(process.env.APPLE_TEAM_ID);
    if (!body) return new Response("Not Found", { status: 404 });
    return Response.json(body, {
        headers: { "Cache-Control": "public, max-age=3600" },
    });
}
