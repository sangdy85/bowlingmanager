import Link from 'next/link';
import type { Metadata } from 'next';
import { PUBLIC_ORIGIN } from '@/lib/public-web';
import styles from '@/components/public/Public.module.css';

export const metadata: Metadata = { title: '볼링장 무료 체험 | 볼링매니저', description: '볼링장 대회 운영과 결과 공유 기능을 알아보고 무료 체험을 신청하세요.', alternates: { canonical: PUBLIC_ORIGIN + '/trial' } };
export const dynamic = 'force-dynamic';

function configuredInteger(value: string | undefined, maximum: number) {
  if (!value || !/^[1-9][0-9]{0,7}$/.test(value)) return null;
  const number = Number(value);
  return number <= maximum ? number : null;
}

export default function TrialIntroduction() {
  const days = configuredInteger(process.env.BOWLING_TRIAL_DAYS, 365);
  const price = configuredInteger(process.env.BOWLING_TRIAL_MONTHLY_PRICE_KRW, 99_999_999);
  return <article className={`${styles.surface} ${styles.article}`}>
    <h1>볼링장 운영을 무료로 체험하세요</h1>
    <p className="text-lg">상주리그부터 챔프전·이벤트전까지, 참가자·레인 배정·점수·결과를 한곳에서 관리할 수 있습니다.</p>
    <p><Link href="/trial/apply" className="btn btn-primary">무료 체험 신청</Link></p>
    <h2>어떤 기능을 이용하나요?</h2>
    <ul><li>대회별 참가자와 회차·레인 배정 관리</li><li>경기 점수 입력과 기존 기준에 따른 순위표 확인</li><li>공개 결과 링크·QR 공유와 결과표 다운로드</li><li>관리자가 최종 확인하는 BAND 공지 공유</li></ul>
    <h2>체험 시작 절차</h2>
    <ol><li>이메일 인증을 마친 계정으로 볼링장과 운영 목적을 알려주세요.</li>
      <li>운영자가 볼링장과 담당자를 확인하고 관리자 초대를 전달합니다.</li>
      <li>받은 초대로 관리자 연결을 신청하세요. 연결 승인 후 볼링장 운영 메뉴를 이용할 수 있습니다.</li></ol>
    <p>{days ? `무료 체험 기간은 ${days}일입니다. ` : '체험 기간과 제공 범위는 운영자가 검토 후 안내합니다. '}
      {price ? `체험 이후 안내 요금은 월 ${price.toLocaleString('ko-KR')}원입니다. ` : ''}
      신청 시 결제 정보가 필요하지 않습니다.</p>
    <p><Link href="/guide?tab=service">서비스 이용방법 보기 →</Link></p>
    <p><Link href="/centers">볼링장·대회 둘러보기</Link> · <Link href="/inquiry">이용 문의 안내</Link></p>
  </article>;
}
