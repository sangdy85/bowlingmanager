import 'package:bowlingmanager_mobile/core/network/api_exception.dart';
import 'package:bowlingmanager_mobile/core/theme/app_theme.dart';
import 'package:bowlingmanager_mobile/features/auth/application/auth_providers.dart';
import 'package:bowlingmanager_mobile/features/auth/application/auth_state.dart';
import 'package:bowlingmanager_mobile/features/auth/data/auth_repository.dart';
import 'package:bowlingmanager_mobile/features/auth/data/kakao_sign_in.dart';
import 'package:bowlingmanager_mobile/features/auth/data/refresh_coordinator.dart';
import 'package:bowlingmanager_mobile/features/auth/presentation/login_screen.dart';
import 'package:bowlingmanager_mobile/features/onboarding/application/onboarding_providers.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/auth_fakes.dart';
import 'support/onboarding_fakes.dart';

void main() {
  group('repository', () {
    test('Kakao login exchanges the Kakao token and saves our tokens', () async {
      final MemoryTokenStorage storage = MemoryTokenStorage();
      final FakeAuthApi authApi = FakeAuthApi();
      final FakeCurrentUserApi userApi = FakeCurrentUserApi();
      final MobileAuthRepository repository = MobileAuthRepository(
        authApi,
        userApi,
        storage,
        RefreshCoordinator(authApi, storage, () {}),
      );

      final user = await repository.loginWithKakao('kakao-token');

      expect(user, same(testUser));
      expect(authApi.kakaoAccessToken, 'kakao-token');
      expect(storage.accessToken, testTokens.accessToken);
      expect(storage.refreshToken, testTokens.refreshToken);
    });

    test('a rejected Kakao token never saves tokens', () async {
      final MemoryTokenStorage storage = MemoryTokenStorage();
      final FakeAuthApi authApi = FakeAuthApi()
        ..loginError = const ApiException(
          kind: ApiErrorKind.forbidden,
          code: 'KAKAO_EMAIL_REQUIRED',
          userMessage: '카카오 로그인에는 이메일 제공 동의가 필요합니다.',
        );
      final MobileAuthRepository repository = MobileAuthRepository(
        authApi,
        FakeCurrentUserApi(),
        storage,
        RefreshCoordinator(authApi, storage, () {}),
      );

      await expectLater(
        repository.loginWithKakao('kakao-token'),
        throwsA(isA<ApiException>()),
      );
      expect(storage.saveCount, 0);
    });
  });

  group('controller', () {
    Future<ProviderContainer> containerWith(
      FakeAuthRepository repository,
      FakeKakaoSignIn kakao,
    ) async {
      final ProviderContainer container = ProviderContainer(
        overrides: [
          authRepositoryProvider.overrideWithValue(repository),
          kakaoSignInProvider.overrideWithValue(kakao),
        ],
      );
      addTearDown(container.dispose);
      container.read(authControllerProvider);
      await Future<void>.delayed(Duration.zero);
      return container;
    }

    test('signs in with the Kakao token', () async {
      final FakeAuthRepository repository = FakeAuthRepository();
      final FakeKakaoSignIn kakao = FakeKakaoSignIn()..token = 'abc';
      final ProviderContainer container = await containerWith(
        repository,
        kakao,
      );

      await container.read(authControllerProvider.notifier).loginWithKakao();

      final AuthState state = container.read(authControllerProvider);
      expect(state.isAuthenticated, isTrue);
      expect(repository.kakaoAccessToken, 'abc');
    });

    test('closing the Kakao screen returns quietly to the login form', () async {
      final FakeAuthRepository repository = FakeAuthRepository();
      final FakeKakaoSignIn kakao = FakeKakaoSignIn()
        ..error = const KakaoSignInCancelled();
      final ProviderContainer container = await containerWith(
        repository,
        kakao,
      );

      await container.read(authControllerProvider.notifier).loginWithKakao();

      final AuthState state = container.read(authControllerProvider);
      expect(state.isAuthenticated, isFalse);
      expect(state.errorMessage, isNull);
      expect(repository.loginCount, 0);
    });

    test('shows the server message when the server refuses', () async {
      final FakeAuthRepository repository = FakeAuthRepository()
        ..loginError = const ApiException(
          kind: ApiErrorKind.forbidden,
          code: 'KAKAO_EMAIL_REQUIRED',
          userMessage: '카카오 로그인에는 이메일 제공 동의가 필요합니다.',
        );
      final ProviderContainer container = await containerWith(
        repository,
        FakeKakaoSignIn(),
      );

      await container.read(authControllerProvider.notifier).loginWithKakao();

      expect(
        container.read(authControllerProvider).errorMessage,
        '카카오 로그인에는 이메일 제공 동의가 필요합니다.',
      );
    });
  });

  group('login screen', () {
    Future<FakeKakaoSignIn> pumpLogin(
      WidgetTester tester, {
      required bool showKakaoLogin,
    }) async {
      final FakeKakaoSignIn kakao = FakeKakaoSignIn();
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authRepositoryProvider.overrideWithValue(FakeAuthRepository()),
            kakaoSignInProvider.overrideWithValue(kakao),
            onboardingStorageProvider.overrideWithValue(
              MemoryOnboardingStorage(completed: true),
            ),
          ],
          child: MaterialApp(
            theme: AppTheme.dark,
            home: LoginScreen(showKakaoLogin: showKakaoLogin),
          ),
        ),
      );
      await tester.pumpAndSettle();
      return kakao;
    }

    testWidgets('shows a Kakao button that starts Kakao login', (
      WidgetTester tester,
    ) async {
      final FakeKakaoSignIn kakao = await pumpLogin(
        tester,
        showKakaoLogin: true,
      );

      expect(find.text('카카오 로그인'), findsOneWidget);
      await tester.ensureVisible(find.byKey(const Key('kakao-login')));
      await tester.tap(find.byKey(const Key('kakao-login')));
      await tester.pumpAndSettle();

      expect(kakao.callCount, 1);
    });

    testWidgets('hides Kakao login when the app has no Kakao key', (
      WidgetTester tester,
    ) async {
      await pumpLogin(tester, showKakaoLogin: false);

      expect(find.byKey(const Key('kakao-login')), findsNothing);
      expect(find.text('간편 로그인 준비 중'), findsNothing);
    });
  });
}
