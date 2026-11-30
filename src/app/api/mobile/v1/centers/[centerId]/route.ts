import { getMobileApiUserId } from "@/lib/mobile-api/auth";
import { getMobileCenter } from "@/lib/mobile-api/center-tournaments";
import {
    internalServerErrorResponse,
    mobileApiError,
    mobileApiSuccess,
    unauthorizedResponse,
} from "@/lib/mobile-api/response";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ centerId: string }> };

export async function GET(request: Request, context: RouteContext) {
    try {
        const userId = await getMobileApiUserId(request);
        if (!userId) return unauthorizedResponse();
        const { centerId } = await context.params;
        const data = await getMobileCenter(userId, centerId);
        if (!data) return mobileApiError("CENTER_NOT_FOUND", "볼링장을 찾을 수 없습니다.", 404);
        return mobileApiSuccess(data);
    } catch (error) {
        console.error("Mobile API center detail failed:", error);
        return internalServerErrorResponse();
    }
}
