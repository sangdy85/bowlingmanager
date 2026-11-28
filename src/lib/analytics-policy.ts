import { PUBLIC_ORIGIN } from './public-web';

// Only these fixed values may cross the analytics boundary. Never send a URL,
// document title, search, referrer, account ID or DOM content from the parent.
export const ANALYTICS_PAGES = {
  home: { path: '/', title: '홈' },
  guides: { path: '/guide', title: '볼링 가이드' },
  guide: { path: '/guide/_', title: '볼링 가이드 글' },
  equipment: { path: '/equipment', title: '볼링 용품' },
  competitions: { path: '/competitions', title: '대회 정보' },
  community: { path: '/community', title: '커뮤니티' },
  about: { path: '/about', title: '서비스 소개' },
  trial: { path: '/trial', title: '볼링장 체험 소개' },
  average: { path: '/tools/average', title: '볼링 평균 계산기' },
  team_results: { path: '/centers/_/tournaments/_/leaderboard', title: '리그 팀 결과' },
  individual_results: { path: '/centers/_/tournaments/_/individual-leaderboard', title: '리그 개인 결과' },
  round_results: { path: '/centers/_/tournaments/_/rounds/_/results', title: '회차 경기 결과' },
  finale_results: { path: '/centers/_/tournaments/_/grand-finale-leaderboard', title: '왕중왕전 결과' },
  king_results: { path: '/centers/_/tournaments/_', title: '킹퍼펙트 공개 결과' },
} as const;
export type AnalyticsPage = keyof typeof ANALYTICS_PAGES;
export type AnalyticsConfig = { enabled: boolean; measurementId: string | null };
export type PageViewMessage = { type: 'BM_PAGE_VIEW'; page: AnalyticsPage; sequence: number };
export const FUNNEL_EVENTS = {
  signup_start: { path: '/register', title: '회원가입 시작' },
  signup_complete: { path: '/register', title: '회원가입 완료' },
  trial_application_start: { path: '/trial/apply', title: '무료 체험 신청 시작' },
  trial_application_complete: { path: '/trial/apply', title: '무료 체험 신청 완료' },
} as const;
export type FunnelEvent = keyof typeof FUNNEL_EVENTS;
export type FunnelMessage = { type: 'BM_FUNNEL_EVENT'; event: FunnelEvent; sequence: number };
export type AnalyticsMessage = PageViewMessage | FunnelMessage;
export const ANALYTICS_ORIGIN = PUBLIC_ORIGIN;

export function analyticsConfig(env: Record<string, string | undefined> = process.env): AnalyticsConfig {
  const id = env.GA4_MEASUREMENT_ID || '';
  const enabled = env.NODE_ENV === 'production' && env.GA4_ENABLED === 'true'
    && env.GA4_ENVIRONMENT === 'production' && env.GA4_ENHANCED_MEASUREMENT_DISABLED === 'true'
    && /^G-[A-Z0-9]{6,20}$/.test(id);
  return { enabled, measurementId: enabled ? id : null };
}

export function analyticsOriginAllowed(origin: string): boolean {
  return origin === ANALYTICS_ORIGIN;
}

export function analyticsEventRoute(pathname: string): boolean {
  return pathname === '/register' || pathname === '/login' || pathname === '/trial/apply';
}

export function validFunnelEvent(event: unknown, pathname: string): event is FunnelEvent {
  if (event === 'signup_complete') return pathname === '/' || pathname === '/login';
  if (event === 'signup_start') return pathname === '/register';
  return (event === 'trial_application_start' || event === 'trial_application_complete') && pathname === '/trial/apply';
}

const fixed: Record<string, AnalyticsPage> = {
  '/': 'home', '/guide': 'guides', '/equipment': 'equipment', '/competitions': 'competitions',
  '/community': 'community', '/about': 'about', '/trial': 'trial', '/tools/average': 'average',
};
const segment = '[A-Za-z0-9_-]{1,80}';
const base = `/centers/${segment}/tournaments/${segment}`;
const resultPatterns: Partial<Record<AnalyticsPage, RegExp>> = {
  team_results: new RegExp(`^${base}/leaderboard$`),
  individual_results: new RegExp(`^${base}/individual-leaderboard$`),
  round_results: new RegExp(`^${base}/rounds/${segment}/results$`),
  finale_results: new RegExp(`^${base}/grand-finale-leaderboard$`),
  king_results: new RegExp(`^${base}$`),
};

export function analyticsPage(pathname: string, publicResult?: string | null): AnalyticsPage | null {
  if (/[?#%\\\u0000-\u0020]/.test(pathname) || pathname.includes('//')) return null;
  if (Object.hasOwn(fixed, pathname)) return fixed[pathname];
  if (/^\/guide\/[a-z0-9-]{1,120}$/.test(pathname)) return 'guide';
  const key = publicResult as AnalyticsPage;
  return publicResult && Object.hasOwn(resultPatterns, key) && resultPatterns[key]?.test(pathname) ? key : null;
}

export function pageViewPayload(page: AnalyticsPage) {
  const p = ANALYTICS_PAGES[page];
  return { page_location: ANALYTICS_ORIGIN + p.path, page_title: p.title, page_referrer: '' };
}

export function validPageViewMessage(value: unknown): value is PageViewMessage {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return Object.keys(v).sort().join(',') === 'page,sequence,type' && v.type === 'BM_PAGE_VIEW'
    && typeof v.page === 'string' && Object.hasOwn(ANALYTICS_PAGES, v.page)
    && Number.isSafeInteger(v.sequence) && (v.sequence as number) > 0 && (v.sequence as number) < 1e9;
}
