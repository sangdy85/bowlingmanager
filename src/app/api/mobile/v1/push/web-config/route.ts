import { webPushPublicKey } from "@/lib/mobile-api/notifications";
import { mobileApiSuccess } from "@/lib/mobile-api/response";

export const dynamic = "force-dynamic";

/** Public VAPID key the browser needs to subscribe to web push. Null when web push is not configured. */
export async function GET() {
    return mobileApiSuccess({ publicKey: webPushPublicKey() });
}
