import { getMobileApiUserId } from "@/lib/mobile-api/auth";
import { listMobileCenters } from "@/lib/mobile-api/center-tournaments";
import {
    internalServerErrorResponse,
    mobileApiSuccess,
    unauthorizedResponse,
} from "@/lib/mobile-api/response";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
    try {
        const userId = await getMobileApiUserId(request);
        if (!userId) return unauthorizedResponse();
        const data = await listMobileCenters(userId);
        return mobileApiSuccess(data);
    } catch (error) {
        console.error("Mobile API centers failed:", error);
        return internalServerErrorResponse();
    }
}
