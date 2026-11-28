import { createHash } from 'node:crypto';
import { analyticsConfig, ANALYTICS_ORIGIN } from '@/lib/analytics-policy';
import { analyticsFrameScript } from '@/lib/analytics-frame';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const config = analyticsConfig();
  const url = new URL(request.url);
  if (!config.enabled || !config.measurementId || url.search
    || request.headers.get('host') !== new URL(ANALYTICS_ORIGIN).host) {
    return new Response('Not found', { status: 404, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' } });
  }
  const script = analyticsFrameScript(config.measurementId);
  const digest = createHash('sha256').update(script).digest('base64');
  return new Response(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>방문 분석</title><meta name="robots" content="noindex,nofollow"></head><body><script>${script}</script></body></html>`, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow',
      'Content-Security-Policy': `default-src 'none'; script-src 'sha256-${digest}' https://www.googletagmanager.com; connect-src https://*.google-analytics.com https://www.google-analytics.com; img-src https://*.google-analytics.com; frame-ancestors ${ANALYTICS_ORIGIN}; base-uri 'none'; form-action 'none'`,
    },
  });
}
