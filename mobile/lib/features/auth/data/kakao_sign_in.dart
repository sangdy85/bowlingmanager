import 'package:flutter/services.dart';
import 'package:kakao_flutter_sdk_user/kakao_flutter_sdk_user.dart';

/// Thrown when the person closes the Kakao login screen without signing in.
class KakaoSignInCancelled implements Exception {
  const KakaoSignInCancelled();
}

abstract interface class KakaoSignIn {
  /// Signs in with Kakao and returns a Kakao access token for the server to verify.
  Future<String> obtainAccessToken();
}

class SdkKakaoSignIn implements KakaoSignIn {
  const SdkKakaoSignIn();

  @override
  Future<String> obtainAccessToken() async {
    OAuthToken token;
    if (await isKakaoTalkInstalled()) {
      try {
        token = await UserApi.instance.loginWithKakaoTalk();
      } on PlatformException catch (error) {
        if (error.code == 'CANCELED') throw const KakaoSignInCancelled();
        // KakaoTalk is installed but not signed in: fall back to the web login.
        token = await _loginWithAccount();
      } on KakaoAuthException catch (error) {
        if (error.error == AuthErrorCause.accessDenied) {
          throw const KakaoSignInCancelled();
        }
        token = await _loginWithAccount();
      }
    } else {
      token = await _loginWithAccount();
    }
    return token.accessToken;
  }

  Future<OAuthToken> _loginWithAccount() async {
    try {
      return await UserApi.instance.loginWithKakaoAccount();
    } on PlatformException catch (error) {
      if (error.code == 'CANCELED') throw const KakaoSignInCancelled();
      rethrow;
    } on KakaoAuthException catch (error) {
      if (error.error == AuthErrorCause.accessDenied) {
        throw const KakaoSignInCancelled();
      }
      rethrow;
    }
  }
}
