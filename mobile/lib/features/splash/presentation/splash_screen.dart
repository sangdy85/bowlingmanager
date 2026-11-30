import 'package:bowlingmanager_mobile/core/theme/app_colors.dart';
import 'package:bowlingmanager_mobile/features/auth/application/auth_providers.dart';
import 'package:bowlingmanager_mobile/features/auth/application/auth_state.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class SplashScreen extends ConsumerWidget {
  const SplashScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AuthState authState = ref.watch(authControllerProvider);
    return Scaffold(
      body: DecoratedBox(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: <Color>[Color(0xFF0D2036), AppColors.background],
          ),
        ),
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(32),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: <Widget>[
                const _BowlingMark(),
                const SizedBox(height: 28),
                Text(
                  'BowlingManager',
                  style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                    color: AppColors.textPrimary,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -0.8,
                  ),
                ),
                const SizedBox(height: 14),
                const Text(
                  '볼링을 더 즐겁게,\n기록을 더 특별하게',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    color: AppColors.textSecondary,
                    fontSize: 16,
                    height: 1.5,
                  ),
                ),
                if (authState.isBootstrapFailed) ...<Widget>[
                  const SizedBox(height: 32),
                  Text(
                    authState.errorMessage ?? '네트워크 연결을 확인해주세요.',
                    key: const Key('splash-bootstrap-error'),
                    textAlign: TextAlign.center,
                    style: const TextStyle(color: AppColors.textSecondary),
                  ),
                  const SizedBox(height: 16),
                  FilledButton(
                    key: const Key('splash-retry'),
                    onPressed: () =>
                        ref.read(authControllerProvider.notifier).bootstrap(),
                    child: const Text('다시 시도'),
                  ),
                  TextButton(
                    key: const Key('splash-sign-in-again'),
                    onPressed: () =>
                        ref.read(authControllerProvider.notifier).logout(),
                    child: const Text('다른 계정으로 로그인'),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _BowlingMark extends StatelessWidget {
  const _BowlingMark();

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 92,
      height: 92,
      decoration: const BoxDecoration(
        color: AppColors.primary,
        shape: BoxShape.circle,
        boxShadow: <BoxShadow>[
          BoxShadow(color: Color(0x663080ED), blurRadius: 30, spreadRadius: 4),
        ],
      ),
      child: Stack(
        alignment: Alignment.center,
        children: <Widget>[
          const Icon(Icons.sports_score_rounded, color: Colors.white, size: 48),
          Positioned(
            top: 23,
            right: 24,
            child: Container(
              width: 8,
              height: 8,
              decoration: const BoxDecoration(
                color: AppColors.background,
                shape: BoxShape.circle,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
