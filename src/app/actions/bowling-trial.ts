"use server";

import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import { AdminAccessError } from "@/lib/admin-access-security";
import { decideBowlingTrial, deleteMyBowlingTrial, issueBowlingTrialInvite, purgeExpiredBowlingTrials, submitBowlingTrial } from "@/lib/bowling-trial";

type State = { message?: string; success?: boolean; code?: string; expiresAt?: string };
const value = (form: FormData, key: string) => {
    const input = form.get(key);
    return typeof input === "string" ? input : "";
};
const failure = (error: unknown): State => ({
    success: false,
    message: error instanceof AdminAccessError ? error.message : "요청을 처리하지 못했습니다. 새로고침 후 다시 시도해주세요.",
});

export async function submitBowlingTrialAction(_state: State, form: FormData): Promise<State> {
    try {
        await submitBowlingTrial((await auth())?.user?.id, form);
        revalidatePath("/trial/apply");
        return { success: true, message: "무료 체험 신청을 접수했습니다. 아래에서 검토 상태를 확인하세요." };
    } catch (error) { return failure(error); }
}

export async function removeBowlingTrialAction(_state: State, form: FormData): Promise<State> {
    try {
        await deleteMyBowlingTrial((await auth())?.user?.id, value(form, "id"));
        revalidatePath("/trial/apply");
        return { success: true, message: "체험 신청 기록을 삭제했습니다." };
    } catch (error) { return failure(error); }
}

export async function reviewBowlingTrialAction(_state: State, form: FormData): Promise<State> {
    try {
        const actor = (await auth())?.user?.id;
        const id = value(form, "id");
        const decision = value(form, "decision");
        if (decision === "ISSUE") {
            const issued = await issueBowlingTrialInvite(actor, id);
            revalidatePath("/admin/trials");
            revalidatePath("/admin/security");
            return { success: true, message: "기존 관리자 초대를 발급했습니다.", ...issued };
        }
        if (decision === "PURGE") {
            const removed = await purgeExpiredBowlingTrials(actor);
            revalidatePath("/admin/trials");
            return { success: true, message: `보유 기한이 지난 신청 ${removed.count}건을 삭제했습니다.` };
        }
        if (decision !== "REJECT" && value(form, "verifiedCenter") !== "yes") {
            return { success: false, message: "볼링장과 담당자 관계를 확인해주세요." };
        }
        await decideBowlingTrial(actor, id, decision, value(form, "centerId"), value(form, "address"));
        revalidatePath("/admin/trials");
        revalidatePath("/admin/centers");
        revalidatePath("/trial/apply");
        return { success: true, message: decision === "REJECT" ? "신청을 거절했습니다." : "신청을 승인했습니다. 관리자 초대를 발급할 수 있습니다." };
    } catch (error) { return failure(error); }
}
