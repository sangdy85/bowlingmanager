export const CONSENT_KEY = 'bm.analytics-consent.v2';
export const CONSENT_EVENT = 'bm-analytics-consent';
export const CONSENT_OPEN_EVENT = 'bm-analytics-settings';
export const CONSENT_MAX_AGE_MS = 180 * 24 * 60 * 60 * 1000;
export type AnalyticsConsent = { version: 2; choice: 'accepted' | 'declined'; expiresAt: number; scope: 'preview' | 'production' };

export function parseConsent(raw: string | null, now = Date.now()): AnalyticsConsent | null {
  try {
    const value = JSON.parse(raw || 'null');
    if (value?.version !== 2 || !['accepted', 'declined'].includes(value.choice) || !['preview', 'production'].includes(value.scope)
      || !Number.isSafeInteger(value.expiresAt) || value.expiresAt <= now
      || value.expiresAt > now + CONSENT_MAX_AGE_MS) return null;
    return { version: 2, choice: value.choice, expiresAt: value.expiresAt, scope: value.scope };
  } catch { return null; }
}

export function newConsent(choice: AnalyticsConsent['choice'], now = Date.now(), scope: AnalyticsConsent['scope'] = 'preview'): AnalyticsConsent {
  return { version: 2, choice, expiresAt: now + CONSENT_MAX_AGE_MS, scope };
}
