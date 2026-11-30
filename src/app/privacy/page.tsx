import Link from 'next/link';
import AnalyticsSettingsButton from '@/components/analytics/AnalyticsSettingsButton';
import { analyticsConfig } from '@/lib/analytics-policy';
import styles from '@/components/public/Public.module.css';
import PublicNav from '@/components/public/PublicNav';
import { ADS_EXECUTION_ENABLED, PUBLIC_ORIGIN } from '@/lib/public-web';
import { PUBLIC_CONTACT_EMAIL, PUBLIC_CONTACT_HREF } from '@/lib/public-contact';

export const metadata = {
  alternates: { canonical: `${PUBLIC_ORIGIN}/privacy` },
  title: '개인정보처리방침 | BowlingManager',
  description: 'BowlingManager 서비스의 개인정보 수집, 이용 목적, 구글 애드센스 쿠키 사용 고지 및 보호 정책 안내입니다.',
};

export default function PrivacyPolicy() {
  return (
    <div className={`${styles.surface} ${styles.article}`}>
      <PublicNav />
      <div className="border-b border-slate-200 pb-6 mb-8">
        <span className="text-xs font-bold text-blue-600 uppercase tracking-wider block mb-1">LEGAL & PRIVACY</span>
        <h1 className="text-3xl md:text-4xl font-black text-slate-900 tracking-tight">개인정보처리방침</h1>
        <p className="text-slate-500 text-sm mt-2">
          BowlingManager(이하 본 서비스)는 이용자의 개인정보 및 권익을 보호하고 관련 법령을 준수하기 위해 최선을 다하고 있습니다.
        </p>
      </div>

      <section className="space-y-8 text-sm leading-relaxed text-slate-700">
        <div id="analytics" className="rounded-2xl border border-slate-200 bg-slate-50 p-6 scroll-mt-24">
          <h2 className="text-xl font-bold mb-3">선택적 방문 분석 안내</h2>
          <p>{analyticsConfig().enabled ? 'Google Analytics 4는 이 브라우저에서 동의한 경우에만 공개 페이지 방문과 회원가입·무료 체험 신청의 시작 및 완료 통계를 분석합니다.' : '현재 Google Analytics 4 방문 분석은 비활성화 상태입니다. 분석 스크립트를 로드하거나 Google로 방문 분석 데이터를 보내지 않습니다.'}</p>
          <p>분석을 활성화하는 경우에도 동의 전에는 Google 분석 스크립트를 불러오지 않습니다. 동의하지 않거나 철회해도 로그인·회원가입·경기 운영 기능은 그대로 이용할 수 있습니다.</p>
          <p>동의 시 공개 페이지 유형, 방문 시간 등 방문 통계와 Google 분석용 브라우저·기기 정보 및 분석 쿠키의 익명 식별자가 Google에 전달될 수 있습니다. 회원·센터·대회 ID, 이름·이메일·연락처, 점수표, 인증·공유 토큰, URL 검색값·이전 페이지 주소는 분석에 전달하지 않습니다. 서버 접속 로그와 경기 기록 집계는 이 선택적 분석과 별개입니다.</p>
          <p>분석 동의 선택은 이 브라우저의 로컬 저장소에 최대 180일 저장됩니다. 철회하면 분석 화면과 추가 측정을 중단하고 이 서비스의 해당 GA4 쿠키를 삭제합니다. 이미 전송한 정보의 소급 삭제를 뜻하지는 않습니다.</p>
          <p>실제 수집을 시작하기 전에 운영자는 Google 처리 지역·국외 이전 안내, 보관 기간, 계정 설정과 문의·삭제 요청 절차를 확정해 이 고지를 보완해야 합니다.</p>
          <AnalyticsSettingsButton />
        </div>
        <div id="bowling-trial" className="rounded-2xl border border-slate-200 bg-slate-50 p-6 scroll-mt-24">
          <h2 className="text-xl font-bold mb-3">볼링장 무료 체험 신청 정보</h2>
          <p>체험 신청 검토, 담당자 확인, 진행 안내를 위해 계정과 신청을 연결하고 볼링장 이름, 운영 목적, 선택한 연락 방법을 보관합니다. 계정 이메일을 선택하면 인증된 기존 이메일을 사용합니다. 전화를 선택하면 입력한 전화번호를 신청에 보관합니다.</p>
          <p>최고 관리자만 연락처와 신청 내용을 검토합니다. 동의하지 않으면 체험 신청을 접수할 수 없습니다. 다른 서비스는 계속 이용할 수 있습니다.</p>
          <p>신청은 접수일로부터 90일 보관합니다. 로그인 후 <Link href="/trial/apply">내 신청 상태</Link>에서 직접 삭제할 수 있습니다. 별도로 발급된 관리자 초대와 관리자 연결은 관리자 초대·승인 절차에서 관리됩니다.</p>
        </div>
        <div>
          <h3 className="text-lg font-extrabold text-slate-900 mb-3 border-l-4 border-blue-600 pl-3">
            1. 수집하는 개인정보 항목 및 수집 방법
          </h3>
          <p className="mb-2">회사는 회원가입, 고객 문의, 서비스 제공을 위해 아래와 같은 필요한 개인정보를 수집하고 있습니다.</p>
          <ul className="list-disc ml-6 space-y-1 text-slate-600">
            <li><strong>필수 수집 항목</strong>: 이메일 주소, 비밀번호, 닉네임/이름, 사용자 역할(일반/관리자)</li>
            <li><strong>소셜 가입 시</strong>: 구글/네이버/카카오 고유 식별자(ID), 프로필 이메일, 닉네임(카카오)</li>
            <li><strong>서비스 이용 과정 자동 생성 항목</strong>: IP 주소, 서비스 방문 및 이용 기록, 접속 로그, 쿠키(Cookie), 기기 브라우저 정보</li>
          </ul>
        </div>

        <div>
          <h3 className="text-lg font-extrabold text-slate-900 mb-3 border-l-4 border-blue-600 pl-3">
            2. 개인정보의 수집 및 이용 목적
          </h3>
          <p className="mb-2">수집된 개인정보는 다음의 목적 이외의 용도로는 사용되지 않으며, 이용 목적이 변경될 시 사전 동의를 구할 예정입니다.</p>
          <ul className="list-disc ml-6 space-y-1 text-slate-600">
            <li><strong>본인 확인 및 서비스 관리</strong>: 회원제 서비스 제공, 개인 스코어 아카이빙, 동호회 및 대회 리더보드 연동</li>
            <li><strong>고객 지원</strong>: 1:1 고객 문의 응대, 공지사항 전달, 서비스 이용 관련 안내</li>
            <li><strong>서비스 분석 및 품질 향상</strong>: 서비스 접속 빈도 파악, 맞춤형 정보 제공 및 서비스 이용 통계 분석</li>
          </ul>
        </div>

        <div><h2>사진 인식·모바일 알림·공개 계산기</h2><p>AI 점수판 인식 기능은 요청한 이미지와 인식에 필요한 정보를 Google Gemini 서비스에 전송합니다. 저장 전 인식 결과를 확인하세요. 모바일 푸시에는 등록한 기기 토큰이 사용되며 Firebase Cloud Messaging을 통해 전달됩니다.</p><p>카카오톡 공유를 사용하면 공유할 제목·설명·링크와 앱에서 만든 공유 카드 이미지가 카카오 서버로 전송됩니다.</p><p>공개 평균 계산기에 입력한 점수는 브라우저에서만 계산하며 저장하거나 서버·분석도구로 전송하지 않습니다.</p></div>
        <div className="bg-slate-50 p-6 rounded-2xl border border-slate-200 space-y-3">
          <h3 className="text-lg font-extrabold text-blue-900 mb-2 border-l-4 border-blue-600 pl-3">
            3. Google AdSense 및 제3자 광고 쿠키 안내
          </h3>
          {!ADS_EXECUTION_ENABLED && <p className="text-slate-700 text-sm leading-relaxed">현재 사이트에서는 광고 스크립트를 실행하지 않습니다. 아래 안내는 Google AdSense 광고가 제공되는 경우에 적용됩니다.</p>}
          <p className="text-slate-700 text-sm leading-relaxed">
            Google AdSense 광고가 제공되는 경우, Google과 광고 파트너는 아래와 같이 광고 쿠키를 사용할 수 있습니다.
          </p>
          <ul className="list-disc ml-6 space-y-2 text-slate-600 text-xs md:text-sm">
            <li>
              <strong>제3자 광고 사업자</strong>: Google을 포함한 제3자 광고 사업자는 쿠키를 사용하여 사용자의 이전 웹사이트 방문 기록을 바탕으로 광고를 제공할 수 있습니다.
            </li>
            <li>
              <strong>Google 광고 쿠키</strong>: 구글은 광고 쿠키를 사용하여 본 사이트 및 인터넷상의 다른 사이트 방문 정보를 기반으로 사용자에게 적절한 광고를 제공할 수 있습니다.
            </li>
            <li>
              <strong>맞춤형 광고 수신 거부 (Opt-Out)</strong>: 이용자는 구글 광고 설정 페이지(
              <a
                href="https://adssettings.google.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 underline font-bold"
              >
                https://adssettings.google.com
              </a>
              )를 방문하여 맞춤형 광고 게재 기능을 언제든지 거부(비활성화)하실 수 있습니다. 또는 네트워크 광고 이니셔티브(
              <a
                href="https://www.aboutads.info/choices"
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-600 underline font-bold"
              >
                www.aboutads.info
              </a>
              ) 웹사이트를 통해 참여하는 제3자 광고 사업자의 맞춤형 광고 사용을 관리할 수 있습니다.
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-lg font-extrabold text-slate-900 mb-3 border-l-4 border-blue-600 pl-3">
            4. 쿠키(Cookie)의 설치·운영 및 거부 방법
          </h3>
          <p className="text-slate-600 mb-2">
            이용자는 웹 브라우저의 옵션을 설정함으로써 모든 쿠키를 허용하거나, 쿠키가 저장될 때마다 확인을 거치거나, 모든 쿠키의 저장을 거부할 수 있습니다.
          </p>
          <div className="bg-slate-100 p-4 rounded-xl text-xs text-slate-600">
            <strong>설정 방법 (Chrome 예시)</strong>: 웹 브라우저 상단 설정 ➜ 개인정보 보호 및 보안 ➜ 쿠키 및 기타 사이트 데이터 ➜ 쿠키 차단 옵션 선택
          </div>
        </div>

        <div>
          <h3 className="text-lg font-extrabold text-slate-900 mb-3 border-l-4 border-blue-600 pl-3">
            5. 개인정보의 보유 및 파기 절차
          </h3>
          <p className="text-slate-600">
            계정 설정에서 회원 탈퇴를 요청할 수 있습니다. 소유 중인 활성 팀이 있으면 소유권 이전 또는 팀 정리가 먼저 필요할 수 있습니다. 삭제 처리 결과는 화면에서 확인할 수 있으며, 개인정보 처리에 관한 문의는 문의 게시판에서 접수할 수 있습니다.
          </p>
        </div>

        <div>
          <h3 className="text-lg font-extrabold text-slate-900 mb-3 border-l-4 border-blue-600 pl-3">
            6. 이용자의 권리와 행사 방법
          </h3>
          <p className="text-slate-600">
            이용자는 언제든지 본인의 개인정보 열람, 정지, 수정, 삭제(회원 탈퇴)를 요구할 수 있으며, 서비스 내 [계정 설정] 또는 [고객 문의] 페이지를 통해 신청하시면 지체 없이 처리해 드립니다.
          </p>
        </div>

        <div>
          <h3 className="text-lg font-extrabold text-slate-900 mb-3 border-l-4 border-blue-600 pl-3">
            7. 개인정보 보호책임자 및 담당자 안내
          </h3>
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-1 text-slate-700">
            <p><strong>서비스</strong>: BowlingManager</p>
            <p><strong>문의 이메일</strong>: <a href={PUBLIC_CONTACT_HREF} className="text-blue-600 underline">{PUBLIC_CONTACT_EMAIL}</a> · 비회원 문의 가능</p>

            <p><strong>고객지원 페이지</strong>: <Link href="/inquiry" className="text-blue-600 underline">1:1 문의하기 센터 바로가기</Link></p>
          </div>
        </div>

        <div className="pt-8 border-t border-slate-200 flex flex-wrap justify-between items-center text-xs text-slate-400">
          <p>문서 편집: 2026년 10월 30일</p>
          <div className="flex gap-4">
            <Link href="/terms" className="hover:underline">이용약관</Link>
            <Link href="/disclaimer" className="hover:underline">책임 한계 및 법적 고지</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
