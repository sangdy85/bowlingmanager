"use server";

import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import { AdminAccessError, decideAdminAccess, getMyAdminAccessRequests, issueAdminInvite, requestAdminAccess, revokeAdminInvite } from "@/lib/admin-access-security";

function text(data: FormData, key: string) { const value = data.get(key); return typeof value === "string" ? value : ""; }
export async function issueAdminInviteAction(data: FormData) {
    try {
        const result = await issueAdminInvite((await auth())?.user?.id, text(data, "centerId"), text(data, "email"));
        revalidatePath("/admin/security");
        return { success: true as const, ...result };
    } catch (error) {
        return { success: false as const, message: error instanceof AdminAccessError ? error.message : "초대 발급에 실패했습니다. 보안 스키마 적용 상태를 확인해주세요." };
    }
}
export async function decideAdminAccessAction(data: FormData) {
    try {
        const decision = text(data, "decision");
        if (decision !== "APPROVE" && decision !== "REJECT") throw new AdminAccessError("INVALID_DECISION", "처리 유형을 확인해주세요.");
        await decideAdminAccess((await auth())?.user?.id, text(data, "requestId"), decision === "APPROVE");
        revalidatePath("/admin/security"); revalidatePath("/admin/users");
        return { success: true as const };
    } catch (error) {
        return { success: false as const, message: error instanceof AdminAccessError ? error.message : "요청을 처리할 수 없습니다. 상태를 새로 확인해주세요." };
    }
}
export async function revokeAdminInviteAction(data: FormData) {
    try {
        await revokeAdminInvite((await auth())?.user?.id, text(data, "inviteId"));
        revalidatePath("/admin/security");
        return { success: true as const };
    } catch (error) {
        return { success: false as const, message: error instanceof AdminAccessError ? error.message : "초대를 회수하지 못했습니다." };
    }
}

export async function requestAdminAccessAction(data: FormData) {
    try {
        const result = await requestAdminAccess((await auth())?.user?.id, text(data, "code"));
        revalidatePath("/admin/security");
        return { success: true as const, message: result.message };
    } catch (error) {
        return { success: false as const, message: error instanceof AdminAccessError ? error.message : "신청을 처리하지 못했습니다. 잠시 후 다시 시도해주세요." };
    }
}

export async function getMyAdminAccessStatusAction() {
    try {
        const requests = await getMyAdminAccessRequests((await auth())?.user?.id);
        return { success: true as const, requests };
    } catch (error) {
        return { success: false as const, message: error instanceof AdminAccessError ? error.message : "신청 상태를 불러오지 못했습니다." };
    }
}
