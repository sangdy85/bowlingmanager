import 'package:bowlingmanager_mobile/features/auth/application/auth_providers.dart';
import 'package:bowlingmanager_mobile/features/auth/application/auth_state.dart';
import 'package:bowlingmanager_mobile/core/config/app_web_urls.dart';
import 'package:bowlingmanager_mobile/core/config/kakao_config.dart';
import 'package:bowlingmanager_mobile/core/storage/onboarding_storage.dart';
import 'package:bowlingmanager_mobile/core/theme/app_colors.dart';
import 'package:bowlingmanager_mobile/features/onboarding/application/onboarding_providers.dart';
import 'package:bowlingmanager_mobile/features/onboarding/application/onboarding_state.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:sign_in_with_apple/sign_in_with_apple.dart';
import 'package:url_launcher/url_launcher.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({bool? showKakaoLogin, super.key})
    : showKakaoLogin = showKakaoLogin ?? KakaoConfig.isEnabled;

  /// Kakao login is shown only when the app was built with a Kakao native app key.
  final bool showKakaoLogin;

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final GlobalKey<FormState> _formKey = GlobalKey<FormState>();
  final TextEditingController _emailController = TextEditingController();
  final TextEditingController _passwordController = TextEditingController();
  bool _obscurePassword = true;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_formKey.currentState?.validate() != true) return;
    FocusScope.of(context).unfocus();
    await ref
        .read(authControllerProvider.notifier)
        .login(_emailController.text, _passwordController.text);
  }

  Future<void> _openWebPage(Uri uri) async {
    try {
      final bool opened = await launchUrl(
        uri,
        mode: LaunchMode.externalApplication,
      );
      if (!opened && mounted) _showUrlError();
    } on Object {
      if (mounted) _showUrlError();
    }
  }

  void _showUrlError() {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('웹 페이지를 열지 못했습니다. 잠시 후 다시 시도해주세요.')),
    );
  }

  @override
  Widget build(BuildContext context) {
    final AuthState authState = ref.watch(authControllerProvider);
    final OnboardingState onboardingState = ref.watch(
      onboardingControllerProvider,
    );
    final bool isLoggingIn =
        authState.isLoading && authState.operation == AuthOperation.login;
    final bool isKakaoLoggingIn =
        authState.isLoading && authState.operation == AuthOperation.kakaoLogin;
    final bool isAppleLoggingIn =
        authState.isLoading && authState.operation == AuthOperation.appleLogin;
    // Any login in flight disables every login control.
    final bool isBusy = isLoggingIn || isKakaoLoggingIn || isAppleLoggingIn;
    final bool showAppleLogin = ref
        .watch(appleSignInServiceProvider)
        .isAvailable;

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 32),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: <Widget>[
                    const Icon(
                      Icons.sports_score_rounded,
                      color: AppColors.primaryBright,
                      size: 52,
                    ),
                    const SizedBox(height: 22),
                    Text(
                      '다시 만나 반가워요',
                      textAlign: TextAlign.center,
                      style: Theme.of(context).textTheme.headlineMedium
                          ?.copyWith(
                            color: AppColors.textPrimary,
                            fontWeight: FontWeight.w800,
                          ),
                    ),
                    const SizedBox(height: 8),
                    Text(
                      loginContextMessage(onboardingState),
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: AppColors.textSecondary),
                    ),
                    const SizedBox(height: 36),
                    TextFormField(
                      controller: _emailController,
                      enabled: !isBusy,
                      keyboardType: TextInputType.emailAddress,
                      autofillHints: const <String>[AutofillHints.email],
                      textInputAction: TextInputAction.next,
                      decoration: const InputDecoration(
                        labelText: '이메일',
                        prefixIcon: Icon(Icons.mail_outline_rounded),
                      ),
                      validator: (String? value) {
                        final String email = value?.trim() ?? '';
                        if (email.isEmpty) return '이메일을 입력해주세요.';
                        if (!email.contains('@')) return '올바른 이메일을 입력해주세요.';
                        return null;
                      },
                    ),
                    const SizedBox(height: 14),
                    TextFormField(
                      controller: _passwordController,
                      enabled: !isBusy,
                      obscureText: _obscurePassword,
                      autofillHints: const <String>[AutofillHints.password],
                      textInputAction: TextInputAction.done,
                      onFieldSubmitted: (_) => isBusy ? null : _submit(),
                      decoration: InputDecoration(
                        labelText: '비밀번호',
                        prefixIcon: const Icon(Icons.lock_outline_rounded),
                        suffixIcon: IconButton(
                          tooltip: _obscurePassword ? '비밀번호 표시' : '비밀번호 숨기기',
                          onPressed: () => setState(
                            () => _obscurePassword = !_obscurePassword,
                          ),
                          icon: Icon(
                            _obscurePassword
                                ? Icons.visibility_outlined
                                : Icons.visibility_off_outlined,
                          ),
                        ),
                      ),
                      validator: (String? value) =>
                          value == null || value.isEmpty
                          ? '비밀번호를 입력해주세요.'
                          : null,
                    ),
                    if (authState.errorMessage != null) ...<Widget>[
                      const SizedBox(height: 14),
                      Text(
                        authState.errorMessage!,
                        textAlign: TextAlign.center,
                        style: const TextStyle(color: AppColors.error),
                      ),
                    ],
                    const SizedBox(height: 22),
                    FilledButton(
                      onPressed: isBusy ? null : _submit,
                      child: isLoggingIn
                          ? const SizedBox.square(
                              dimension: 20,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Text('로그인'),
                    ),
                    const SizedBox(height: 18),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: <Widget>[
                        TextButton(
                          onPressed: isBusy
                              ? null
                              : () => _openWebPage(AppWebUrls.registration),
                          child: const Text('회원가입'),
                        ),
                        const Text(
                          '·',
                          style: TextStyle(color: AppColors.textSecondary),
                        ),
                        TextButton(
                          onPressed: isBusy
                              ? null
                              : () => _openWebPage(AppWebUrls.passwordRecovery),
                          child: const Text('비밀번호 찾기'),
                        ),
                      ],
                    ),
                    if (showAppleLogin) ...<Widget>[
                      const SizedBox(height: 12),
                      IgnorePointer(
                        ignoring: isBusy,
                        child: Opacity(
                          opacity: isBusy ? 0.5 : 1,
                          child: SignInWithAppleButton(
                            key: const Key('login-apple'),
                            text: isAppleLoggingIn
                                ? 'Apple로 로그인 중...'
                                : 'Apple로 로그인',
                            height: 50,
                            style: SignInWithAppleButtonStyle.white,
                            borderRadius: const BorderRadius.all(
                              Radius.circular(14),
                            ),
                            onPressed: () => ref
                                .read(authControllerProvider.notifier)
                                .loginWithApple(),
                          ),
                        ),
                      ),
                    ],
                    if (widget.showKakaoLogin) ...<Widget>[
                      const SizedBox(height: 22),
                      const Row(
                        children: <Widget>[
                          Expanded(child: Divider()),
                          Padding(
                            padding: EdgeInsets.symmetric(horizontal: 14),
                            child: Text(
                              '간편 로그인',
                              style: TextStyle(
                                color: AppColors.textSecondary,
                                fontSize: 12,
                              ),
                            ),
                          ),
                          Expanded(child: Divider()),
                        ],
                      ),
                      const SizedBox(height: 16),
                      KakaoLoginButton(
                        isLoading: isKakaoLoggingIn,
                        onPressed: isBusy
                            ? null
                            : () => ref
                                  .read(authControllerProvider.notifier)
                                  .loginWithKakao(),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

String loginContextMessage(OnboardingState state) {
  if (state.pendingInviteCode != null) {
    return '로그인 후 초대받은 동호회 가입을 이어갑니다.';
  }
  return switch (state.intent) {
    OnboardingIntent.joinClub => '로그인 후 동호회 가입 화면으로 이동합니다.',
    OnboardingIntent.manageClub => '로그인 후 동호회 관리 화면으로 이동합니다.',
    OnboardingIntent.personal => '로그인 후 개인 기록을 시작할 수 있습니다.',
    null => 'BowlingManager 계정으로 로그인하세요',
  };
}

/// Kakao login button following the Kakao Login design guide:
/// #FEE500 container, black symbol, 85% black label.
class KakaoLoginButton extends StatelessWidget {
  const KakaoLoginButton({
    required this.onPressed,
    this.isLoading = false,
    super.key,
  });

  final VoidCallback? onPressed;
  final bool isLoading;

  static const Color _containerColor = Color(0xFFFEE500);
  static const Color _labelColor = Color(0xD9000000);

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 50,
      child: FilledButton(
        key: const Key('kakao-login'),
        onPressed: onPressed,
        style: FilledButton.styleFrom(
          backgroundColor: _containerColor,
          foregroundColor: _labelColor,
          disabledBackgroundColor: _containerColor.withValues(alpha: 0.6),
          disabledForegroundColor: _labelColor,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
        ),
        child: isLoading
            ? const SizedBox.square(
                dimension: 20,
                child: CircularProgressIndicator(
                  strokeWidth: 2,
                  color: _labelColor,
                ),
              )
            : const Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: <Widget>[
                  Icon(Icons.chat_bubble_rounded, size: 18, color: Colors.black),
                  SizedBox(width: 8),
                  Text(
                    '카카오 로그인',
                    style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600),
                  ),
                ],
              ),
      ),
    );
  }
}
