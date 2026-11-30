import prisma from "@/lib/prisma";

export type AccountDeletionResult =
    | { deleted: true }
    | { deleted: false; reason: "OWNS_TEAMS"; message: string }
    | { deleted: false; reason: "NOT_FOUND"; message: string };

/**
 * Permanently deletes a user. Shared by the web settings page and the mobile
 * app (App Store guideline 5.1.1(v) requires deletion inside the app).
 * Related rows (scores, memberships, refresh tokens, push devices, ...)
 * are removed by the schema's onDelete: Cascade relations.
 */
export async function deleteUserAccount(userId: string): Promise<AccountDeletionResult> {
    const ownedTeams = await prisma.team.findMany({
        where: { ownerId: userId, isActive: true },
        select: { name: true },
    });

    if (ownedTeams.length > 0) {
        const teamNames = ownedTeams.map((team) => team.name).join(", ");
        return {
            deleted: false,
            reason: "OWNS_TEAMS",
            message: `소유하고 있는 팀(${teamNames})이 있습니다. 팀 소유권을 이전하거나 팀을 삭제한 후 다시 시도해주세요.`,
        };
    }

    const removed = await prisma.user.deleteMany({ where: { id: userId } });
    if (removed.count === 0) {
        return { deleted: false, reason: "NOT_FOUND", message: "계정을 찾을 수 없습니다." };
    }
    return { deleted: true };
}
