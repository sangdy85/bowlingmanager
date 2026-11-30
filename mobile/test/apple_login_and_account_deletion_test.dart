import 'package:bowlingmanager_mobile/core/network/api_exception.dart';
import 'package:bowlingmanager_mobile/features/auth/application/auth_providers.dart';
import 'package:bowlingmanager_mobile/features/auth/application/auth_state.dart';
import 'package:bowlingmanager_mobile/features/auth/data/apple_sign_in_service.dart';
import 'package:bowlingmanager_mobile/features/auth/data/auth_repository.dart';
import 'package:bowlingmanager_mobile/features/auth/data/refresh_coordinator.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'support/auth_fakes.dart';

const AppleSignInCredential _credential = AppleSignInCredential(
  identityToken: 'apple-identity-token',
  rawNonce: 'raw-nonce-0123456789abcdef',
  givenName: '길동',
  familyName: '홍',
);

void main() {
  group('MobileAuthRepository', () {
    late MemoryTokenStorage storage;
    late FakeAuthApi authApi;
    late FakeCurrentUserApi userApi;
    late MobileAuthRepository repository;

    setUp(() {
      storage = MemoryTokenStorage();
      authApi = FakeAuthApi();
      userApi = FakeCurrentUserApi();
      repository = MobileAuthRepository(
        authApi,
        userApi,
        storage,
        RefreshCoordinator(authApi, storage, () {}),
      );
    });

    test('Apple login forwards the credential and saves the tokens', () async {
      final user = await repository.loginWithApple(
        identityToken: _credential.identityToken,
        rawNonce: _credential.rawNonce,
        givenName: _credential.givenName,
        familyName: _credential.familyName,
      );

      expect(user, same(testUser));
      expect(authApi.appleLoginArguments, <String, String?>{
        'identityToken': 'apple-identity-token',
        'rawNonce': 'raw-nonce-0123456789abcdef',
        'givenName': '길동',
        'familyName': '홍',
      });
      expect(storage.refreshToken, testTokens.refreshToken);
    });

    test(
      'account deletion clears tokens only after the server deletes',
      () async {
        storage.accessToken = 'access';
        storage.refreshToken = 'refresh';
        userApi.deleteError = const ApiException(
          kind: ApiErrorKind.unknown,
          userMessage: '소유하고 있는 팀이 있습니다.',
          code: 'OWNS_TEAMS',
        );

        await expectLater(
          repository.deleteAccount(),
          throwsA(isA<ApiException>()),
        );
        expect(storage.refreshToken, 'refresh');

        userApi.deleteError = null;
        await repository.deleteAccount();
        expect(userApi.deleteCount, 2);
        expect(storage.accessToken, isNull);
        expect(storage.refreshToken, isNull);
      },
    );
  });

  group('AuthController', () {
    late FakeAuthRepository repository;
    late FakeAppleSignInService apple;
    late ProviderContainer container;

    setUp(() async {
      repository = FakeAuthRepository();
      apple = FakeAppleSignInService(credential: _credential);
      container = ProviderContainer(
        overrides: [
          authRepositoryProvider.overrideWithValue(repository),
          appleSignInServiceProvider.overrideWithValue(apple),
        ],
      );
      container.read(authControllerProvider);
      await Future<void>.delayed(Duration.zero);
    });

    tearDown(() => container.dispose());

    test('Apple login authenticates the user', () async {
      await container.read(authControllerProvider.notifier).loginWithApple();

      expect(apple.requestCount, 1);
      expect(repository.appleLoginCount, 1);
      expect(container.read(authControllerProvider).isAuthenticated, isTrue);
    });

    test(
      'cancelling the Apple sheet returns to the login screen quietly',
      () async {
        apple.credential = null;

        await container.read(authControllerProvider.notifier).loginWithApple();

        final AuthState state = container.read(authControllerProvider);
        expect(state.status, AuthStatus.unauthenticated);
        expect(state.errorMessage, isNull);
        expect(repository.appleLoginCount, 0);
      },
    );

    test(
      'a refused deletion keeps the user signed in with the reason',
      () async {
        repository.bootstrapResult = testUser;
        await container.read(authControllerProvider.notifier).bootstrap();
        repository.deleteAccountError = const ApiException(
          kind: ApiErrorKind.unknown,
          userMessage: '소유하고 있는 팀(스트라이크)이 있습니다.',
          code: 'OWNS_TEAMS',
        );

        final String? error = await container
            .read(authControllerProvider.notifier)
            .deleteAccount();

        expect(error, '소유하고 있는 팀(스트라이크)이 있습니다.');
        expect(container.read(authControllerProvider).user, same(testUser));
      },
    );

    test('a successful deletion signs the user out', () async {
      repository.bootstrapResult = testUser;
      await container.read(authControllerProvider.notifier).bootstrap();

      final String? error = await container
          .read(authControllerProvider.notifier)
          .deleteAccount();

      expect(error, isNull);
      expect(repository.deleteAccountCount, 1);
      expect(
        container.read(authControllerProvider).status,
        AuthStatus.unauthenticated,
      );
    });
  });
}
