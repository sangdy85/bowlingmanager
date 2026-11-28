// The only post-login destination besides the home page; anything else falls back to "/" so
// a callbackUrl can never send someone to another site.
export const ADMIN_REGISTRATION_PATH = "/settings?section=center-admin";
export const ADMIN_REGISTRATION_LOGIN = "/login?callbackUrl=" + encodeURIComponent(ADMIN_REGISTRATION_PATH);

export function loginRedirectDestination(value: unknown): string {
    return value === ADMIN_REGISTRATION_PATH ? ADMIN_REGISTRATION_PATH : "/";
}
