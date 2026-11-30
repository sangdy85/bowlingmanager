import 'dart:convert';
import 'dart:math';

import 'package:crypto/crypto.dart';
import 'package:flutter/foundation.dart';
import 'package:sign_in_with_apple/sign_in_with_apple.dart';

/// What the app needs from Apple to sign the user in on our server.
class AppleSignInCredential {
  const AppleSignInCredential({
    required this.identityToken,
    required this.rawNonce,
    this.givenName,
    this.familyName,
  });

  final String identityToken;
  final String rawNonce;
  final String? givenName;
  final String? familyName;
}

abstract interface class AppleSignInService {
  /// Whether the Apple button should be offered on this device.
  bool get isAvailable;

  /// Shows the Apple sheet. Returns null when the user cancels.
  Future<AppleSignInCredential?> requestCredential();
}

class NativeAppleSignInService implements AppleSignInService {
  @override
  bool get isAvailable =>
      !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;

  @override
  Future<AppleSignInCredential?> requestCredential() async {
    final String rawNonce = _generateNonce();
    try {
      final AuthorizationCredentialAppleID credential =
          await SignInWithApple.getAppleIDCredential(
            scopes: <AppleIDAuthorizationScopes>[
              AppleIDAuthorizationScopes.email,
              AppleIDAuthorizationScopes.fullName,
            ],
            nonce: sha256.convert(utf8.encode(rawNonce)).toString(),
          );
      final String? identityToken = credential.identityToken;
      if (identityToken == null || identityToken.isEmpty) {
        throw StateError('Apple did not return an identity token.');
      }
      return AppleSignInCredential(
        identityToken: identityToken,
        rawNonce: rawNonce,
        givenName: credential.givenName,
        familyName: credential.familyName,
      );
    } on SignInWithAppleAuthorizationException catch (error) {
      if (error.code == AuthorizationErrorCode.canceled) return null;
      rethrow;
    }
  }

  static String _generateNonce([int length = 32]) {
    const String charset =
        '0123456789ABCDEFGHIJKLMNOPQRSTUVXYZabcdefghijklmnopqrstuvwxyz-._';
    final Random random = Random.secure();
    return List<String>.generate(
      length,
      (_) => charset[random.nextInt(charset.length)],
    ).join();
  }
}
