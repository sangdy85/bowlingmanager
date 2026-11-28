'use client';
import { useRef, useState } from 'react';
import { resultAnalyticsMarker, resultShareUrl, type ResultShareTarget, type ResultVisibility } from '@/lib/result-share';
import styles from './ResultShareControl.module.css';

function ResultSharePanel({ target, visibility, url, trackPublicView }: { target: ResultShareTarget; visibility: ResultVisibility; url: string; trackPublicView: boolean }) {
  const [message, setMessage] = useState('');
  const [qr, setQr] = useState('');
  const [showQr, setShowQr] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fallback, setFallback] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setMessage('결과 링크를 복사했습니다.'); }
    catch { setFallback(true); setMessage('아래 링크를 선택해 복사해주세요.'); requestAnimationFrame(() => { input.current?.focus(); input.current?.select(); }); }
  };
  const toggleQr = async () => {
    if (showQr) { setShowQr(false); return; }
    if (qr) { setShowQr(true); return; }
    setBusy(true);
    try {
      const QRCode = await import('qrcode');
      const data = await QRCode.toDataURL(url, { width: 320, margin: 4, errorCorrectionLevel: 'M', color: { dark: '#10283eff', light: '#ffffffff' } });
      setQr(data); setShowQr(true); setMessage('이 기기에서 QR 코드를 만들었습니다.');
    } catch { setMessage('QR 생성에 실패했습니다. 링크 복사를 이용해주세요.'); }
    finally { setBusy(false); }
  };
  return <section aria-label="대회 결과 공유" className={styles.panel} data-bm-public-result={visibility === 'public' && trackPublicView ? resultAnalyticsMarker(target.kind) : undefined} data-result-visibility={visibility}>
    <div className={styles.row}><div>
      <p className={styles.intro}>{visibility === 'public' ? '볼링매니저로 운영된 대회입니다.' : '관리자용 비공개 결과 링크'}</p>
      <p className={styles.note}>{visibility === 'public' ? <>공개된 결과를 링크·QR로 함께 확인하세요. <a href="/trial">볼링장 무료 체험 소개 →</a></> : '링크와 QR은 공개 권한을 바꾸지 않습니다. 대상 센터의 기존 관리 권한이 필요합니다.'}</p>
    </div><div className={styles.actions}><button type="button" onClick={copy}>결과 링크 복사</button><button type="button" onClick={toggleQr} disabled={busy} aria-expanded={showQr}>{busy ? 'QR 만드는 중…' : showQr ? 'QR 닫기' : 'QR 코드 보기'}</button></div></div>
    {message && <p role="status" className={styles.status}>{message}</p>}
    {fallback && <input ref={input} className={styles.url} aria-label="복사할 결과 링크" readOnly value={url} onFocus={e => e.currentTarget.select()} />}
    {showQr && qr && <div className={styles.qrPanel}>
      {/* Data URL generated locally; Next image optimization would require a server round-trip. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={qr} width={320} height={320} alt={visibility === 'public' ? '공개 대회 결과 링크 QR 코드' : '기존 관리자 권한이 필요한 결과 링크 QR 코드'} />
      <div><p>{visibility === 'public' ? '휴대폰 카메라로 스캔하면 이 결과 화면으로 이동합니다. 결과가 정정되면 같은 링크에 반영됩니다.' : '스캔한 기기에도 기존 센터 관리 권한이 있어야 비공개 결과를 볼 수 있습니다.'}</p><a href={qr} download="bowlingmanager-result-qr.png">QR 이미지 저장</a></div>
    </div>}
  </section>;
}

export default function ResultShareControl({ target, visibility, trackPublicView = true }: { target: ResultShareTarget; visibility: ResultVisibility; trackPublicView?: boolean }) {
  const url = resultShareUrl(target);
  return url ? <ResultSharePanel key={url + ':' + visibility} target={target} visibility={visibility} url={url} trackPublicView={trackPublicView} /> : null;
}
