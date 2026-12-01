/** Canonical public origin. Safe to import from server and client code. */
export const SITE_ORIGIN = "https://www.bowlingmanager.co.kr";

export function toSiteUrl(pathOrUrl: string): string {
    return new URL(pathOrUrl, SITE_ORIGIN).toString();
}
