import { getMobileApiUserId } from "@/lib/mobile-api/auth";
import { getMobileIndividualLeaderboard } from "@/lib/mobile-api/center-tournaments";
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
        const data = await getMobileIndividualLeaderboard(userId, centerId, tournamentId);
        if (!data) return mobileApiError("LEADERBOARD_NOT_FOUND", "상주리그 개인 순위표를 찾을 수 없습니다.", 404);
        return mobileApiSuccess(data);
    } catch (error) {
        console.error("Mobile API league individual leaderboard failed:", error);
        return internalServerErrorResponse();
    }
}
