/// Kakao SDK configuration, passed at build time:
/// `flutter build ... --dart-define=KAKAO_NATIVE_APP_KEY=<네이티브 앱 키>`.
///
/// When the key is missing, Kakao login and KakaoTalk sharing are hidden and
/// the app keeps working with email login and the system share sheet.
abstract final class KakaoConfig {
  static const String nativeAppKey = String.fromEnvironment(
    'KAKAO_NATIVE_APP_KEY',
  );

  static const bool isEnabled = nativeAppKey != '';
}
