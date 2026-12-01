import { auth } from "@/auth";
import prisma from "@/lib/prisma";
import { redirect } from "next/navigation";
import type { TeamRole } from "@/lib/club-web/event-types";

/** Server-side guard for the web club pages: signed in and a member of the team. */
export async function requireTeamMemberPage(teamId: string, nextPath: string) {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) redirect(`/login?callbackUrl=${encodeURIComponent(nextPath)}`);
    const team = await prisma.team.findFirst({
        where: { id: teamId, isActive: true, members: { some: { userId } } },
        select: { id: true, name: true, ownerId: true, User: { where: { id: userId }, select: { id: true } } },
    });
    if (!team) redirect("/team");
    const role: TeamRole = team.ownerId === userId ? "OWNER" : team.User.length > 0 ? "MANAGER" : "MEMBER";
    return { userId, teamId: team.id, teamName: team.name, role };
}
