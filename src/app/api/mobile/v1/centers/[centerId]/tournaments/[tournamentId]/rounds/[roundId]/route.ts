import { getMobileApiUserId } from "@/lib/mobile-api/auth";
import { getMobileCenterRound } from "@/lib/mobile-api/center-tournaments";
import {
    internalServerErrorResponse,
    mobileApiError,
    mobileApiSuccess,
    unauthorizedResponse,
} from "@/lib/mobile-api/response";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ centerId: string; tournamentId: string; roundId: string }> };

export async function GET(request: Request, context: RouteContext) {
    try {
        const userId = await getMobileApiUserId(request);
        if (!userId) return unauthorizedResponse();
        const { centerId, tournamentId, roundId } = await context.params;
        const data = await getMobileCenterRound(userId, centerId, tournamentId, roundId);
        if (!data) return mobileApiError("ROUND_NOT_FOUND", "회차 정보를 찾을 수 없습니다.", 404);
        return mobileApiSuccess(data);
    } catch (error) {
        console.error("Mobile API center round failed:", error);
        return internalServerErrorResponse();
    }
}
