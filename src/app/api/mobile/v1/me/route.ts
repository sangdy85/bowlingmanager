import prisma from "@/lib/prisma";
import { deleteUserAccount } from "@/lib/account-deletion";
import { getMobileApiUserId } from "@/lib/mobile-api/auth";
import {
    internalServerErrorResponse,
    mobileApiError,
    mobileApiSuccess,
    unauthorizedResponse,
} from "@/lib/mobile-api/response";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
    try {
        const userId = await getMobileApiUserId(request);
        if (!userId) return unauthorizedResponse();

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: {
                id: true,
                email: true,
                name: true,
                role: true,
                handicap: true,
            },
        });

        if (!user) return unauthorizedResponse();

        return mobileApiSuccess(user);
    } catch (error) {
        console.error("Mobile API /me failed:", error);
        return internalServerErrorResponse();
    }
}

export async function DELETE(request: Request) {
    try {
        const userId = await getMobileApiUserId(request);
        if (!userId) return unauthorizedResponse();

        const result = await deleteUserAccount(userId);
        if (!result.deleted) {
            if (result.reason === "NOT_FOUND") return unauthorizedResponse();
            return mobileApiError(result.reason, result.message, 409);
        }
        return mobileApiSuccess({ deleted: true });
    } catch (error) {
        console.error("Mobile API DELETE /me failed:", error);
        return internalServerErrorResponse();
    }
}
