import { analyticsPage, validFunnelEvent, type AnalyticsMessage } from './analytics-policy';

export function createPageViewSession(send: (message: AnalyticsMessage) => boolean, permission: () => boolean) {
  let previous: string | null = null;
  let pathnameForStarts: string | null = null;
  const starts = new Set<string>();
  let sequence = 0;
  return {
    reset() { previous = null; pathnameForStarts = null; starts.clear(); },
    track(pathname: string, publicResult?: string | null) {
      if (pathnameForStarts !== pathname) { pathnameForStarts = pathname; starts.clear(); }
      const page = analyticsPage(pathname, publicResult);
      if (!permission() || !page) { previous = null; return false; }
      const key = page + ':' + pathname;
      if (key === previous) return false;
      if (!send({ type: 'BM_PAGE_VIEW', page, sequence: sequence + 1 })) return false;
      sequence++;
      previous = key;
      return true;
    },
    funnel(event: unknown, pathname: string) {
      if (!permission() || !validFunnelEvent(event, pathname)) return false;
      if (pathnameForStarts !== pathname) { pathnameForStarts = pathname; starts.clear(); }
      const start = event.endsWith('_start');
      if (start && starts.has(event)) return true;
      if (!send({ type: 'BM_FUNNEL_EVENT', event, sequence: sequence + 1 })) return false;
      sequence++;
      if (start) starts.add(event);
      return true;
    },
  };
}
