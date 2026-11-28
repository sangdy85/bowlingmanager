import type { FunnelEvent } from "./analytics-policy";

export const ANALYTICS_FUNNEL_EVENT = "bm:analytics-funnel";

export function trackAnalyticsEvent(event: FunnelEvent) {
    window.dispatchEvent(new CustomEvent(ANALYTICS_FUNNEL_EVENT, { detail: event }));
}
