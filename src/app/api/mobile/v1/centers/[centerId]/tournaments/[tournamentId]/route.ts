import { getMobileApiUserId } from "@/lib/mobile-api/auth";
import { getMobileCenterTournament } from "@/lib/mobile-api/center-tournaments";
import {
    internalServerErrorResponse,
    mobileApiError,
    mobileApiSuccess,
    unauthorizedResponse,
} from "@/lib/mobile-api/response";

export const dynamic = "force-dynamic";

type RouteContext = { params: Promise<{ centerId: string; tournamentId: string }> };

export async function GET(request: Request, context: RouteContext) {
    try {
        const userId = await getMobileApiUserId(request);
        if (!userId) return unauthorizedResponse();
        const { centerId, tournamentId } = await context.params;
        const data = await getMobileCenterTournament(userId, centerId, tournamentId);
        if (!data) return mobileApiError("TOURNAMENT_NOT_FOUND", "대회를 찾을 수 없습니다.", 404);
        return mobileApiSuccess(data);
    } catch (error) {
        console.error("Mobile API center tournament failed:", error);
        return internalServerErrorResponse();
    }
}
