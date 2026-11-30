import 'package:bowlingmanager_mobile/core/config/app_web_urls.dart';
import 'package:bowlingmanager_mobile/core/network/api_exception.dart';
import 'package:bowlingmanager_mobile/core/theme/app_colors.dart';
import 'package:bowlingmanager_mobile/core/theme/app_text_styles.dart';
import 'package:bowlingmanager_mobile/features/auth/application/auth_providers.dart';
import 'package:bowlingmanager_mobile/features/auth/application/auth_state.dart';
import 'package:bowlingmanager_mobile/features/auth/domain/auth_user.dart';
import 'package:bowlingmanager_mobile/features/club/application/club_providers.dart';
import 'package:bowlingmanager_mobile/features/club/domain/club_models.dart';
import 'package:bowlingmanager_mobile/features/notifications/application/notification_providers.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

typedef ProfileWebLauncher = Future<bool> Function(Uri uri);

Future<bool> launchProfileWebPage(Uri uri) =>
    launchUrl(uri, mode: LaunchMode.externalApplication);

final Provider<ProfileWebLauncher> profileWebLauncherProvider =
    Provider<ProfileWebLauncher>((Ref ref) => launchProfileWebPage);

class ProfileScreen extends ConsumerStatefulWidget {
  const ProfileScreen({super.key});

  @override
  ConsumerState<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends ConsumerState<ProfileScreen> {
  String? _profileRefreshError;

  @override
  Widget build(BuildContext context) {
    final AuthState authState = ref.watch(authControllerProvider);
    final AuthUser? user = authState.user;
    final bool isLoggingOut =
        authState.isLoading && authState.operation == AuthOperation.logout;
    final bool isDeletingAccount =
        authState.isLoading &&
        authState.operation == AuthOperation.deleteAccount;

    if (user == null) {
      return const Center(child: CircularProgressIndicator());
    }

    final provider = clubListProvider(user.id);
    final AsyncValue<List<ClubSummary>> clubs = ref.watch(provider);

    return RefreshIndicator(
      onRefresh: () => _refresh(user.id),
      child: ListView(
        key: const Key('profile-list'),
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(20, 24, 20, 28),
        children: <Widget>[
          const Text('MY', style: AppTextStyles.headline),
          const SizedBox(height: 6),
          const Text(
            '계정과 동호회 정보를 확인하세요.',
            style: TextStyle(color: AppColors.textSecondary),
          ),
          const SizedBox(height: 24),
          _ProfileCard(user: user),
          const SizedBox(height: 16),
          _BowlingInfoCard(handicap: user.handicap, clubs: clubs),
          if (_profileRefreshError case final String message) ...<Widget>[
            const SizedBox(height: 16),
            _InlineError(message: message),
          ],
          const SizedBox(height: 24),
          const Text('가입 동호회', style: AppTextStyles.title),
          const SizedBox(height: 12),
          _ClubSummarySection(
            clubs: clubs,
            onRetry: () async {
              final Future<List<ClubSummary>> refresh = ref.refresh(
                provider.future,
              );
              try {
                await refresh;
              } on Object {
                // The provider error remains visible in this section.
              }
            },
          ),
          if (user.role == 'SUPER_ADMIN') ...<Widget>[
            const SizedBox(height: 14),
            Card(
              clipBehavior: Clip.antiAlias,
              child: ListTile(
                key: const Key('profile-super-admin'),
                leading: const Icon(
                  Icons.admin_panel_settings_outlined,
                  color: AppColors.primaryBright,
                ),
                title: const Text('슈퍼 관리자'),
                subtitle: const Text('동호회 기능 활성화를 관리합니다.'),
                trailing: const Icon(Icons.chevron_right_rounded),
                onTap: () => context.push('/super-admin'),
              ),
            ),
          ],
          const SizedBox(height: 14),
          Card(
            clipBehavior: Clip.antiAlias,
            child: Column(
              children: <Widget>[
                ListTile(
                  key: const Key('profile-notifications'),
                  leading: const Icon(Icons.notifications_outlined),
                  title: const Text('알림'),
                  subtitle: const Text('경기 운영 알림을 확인합니다.'),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: () => context.push('/notifications'),
                ),
                const Divider(height: 1),
                ListTile(
                  key: const Key('profile-notification-permission'),
                  leading: const Icon(Icons.notifications_active_outlined),
                  title: const Text('푸시 알림 설정'),
                  subtitle: Text(
                    _notificationPermissionLabel(
                      ref.watch(notificationCoordinatorProvider).permission,
                    ),
                  ),
                  onTap: () => _requestNotificationPermission(),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          Card(
            clipBehavior: Clip.antiAlias,
            child: Column(
              children: <Widget>[
                ListTile(
                  key: const Key('profile-privacy-policy'),
                  leading: const Icon(Icons.privacy_tip_outlined),
                  title: const Text('개인정보처리방침'),
                  trailing: const Icon(Icons.open_in_new_rounded),
                  onTap: () => _openWebPage(AppWebUrls.privacyPolicy),
                ),
                const Divider(height: 1),
                ListTile(
                  key: const Key('profile-terms'),
                  leading: const Icon(Icons.description_outlined),
                  title: const Text('이용약관'),
                  trailing: const Icon(Icons.open_in_new_rounded),
                  onTap: () => _openWebPage(AppWebUrls.terms),
                ),
                const Divider(height: 1),
                ListTile(
                  key: const Key('profile-inquiry'),
                  leading: const Icon(Icons.support_agent_outlined),
                  title: const Text('문의하기'),
                  trailing: const Icon(Icons.open_in_new_rounded),
                  onTap: () => _openWebPage(AppWebUrls.inquiry),
                ),
              ],
            ),
          ),
          const SizedBox(height: 24),
          OutlinedButton.icon(
            key: const Key('profile-logout'),
            onPressed: isLoggingOut
                ? null
                : () async {
                    await ref
                        .read(notificationCoordinatorProvider)
                        .revokeCurrentDevice();
                    await ref.read(authControllerProvider.notifier).logout();
                  },
            style: OutlinedButton.styleFrom(
              minimumSize: const Size.fromHeight(52),
              foregroundColor: AppColors.error,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(14),
              ),
            ),
            icon: isLoggingOut
                ? const SizedBox.square(
                    dimension: 18,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : const Icon(Icons.logout_rounded),
            label: Text(isLoggingOut ? '로그아웃 중' : '로그아웃'),
          ),
          const SizedBox(height: 8),
          TextButton(
            key: const Key('profile-delete-account'),
            onPressed: isLoggingOut || isDeletingAccount
                ? null
                : _confirmDeleteAccount,
            style: TextButton.styleFrom(
              foregroundColor: AppColors.textSecondary,
            ),
            child: Text(isDeletingAccount ? '탈퇴 처리 중...' : '계정 탈퇴'),
          ),
        ],
      ),
    );
  }

  Future<void> _refresh(String userId) async {
    String? profileError;
    try {
      await ref.read(authControllerProvider.notifier).refreshCurrentUser();
    } on Object catch (error) {
      profileError = _profileErrorMessage(error);
    }

    final Future<List<ClubSummary>> clubsRefresh = ref.refresh(
      clubListProvider(userId).future,
    );
    try {
      await clubsRefresh;
    } on Object {
      // Club errors are rendered independently while profile data stays visible.
    }

    if (!mounted || ref.read(authControllerProvider).user?.id != userId) return;
    setState(() => _profileRefreshError = profileError);
  }

  Future<void> _confirmDeleteAccount() async {
    final bool? confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('계정을 탈퇴할까요?'),
        content: const Text(
          '탈퇴하면 점수 기록, 동호회 가입 정보와 작성한 글이 모두 영구적으로 삭제되며 되돌릴 수 없습니다.\n\n'
          '동호회를 소유하고 있다면 먼저 소유권을 넘기거나 동호회를 삭제해야 합니다.',
        ),
        actions: <Widget>[
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('취소'),
          ),
          FilledButton(
            key: const Key('profile-delete-account-confirm'),
            style: FilledButton.styleFrom(backgroundColor: AppColors.error),
            onPressed: () => Navigator.pop(context, true),
            child: const Text('탈퇴하기'),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;

    final String? error = await ref
        .read(authControllerProvider.notifier)
        .deleteAccount();
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(content: Text(error ?? '계정이 삭제되었습니다. 그동안 이용해주셔서 감사합니다.')),
    );
  }

  Future<void> _requestNotificationPermission() async {
    final coordinator = ref.read(notificationCoordinatorProvider);
    if (coordinator.permission == MobileNotificationPermission.unavailable) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Firebase 알림 설정이 필요한 빌드입니다.')),
        );
      }
      return;
    }
    final denied =
        coordinator.permission == MobileNotificationPermission.denied;
    final accepted = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(denied ? '알림 설정' : '경기 운영 알림'),
        content: Text(
          denied
              ? '알림 권한이 거부되었습니다. 휴대폰 설정에서 볼링매니저 알림을 허용해주세요.'
              : '레인 추첨, 조 편성, 팀 드래프트와 이벤트 투표 시작을 알려드립니다.',
        ),
        actions: <Widget>[
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('나중에'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(denied ? '설정 열기' : '알림 허용'),
          ),
        ],
      ),
    );
    if (accepted == true) {
      if (denied) {
        final opened = await coordinator.openNotificationSettings();
        if (!opened && mounted) {
          ScaffoldMessenger.of(context)
              .showSnackBar(const SnackBar(content: Text('알림 설정을 열지 못했습니다.')));
        }
        return;
      }
      try {
        await coordinator.requestPermission();
      } on Object {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('알림 설정을 저장하지 못했습니다. 다시 시도해주세요.')),
          );
        }
      }
      if (mounted) setState(() {});
    }
  }

  Future<void> _openWebPage(Uri uri) async {
    try {
      final bool opened = await ref.read(profileWebLauncherProvider)(uri);
      if (!opened && mounted) _showWebUrlError();
    } on Object {
      if (mounted) _showWebUrlError();
    }
  }

  void _showWebUrlError() {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('웹 페이지를 열지 못했습니다. 잠시 후 다시 시도해주세요.')),
    );
  }
}

String _notificationPermissionLabel(MobileNotificationPermission value) =>
    switch (value) {
      MobileNotificationPermission.enabled => '허용됨',
      MobileNotificationPermission.denied => '거부됨 · 휴대폰 설정에서 변경할 수 있습니다.',
      MobileNotificationPermission.notDetermined => '알림을 받으려면 권한을 허용해주세요.',
      MobileNotificationPermission.unavailable => 'Firebase 설정 필요',
    };

class _ProfileCard extends StatelessWidget {
  const _ProfileCard({required this.user});

  final AuthUser user;

  @override
  Widget build(BuildContext context) {
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(22),
        child: Row(
          children: <Widget>[
            const CircleAvatar(
              radius: 34,
              backgroundColor: AppColors.surfaceElevated,
              child: Icon(
                Icons.person_rounded,
                color: AppColors.primaryBright,
                size: 38,
              ),
            ),
            const SizedBox(width: 17),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  Text(
                    user.displayName,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: AppTextStyles.title,
                  ),
                  const SizedBox(height: 6),
                  Text(
                    _displayEmail(user.email),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: AppColors.textSecondary),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _BowlingInfoCard extends StatelessWidget {
  const _BowlingInfoCard({required this.handicap, required this.clubs});

  final int? handicap;
  final AsyncValue<List<ClubSummary>> clubs;

  @override
  Widget build(BuildContext context) {
    final String clubCount = clubs.when(
      data: (List<ClubSummary> value) => '${value.length}개',
      loading: () => '불러오는 중',
      error: (Object error, StackTrace stackTrace) => '확인 필요',
    );
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          children: <Widget>[
            _InfoRow(label: '핸디캡', value: handicap?.toString() ?? '미설정'),
            const Divider(height: 28),
            _InfoRow(label: '가입 동호회 수', value: clubCount),
          ],
        ),
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  const _InfoRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: <Widget>[
        Text(label, style: const TextStyle(color: AppColors.textSecondary)),
        Flexible(
          child: Text(
            value,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              color: AppColors.textPrimary,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
      ],
    );
  }
}

class _ClubSummarySection extends StatelessWidget {
  const _ClubSummarySection({required this.clubs, required this.onRetry});

  final AsyncValue<List<ClubSummary>> clubs;
  final Future<void> Function() onRetry;

  @override
  Widget build(BuildContext context) {
    return clubs.when(
      loading: () => const Card(
        child: Padding(
          padding: EdgeInsets.all(28),
          child: Center(child: CircularProgressIndicator()),
        ),
      ),
      error: (Object error, StackTrace stackTrace) => Card(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            children: <Widget>[
              Text(clubErrorMessage(error), textAlign: TextAlign.center),
              const SizedBox(height: 12),
              TextButton.icon(
                key: const Key('profile-clubs-retry'),
                onPressed: onRetry,
                icon: const Icon(Icons.refresh_rounded),
                label: const Text('다시 시도'),
              ),
            ],
          ),
        ),
      ),
      data: (List<ClubSummary> value) {
        if (value.isEmpty) {
          return const Card(
            child: Padding(
              padding: EdgeInsets.all(28),
              child: Center(child: Text('가입한 동호회가 없습니다.')),
            ),
          );
        }
        return Column(
          children: <Widget>[
            for (final ClubSummary club in value) ...<Widget>[
              Card(
                clipBehavior: Clip.antiAlias,
                child: ListTile(
                  key: Key('profile-club-${club.id}'),
                  minTileHeight: 68,
                  leading: const Icon(
                    Icons.groups_rounded,
                    color: AppColors.primaryBright,
                  ),
                  title: Text(
                    club.name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                  subtitle: Text(
                    '${club.myRole.label} · 회원 ${club.memberCount}명',
                  ),
                  trailing: const Icon(Icons.chevron_right_rounded),
                  onTap: () =>
                      context.push('/club/${Uri.encodeComponent(club.id)}'),
                ),
              ),
              const SizedBox(height: 10),
            ],
          ],
        );
      },
    );
  }
}

class _InlineError extends StatelessWidget {
  const _InlineError({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    return DecoratedBox(
      decoration: BoxDecoration(
        color: AppColors.surfaceElevated,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: AppColors.error),
      ),
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Text(message, textAlign: TextAlign.center),
      ),
    );
  }
}

String _displayEmail(String? email) {
  final String normalized = email?.trim() ?? '';
  return normalized.isEmpty ? '이메일 정보 없음' : normalized;
}

String _profileErrorMessage(Object error) {
  if (error is ApiException) return error.userMessage;
  return '내 정보를 새로고침하지 못했습니다. 잠시 후 다시 시도해주세요.';
}
