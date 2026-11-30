import 'package:bowlingmanager_mobile/core/theme/app_colors.dart';
import 'package:bowlingmanager_mobile/features/centers/application/center_providers.dart';
import 'package:bowlingmanager_mobile/features/centers/domain/center_models.dart';
import 'package:bowlingmanager_mobile/features/centers/presentation/center_widgets.dart';
import 'package:bowlingmanager_mobile/features/centers/presentation/centers_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

class CenterTournamentScreen extends ConsumerWidget {
  const CenterTournamentScreen({
    required this.centerId,
    required this.tournamentId,
    super.key,
  });

  final String centerId;
  final String tournamentId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final CenterTournamentRequest request = (
      centerId: centerId,
      tournamentId: tournamentId,
    );
    final AsyncValue<CenterTournamentDetail> value = ref.watch(
      centerTournamentProvider(request),
    );
    return Scaffold(
      appBar: AppBar(
        title: Text(value.value?.name ?? '대회'),
        actions: <Widget>[WebLinkButton(url: value.value?.webUrl)],
      ),
      body: value.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (Object error, _) => CenterAsyncError(
          message: centerErrorMessage(error, '대회 정보를 불러오지 못했습니다.'),
          onRetry: () => ref.invalidate(centerTournamentProvider(request)),
        ),
        data: (CenterTournamentDetail tournament) => RefreshIndicator(
          onRefresh: () =>
              ref.refresh(centerTournamentProvider(request).future),
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
            children: <Widget>[
              _Header(tournament: tournament),
              if (tournament.isSpecial) ...<Widget>[
                const SizedBox(height: 12),
                Card(
                  child: ListTile(
                    leading: const Icon(Icons.open_in_new_rounded),
                    title: const Text('이 대회는 웹에서 확인할 수 있어요'),
                    subtitle: const Text('특별 대회 진행 현황은 볼링매니저 웹사이트에서 제공합니다.'),
                    onTap: () => openCenterWebUrl(context, tournament.webUrl),
                  ),
                ),
              ],
              if (tournament.hasTeamLeaderboard ||
                  tournament.hasIndividualLeaderboard) ...<Widget>[
                const CenterSectionTitle('순위 및 기록'),
                Card(
                  child: Column(
                    children: <Widget>[
                      if (tournament.hasTeamLeaderboard)
                        ListTile(
                          key: const Key('team-leaderboard-link'),
                          leading: const Icon(
                            Icons.emoji_events_outlined,
                            color: AppColors.warning,
                          ),
                          title: const Text('팀 누적 순위표'),
                          subtitle: const Text('승점, 핀 합계, 팀·개인 시상'),
                          trailing: const Icon(Icons.chevron_right_rounded),
                          onTap: () => context.push('${_base()}/leaderboard'),
                        ),
                      if (tournament.hasIndividualLeaderboard)
                        ListTile(
                          key: const Key('individual-leaderboard-link'),
                          leading: const Icon(
                            Icons.person_search_outlined,
                            color: AppColors.primaryBright,
                          ),
                          title: const Text('개인 순위표'),
                          subtitle: const Text('개인 평균 Top, 팀별 개인 기록'),
                          trailing: const Icon(Icons.chevron_right_rounded),
                          onTap: () =>
                              context.push('${_base()}/individual-leaderboard'),
                        ),
                    ],
                  ),
                ),
              ],
              if (!tournament.isSpecial) ...<Widget>[
                CenterSectionTitle(
                  tournament.isLeague
                      ? '주차별 경기'
                      : tournament.type == 'EVENT'
                      ? '경기 결과 · 레인 배정'
                      : '회차별 경기',
                ),
                if (tournament.rounds.isEmpty)
                  const CenterEmpty(message: '아직 등록된 일정이 없습니다.')
                else
                  for (final TournamentRoundItem round in tournament.rounds)
                    _RoundTile(
                      round: round,
                      onTap: () => context.push(
                        '${_base()}/rounds/${Uri.encodeComponent(round.id)}',
                      ),
                    ),
              ],
              if (tournament.infoItems.isNotEmpty ||
                  tournament.description != null) ...<Widget>[
                const CenterSectionTitle('대회 요강'),
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        for (final TournamentInfoItem item
                            in tournament.infoItems)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 10),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: <Widget>[
                                SizedBox(
                                  width: 92,
                                  child: Text(
                                    item.label,
                                    style: const TextStyle(
                                      color: AppColors.textSecondary,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                ),
                                Expanded(child: SelectableText(item.value)),
                              ],
                            ),
                          ),
                        if (tournament.description != null) ...<Widget>[
                          if (tournament.infoItems.isNotEmpty)
                            const Divider(height: 20),
                          SelectableText(tournament.description!),
                        ],
                      ],
                    ),
                  ),
                ),
              ],
              if (tournament.attachments.isNotEmpty) ...<Widget>[
                const CenterSectionTitle('첨부파일'),
                Card(
                  child: Column(
                    children: <Widget>[
                      for (final TournamentAttachmentLink attachment
                          in tournament.attachments)
                        ListTile(
                          leading: const Icon(Icons.attach_file_rounded),
                          title: Text(attachment.name),
                          trailing: const Icon(Icons.open_in_new_rounded),
                          onTap: () =>
                              openCenterWebUrl(context, attachment.url),
                        ),
                    ],
                  ),
                ),
              ],
              const SizedBox(height: 16),
              const Text(
                '참가 신청과 레인 추첨은 볼링매니저 웹사이트에서 진행할 수 있어요.',
                textAlign: TextAlign.center,
                style: TextStyle(color: AppColors.textSecondary, fontSize: 12),
              ),
            ],
          ),
        ),
      ),
    );
  }

  String _base() =>
      '/centers/${Uri.encodeComponent(centerId)}/tournaments/${Uri.encodeComponent(tournamentId)}';
}

class _Header extends StatelessWidget {
  const _Header({required this.tournament});

  final CenterTournamentDetail tournament;

  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: <Widget>[
              CenterChip(
                label: tournament.typeLabel,
                color: tournamentTypeColor(tournament.type),
              ),
              StatusChip(
                status: tournament.status,
                label: tournament.statusLabel,
              ),
              if (tournament.isRegistered)
                const CenterChip(label: '참가 신청함', color: AppColors.success),
            ],
          ),
          const SizedBox(height: 10),
          Text(tournament.name, style: Theme.of(context).textTheme.titleLarge),
          const SizedBox(height: 6),
          Text(
            '📅 ${formatCenterPeriod(tournament.startDate, tournament.endDate)}',
            style: const TextStyle(color: AppColors.textSecondary),
          ),
          Text(
            '🏠 ${tournament.centerName}',
            style: const TextStyle(color: AppColors.textSecondary),
          ),
          if (tournament.participantCount > 0)
            Text(
              '👥 참가 등록 ${tournament.participantCount}명',
              style: const TextStyle(color: AppColors.textSecondary),
            ),
        ],
      ),
    ),
  );
}

class _RoundTile extends StatelessWidget {
  const _RoundTile({required this.round, required this.onTap});

  final TournamentRoundItem round;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final List<String> details = <String>[
      formatCenterDate(round.date, withTime: true),
      if (round.participantCount > 0) '${round.participantCount}명',
      if (round.myLane != null) '내 레인 ${round.myLane}',
    ];
    return Card(
      child: ListTile(
        key: Key('round-${round.id}'),
        title: Row(
          children: <Widget>[
            Text(
              round.label,
              style: const TextStyle(fontWeight: FontWeight.w800),
            ),
            const SizedBox(width: 8),
            StatusChip(status: round.status, label: round.statusLabel),
            if (round.isRegistered) ...<Widget>[
              const SizedBox(width: 6),
              const CenterChip(label: '참가', color: AppColors.success),
            ],
          ],
        ),
        subtitle: Text(details.join(' · ')),
        trailing: Row(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            if (round.hasResults)
              const Text(
                '결과',
                style: TextStyle(
                  color: AppColors.primaryBright,
                  fontWeight: FontWeight.w700,
                ),
              ),
            const Icon(Icons.chevron_right_rounded),
          ],
        ),
        onTap: onTap,
      ),
    );
  }
}
