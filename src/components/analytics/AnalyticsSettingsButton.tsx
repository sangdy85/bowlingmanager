'use client';
import { CONSENT_OPEN_EVENT } from '@/lib/analytics-consent';
import styles from './Analytics.module.css';

export default function AnalyticsSettingsButton() {
  return <button type="button" className={styles.settingsButton} onClick={() => window.dispatchEvent(new Event(CONSENT_OPEN_EVENT))}>방문 분석 설정</button>;
}
