# 카카오 로그인 · 카카오톡 공유 설정

카카오 키가 없으면 카카오 버튼은 웹과 앱 모두 자동으로 숨겨집니다. 아래 설정을 마치고 키를 넣으면 켜집니다.

## 1. Kakao Developers 앱 만들기

1. <https://developers.kakao.com> → 내 애플리케이션 → 애플리케이션 추가 (앱 이름: 볼링매니저).
2. **앱 키** 화면에서 4가지 값을 확인합니다.
   - 앱 ID (숫자) → 서버 `KAKAO_APP_ID`
   - REST API 키 → 서버 `KAKAO_CLIENT_ID`
   - JavaScript 키 → 웹 빌드 `NEXT_PUBLIC_KAKAO_JS_KEY`
   - 네이티브 앱 키 → 앱 빌드 `KAKAO_NATIVE_APP_KEY`
3. **보안** → Client Secret 코드 생성 후 "사용함" → 서버 `KAKAO_CLIENT_SECRET`.

## 2. 플랫폼 등록 (앱 설정 → 플랫폼)

| 플랫폼 | 값 |
| --- | --- |
| Web | 사이트 도메인 `https://www.bowlingmanager.co.kr`, `https://bowlingmanager.co.kr` (개발 시 `http://localhost:3000`) |
| Android | 패키지명 `kr.co.bowlingmanager.app`, 키 해시 (아래 참고) |
| iOS | 번들 ID (iOS 출시 스레드에서 정한 값과 동일하게) |

Android 키 해시는 **디버그 키, 업로드 키, Google Play 앱 서명 키** 세 개 모두 등록해야 합니다.
Play Console → 앱 무결성 → 앱 서명 키 인증서의 SHA-1을 아래처럼 변환합니다.

```shell
echo <SHA1 콜론 포함 값> | xxd -r -p | openssl base64
# 로컬 keystore라면
keytool -exportcert -alias <alias> -keystore <keystore 경로> | openssl sha1 -binary | openssl base64
```

## 3. 카카오 로그인 켜기 (제품 설정 → 카카오 로그인)

1. 활성화 설정 **ON**.
2. Redirect URI: `https://www.bowlingmanager.co.kr/api/auth/callback/kakao`
   (도메인이 둘이면 `https://bowlingmanager.co.kr/api/auth/callback/kakao`도 추가, 개발 시 `http://localhost:3000/api/auth/callback/kakao`).
3. **동의항목**: 닉네임(필수), **카카오계정(이메일) 필수 동의**.
   - 볼링매니저 계정은 이메일로 연결되므로 이메일이 꼭 필요합니다. 이메일 없이 로그인하면 "이메일 제공 동의가 필요합니다" 안내가 뜹니다.
   - 이메일 항목을 필수로 받으려면 **비즈 앱 전환**(앱 설정 → 비즈니스)이 필요합니다. 개인 개발자도 사업자 없이 비즈 앱으로 전환할 수 있습니다.

같은 이메일로 이미 Google/네이버/이메일 가입한 사람이 카카오로 로그인하면 기존 계정으로 들어갑니다. 카카오가 "인증된 이메일"이라고 확인한 경우에만 연결합니다.

## 4. 카카오톡 공유

- 별도 활성화는 필요 없고, 2번의 Web 도메인 등록만 되어 있으면 됩니다.
- 공유 메시지의 링크는 모두 `https://www.bowlingmanager.co.kr/...` 입니다 (초대: `/invite/team/{코드}`, 공지·결과: `/team/{팀ID}`). Android에서는 기존 App Links 설정 덕분에 초대 링크가 앱으로 열립니다.
- 기본 썸네일은 `public/images/kakao-share.png` 입니다. 앱의 초대 카드·결과 카드는 카드 이미지를 카카오 서버에 올려 썸네일로 씁니다.

## 5. 서버(.env)

```env
KAKAO_CLIENT_ID="REST API 키"
KAKAO_CLIENT_SECRET="Client Secret"
KAKAO_APP_ID="숫자 앱 ID"
NEXT_PUBLIC_KAKAO_JS_KEY="JavaScript 키"
```

`NEXT_PUBLIC_KAKAO_JS_KEY`는 빌드 시점에 들어가므로 값을 바꾼 뒤 `npm run build`를 다시 해야 합니다.
앱 로그인(`POST /api/mobile/v1/auth/kakao`)은 앱이 보낸 카카오 토큰이 **이 앱 ID로 발급된 토큰인지** 카카오에 확인한 뒤에만 로그인시킵니다.

## 6. 앱 빌드

Android: 네이티브 앱 키를 dart-define으로 넘기면 Gradle이 로그인 리다이렉트 스킴(`kakao{키}://oauth`)도 자동으로 설정합니다.

```shell
cd mobile
flutter build appbundle --release --dart-define=KAKAO_NATIVE_APP_KEY=<네이티브 앱 키>
```

iOS: dart-define에 더해 `mobile/ios/Flutter/Kakao.xcconfig` 파일을 만들어 같은 키를 넣습니다 (git에 올라가지 않음). Info.plist의 URL 스킴 `kakao$(KAKAO_NATIVE_APP_KEY)`가 이 값을 씁니다.

```text
KAKAO_NATIVE_APP_KEY=<네이티브 앱 키>
```

```shell
flutter build ipa --release --dart-define=KAKAO_NATIVE_APP_KEY=<네이티브 앱 키>
```

## 7. 확인 순서

1. 웹 `/login`에서 카카오 로그인 → 이메일 동의 → 대시보드 진입.
2. 웹 팀 페이지의 "카카오톡으로 초대", 게시글 상세의 "카카오톡 공유".
3. 앱 로그인 화면 "카카오 로그인" (카카오톡 설치/미설치 둘 다).
4. 앱 동호회 → 동호회 초대 / 경기 결과 공유 / 게시글 상단 말풍선 아이콘으로 카카오톡 공유.
5. iOS 실기기에서 카카오톡 앱 로그인 후 앱으로 돌아오는지 확인.
