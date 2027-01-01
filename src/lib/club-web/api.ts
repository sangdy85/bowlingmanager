'use client';

/**
 * Browser helper for the web club screens. The /api/mobile/v1 routes accept the
 * Auth.js session cookie when no Authorization header is sent, so the website
 * reuses the exact same server logic as the mobile app.
 */
export class ClubApiError extends Error {
    constructor(public code: string, message: string, public status: number) {
        super(message);
    }
}

export async function clubApi<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
    const response = await fetch(`/api/mobile/v1${path}`, {
        method: init?.method ?? "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: init?.body === undefined || init.body instanceof FormData ? undefined : { "Content-Type": "application/json" },
        body: init?.body === undefined ? undefined : init.body instanceof FormData ? init.body : JSON.stringify(init.body),
    });
    let payload: { success?: boolean; data?: T; error?: { code?: string; message?: string } } | null = null;
    try { payload = await response.json(); } catch { payload = null; }
    if (!response.ok || !payload?.success) {
        const message = payload?.error?.message
            ?? (response.status === 401 ? "로그인이 필요합니다." : "요청을 처리하지 못했습니다. 잠시 후 다시 시도해주세요.");
        throw new ClubApiError(payload?.error?.code ?? `HTTP_${response.status}`, message, response.status);
    }
    return payload.data as T;
}

export function errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : "요청을 처리하지 못했습니다.";
}
