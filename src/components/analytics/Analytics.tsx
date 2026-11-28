'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { analyticsEventRoute, analyticsOriginAllowed, analyticsPage, ANALYTICS_ORIGIN, validFunnelEvent, type AnalyticsConfig, type FunnelEvent } from '@/lib/analytics-policy';
import { ANALYTICS_FUNNEL_EVENT } from '@/lib/analytics-events';
import { CONSENT_KEY, CONSENT_OPEN_EVENT, newConsent, parseConsent, type AnalyticsConsent } from '@/lib/analytics-consent';
import { createPageViewSession } from '@/lib/analytics-session';
import styles from './Analytics.module.css';

function readConsent() {
  try { return parseConsent(localStorage.getItem(CONSENT_KEY)); } catch { return null; }
}

function clearAnalyticsCookies(measurementId: string | null) {
  if (!measurementId || !analyticsOriginAllowed(location.origin)) return;
  const names = ['_ga', '_ga_' + measurementId.slice(2)];
  for (const name of names) for (const domain of ['', '; Domain=www.bowlingmanager.co.kr', '; Domain=bowlingmanager.co.kr']) {
    document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax; Secure${domain}`;
  }
}

export default function Analytics({ config }: { config: AnalyticsConfig }) {
  const pathname = usePathname();
  const [consent, setConsent] = useState<AnalyticsConsent | null>(null);
  const [open, setOpen] = useState(false);
  const [available, setAvailable] = useState(false);
  const [publicMarker, setPublicMarker] = useState<string | null>(null);
  const [storageError, setStorageError] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);
  const ready = useRef(false);
  const permission = useRef(false);
  const current = useRef({ pathname, marker: null as string | null });
  const dialog = useRef<HTMLDivElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);
  const prompted = useRef(false);
  const pendingEvents = useRef<{ event: FunnelEvent; pathname: string }[]>([]);
  const signupChecked = useRef<string | null>(null);
  const session = useRef<ReturnType<typeof createPageViewSession> | null>(null);
  if (!session.current) session.current = createPageViewSession(message => {
    if (!ready.current || !frame.current?.contentWindow) return false;
    frame.current.contentWindow.postMessage(message, ANALYTICS_ORIGIN);
    return true;
  }, () => { const saved = readConsent(); return permission.current && saved?.choice === 'accepted' && saved.scope === 'production'; });

  useEffect(() => {
    setAvailable(config.enabled && analyticsOriginAllowed(location.origin));
    setConsent(readConsent());
    const show = () => { lastFocus.current = document.activeElement as HTMLElement; setOpen(true); };
    const sync = (event: StorageEvent) => {
      if (event.key === CONSENT_KEY || event.key === null) setConsent(readConsent());
    };
    window.addEventListener(CONSENT_OPEN_EVENT, show);
    window.addEventListener('storage', sync);
    return () => { window.removeEventListener(CONSENT_OPEN_EVENT, show); window.removeEventListener('storage', sync); };
  }, [config.enabled]);

  useEffect(() => {
    const syncMarker = () => {
      const marker = document.querySelector<HTMLElement>('[data-bm-public-result]')?.dataset.bmPublicResult || null;
      current.current = { pathname, marker };
      setPublicMarker(marker);
      const saved = readConsent();
      if (available && !prompted.current && (!saved || saved.scope !== 'production') && (analyticsPage(pathname, marker) || analyticsEventRoute(pathname))) {
        prompted.current = true;
        setOpen(true);
      }
    };
    syncMarker();
    // OFF/private pages must not observe fast-changing score/race/admin DOM.
    const resultPages = ['team_results', 'individual_results', 'round_results', 'finale_results', 'king_results'];
    if (!available || !resultPages.some(marker => analyticsPage(pathname, marker) === marker)) return;
    const observer = new MutationObserver(syncMarker);
    observer.observe(document.getElementById('main-content') || document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-bm-public-result'] });
    return () => observer.disconnect();
  }, [pathname, available]);

  const eligible = available && (!!analyticsPage(pathname, publicMarker) || analyticsEventRoute(pathname));
  const permitted = eligible && consent?.choice === 'accepted' && consent.scope === 'production';
  permission.current = permitted;

  useEffect(() => {
    if (!permitted) {
      ready.current = false;
      session.current?.reset();
      pendingEvents.current = [];
      signupChecked.current = null;
      return;
    }
    session.current?.track(current.current.pathname, current.current.marker);
  }, [pathname, permitted, publicMarker]);

  useEffect(() => {
    const receive = (input: Event) => {
      const event = (input as CustomEvent<unknown>).detail;
      const path = location.pathname;
      const saved = readConsent();
      if (!permission.current || saved?.choice !== 'accepted' || saved.scope !== 'production' || !validFunnelEvent(event, path)) return;
      if (!ready.current) {
        if (pendingEvents.current.length < 8 && !pendingEvents.current.some(item => item.event === event && item.pathname === path)) {
          pendingEvents.current.push({ event, pathname: path });
        }
      } else session.current?.funnel(event, path);
    };
    window.addEventListener(ANALYTICS_FUNNEL_EVENT, receive);
    return () => window.removeEventListener(ANALYTICS_FUNNEL_EVENT, receive);
  }, []);

  const checkSignup = useCallback((path: string) => {
    if (!permission.current || !ready.current || (path !== '/' && path !== '/login') || signupChecked.current === path) return;
    const saved = readConsent();
    if (saved?.choice !== 'accepted' || saved.scope !== 'production') return;
    signupChecked.current = path;
    void fetch('/api/analytics/signup-complete', { method: 'POST', credentials: 'same-origin', referrerPolicy: 'no-referrer' })
      .then(response => {
        if (response.status === 204 && location.pathname === path) session.current?.funnel('signup_complete', path);
      }).catch(() => { if (signupChecked.current === path) signupChecked.current = null; });
  }, []);

  useEffect(() => {
    if (signupChecked.current !== pathname) signupChecked.current = null;
    if (permitted) checkSignup(pathname);
  }, [pathname, permitted, checkSignup]);

  useEffect(() => {
    if (!consent) return;
    let timer: number;
    const expire = () => {
      const remaining = consent.expiresAt - Date.now();
      if (remaining <= 0) { permission.current = false; setConsent(null); }
      else timer = window.setTimeout(expire, Math.min(2147483647, remaining));
    };
    expire();
    return () => window.clearTimeout(timer);
  }, [consent]);

  const close = useCallback(() => { setOpen(false); lastFocus.current?.focus(); }, []);
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialog.current?.focus();
    const keys = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { close(); return; }
      if (e.key !== 'Tab' || !dialog.current) return;
      const nodes = Array.from(dialog.current.querySelectorAll<HTMLElement>('a[href],button:not([disabled])'));
      if (!nodes.length) return;
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', keys);
    return () => { document.body.style.overflow = previousOverflow; document.removeEventListener('keydown', keys); };
  }, [open, close]);

  const choose = (choice: AnalyticsConsent['choice']) => {
    if (choice === 'declined' || consent?.choice !== 'accepted') {
      permission.current = false;
      ready.current = false;
      session.current?.reset();
    }
    const value = newConsent(choice, Date.now(), available ? 'production' : 'preview');
    try { localStorage.setItem(CONSENT_KEY, JSON.stringify(value)); setStorageError(false); setConsent(value); }
    catch { setStorageError(true); setConsent(null); return; }
    if (choice === 'declined') clearAnalyticsCookies(config.measurementId);
    close();
  };

  return <>
    {permitted && <iframe ref={frame} title="동의한 방문 분석" src="/analytics/frame" sandbox="allow-scripts allow-same-origin" referrerPolicy="no-referrer" className={styles.frame} aria-hidden="true" tabIndex={-1} onLoad={() => {
      ready.current = true;
      session.current?.track(current.current.pathname, current.current.marker);
      const path = location.pathname;
      for (const item of pendingEvents.current) {
        if (item.pathname === path) session.current?.funnel(item.event, path);
      }
      pendingEvents.current = [];
      checkSignup(path);
    }} />}
    {open && <div className={styles.backdrop} onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-labelledby="analytics-consent-title" aria-describedby="analytics-consent-description" tabIndex={-1} className={styles.dialog}>
        <h2 id="analytics-consent-title">방문 분석 설정</h2>
        <p id="analytics-consent-description">공개 페이지 방문과 회원가입·무료 체험 신청의 시작 및 완료 통계를 Google Analytics 4로 분석하는 데 동의하시나요? 동의하지 않아도 모든 서비스를 이용할 수 있습니다.</p>
        <p>분석이 활성화된 경우에만 Google 분석 도구와 분석 쿠키를 사용합니다. 회원 이름·회원/센터/대회 ID·점수표·인증 코드·URL 검색값은 보내지 않고, 공개 페이지 유형으로 정리합니다.</p>
        <div className={styles.status} role="status">{available ? '방문 분석 사용 가능' : '현재 이 환경에서는 방문 분석이 꺼져 있습니다. 설정 선택만 저장됩니다.'}<br />현재 선택: {consent?.choice === 'accepted' ? '동의' : consent?.choice === 'declined' ? '거부' : '선택 전'}</div>
        <p>선택은 이 브라우저에 최대 180일 보관됩니다. 하단의 방문 분석 설정에서 언제든 거부·철회할 수 있습니다. <a href="/privacy#analytics">개인정보처리방침 확인</a></p>
        {storageError && <p role="alert">브라우저에 선택을 저장하지 못해 분석을 시작하지 않았습니다.</p>}
        <div className={styles.actions}><button type="button" onClick={() => choose('declined')}>{consent?.choice === 'accepted' ? '동의 철회' : '동의하지 않음'}</button><button type="button" className={styles.accept} onClick={() => choose('accepted')}>분석에 동의</button></div>
        <button type="button" className={styles.close} onClick={close}>닫기</button>
      </div>
    </div>}
  </>;
}
