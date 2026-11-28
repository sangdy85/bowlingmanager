import 'server-only';

// Private runtime settings. Never import this module from a Client Component.
// Values are intentionally absent from source control and diagnostics.
export function kingPerfectDefaultBankAccount(env: NodeJS.ProcessEnv = process.env): string {
    const value = env.KING_PERFECT_DEFAULT_BANK_ACCOUNT;
    if (typeof value !== 'string' || !value.trim() || value.length > 200) {
        throw new Error('킹퍼펙트 기본 입금 안내를 서버 운영 설정에 등록해주세요.');
    }
    return value;
}

export function isScoreboardQuotaExemptEmail(email: string, env: NodeJS.ProcessEnv = process.env): boolean {
    const configured = env.SCOREBOARD_OCR_EXEMPT_EMAIL?.trim().toLowerCase();
    if (!configured || configured.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(configured)) return false;
    return email.trim().toLowerCase() === configured;
}
