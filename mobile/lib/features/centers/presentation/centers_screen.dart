import 'package:bowlingmanager_mobile/core/theme/app_colors.dart';
import 'package:bowlingmanager_mobile/features/centers/application/center_providers.dart';
import 'package:bowlingmanager_mobile/features/centers/domain/center_models.dart';
import 'package:bowlingmanager_mobile/features/centers/presentation/center_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

class CentersScreen extends ConsumerWidget {
  const CentersScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AsyncValue<List<CenterSummary>> value = ref.watch(centersProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('볼링장 · 대회')),
      body: value.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (Object error, _) => CenterAsyncError(
          message: centerErrorMessage(error, '볼링장 목록을 불러오지 못했습니다.'),
          onRetry: () => ref.invalidate(centersProvider),
        ),
        data: (List<CenterSummary> centers) => RefreshIndicator(
          onRefresh: () => ref.refresh(centersProvider.future),
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
            children: <Widget>[
              const Text(
                '등록된 볼링장의 상주리그, 챔프전, 이벤트전 일정과 순위를 확인하세요.',
                style: TextStyle(color: AppColors.textSecondary),
              ),
              const SizedBox(height: 12),
              if (centers.isEmpty)
                const CenterEmpty(message: '아직 등록된 볼링장이 없습니다.')
              else
                for (final CenterSummary center in centers)
                  Card(
                    child: ListTile(
                      key: Key('center-${center.id}'),
                      leading: const Text('🎳', style: TextStyle(fontSize: 26)),
                      title: Row(
                        children: <Widget>[
                          Flexible(
                            child: Text(
                              center.name,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                          if (center.isMember) ...<Widget>[
                            const SizedBox(width: 6),
                            const CenterChip(
                              label: '내 볼링장',
                              color: AppColors.primaryBright,
                            ),
                          ],
                        ],
                      ),
                      subtitle: Text(
                        center.activeTournamentCount > 0
                            ? '${center.address}\n진행·예정 대회 ${center.activeTournamentCount}개'
                            : center.address,
                      ),
                      isThreeLine: center.activeTournamentCount > 0,
                      trailing: const Icon(Icons.chevron_right_rounded),
                      onTap: () => context.push(
                        '/centers/${Uri.encodeComponent(center.id)}',
                      ),
                    ),
                  ),
            ],
          ),
        ),
      ),
    );
  }
}

class CenterDetailScreen extends ConsumerWidget {
  const CenterDetailScreen({required this.centerId, super.key});

  final String centerId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AsyncValue<CenterDetail> value = ref.watch(
      centerDetailProvider(centerId),
    );
    return Scaffold(
      appBar: AppBar(
        title: Text(value.value?.name ?? '볼링장'),
        actions: <Widget>[WebLinkButton(url: value.value?.webUrl)],
      ),
      body: value.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (Object error, _) => CenterAsyncError(
          message: centerErrorMessage(error, '볼링장 정보를 불러오지 못했습니다.'),
          onRetry: () => ref.invalidate(centerDetailProvider(centerId)),
        ),
        data: (CenterDetail center) {
          final List<CenterTournamentSummary> active = center.tournaments
              .where(
                (CenterTournamentSummary item) =>
                    item.status != CenterTournamentStatus.finished,
              )
              .toList(growable: false);
          final List<CenterTournamentSummary> finished = center.tournaments
              .where(
                (CenterTournamentSummary item) =>
                    item.status == CenterTournamentStatus.finished,
              )
              .toList(growable: false);
          return RefreshIndicator(
            onRefresh: () => ref.refresh(centerDetailProvider(centerId).future),
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
              children: <Widget>[
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: <Widget>[
                        Text(
                          center.name,
                          style: Theme.of(context).textTheme.titleLarge,
                        ),
                        const SizedBox(height: 6),
                        Text(
                          center.address,
                          style: const TextStyle(
                            color: AppColors.textSecondary,
                          ),
                        ),
                        if (center.phone != null)
                          Text(
                            '📞 ${center.phone}',
                            style: const TextStyle(
                              color: AppColors.textSecondary,
                            ),
                          ),
                        if (center.isMember) ...<Widget>[
                          const SizedBox(height: 8),
                          CenterChip(
                            label: center.memberTeamName == null
                                ? '센터 회원'
                                : '센터 회원 · ${center.memberTeamName}',
                            color: AppColors.primaryBright,
                          ),
                        ],
                        if (center.description != null) ...<Widget>[
                          const SizedBox(height: 10),
                          Text(center.description!),
                        ],
                      ],
                    ),
                  ),
                ),
                const CenterSectionTitle('진행 · 예정 대회'),
                if (active.isEmpty)
                  const CenterEmpty(message: '진행 중이거나 예정된 대회가 없습니다.')
                else
                  for (final CenterTournamentSummary tournament in active)
                    _TournamentCard(centerId: centerId, tournament: tournament),
                if (finished.isNotEmpty) ...<Widget>[
                  const CenterSectionTitle('지난 대회'),
                  for (final CenterTournamentSummary tournament in finished)
                    _TournamentCard(centerId: centerId, tournament: tournament),
                ],
              ],
            ),
          );
        },
      ),
    );
  }
}

class _TournamentCard extends StatelessWidget {
  const _TournamentCard({required this.centerId, required this.tournament});

  final String centerId;
  final CenterTournamentSummary tournament;

  @override
  Widget build(BuildContext context) {
    final CenterRoundPreview? next = tournament.nextRound;
    return Card(
      child: InkWell(
        key: Key('tournament-${tournament.id}'),
        borderRadius: BorderRadius.circular(12),
        onTap: () => context.push(
          '/centers/${Uri.encodeComponent(centerId)}/tournaments/${Uri.encodeComponent(tournament.id)}',
        ),
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: <Widget>[
                  CenterChip(
                    label: tournament.typeLabel,
                    color: _typeColor(tournament.type),
                  ),
                  StatusChip(
                    status: tournament.status,
                    label: tournament.statusLabel,
                  ),
                  if (tournament.isRegistered || (next?.isRegistered ?? false))
                    const CenterChip(label: '참가 신청함', color: AppColors.success),
                ],
              ),
              const SizedBox(height: 8),
              Text(
                tournament.name,
                style: const TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                formatCenterPeriod(tournament.startDate, tournament.endDate),
                style: const TextStyle(color: AppColors.textSecondary),
              ),
              if (next != null &&
                  tournament.status !=
                      CenterTournamentStatus.finished) ...<Widget>[
                const SizedBox(height: 6),
                Text(
                  '${tournament.type == 'LEAGUE' ? '${next.roundNumber}주차' : '${next.roundNumber}회차'} · '
                  '${formatCenterDate(next.date, withTime: true)} · ${next.statusLabel}'
                  '${next.participantCount > 0 ? ' · ${next.participantCount}명' : ''}',
                  style: const TextStyle(
                    color: AppColors.primaryBright,
                    fontWeight: FontWeight.w600,
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

Color _typeColor(String type) => switch (type) {
  'LEAGUE' => const Color(0xFFB57BFF),
  'CHAMP' => AppColors.warning,
  'EVENT' => AppColors.primaryBright,
  _ => AppColors.textSecondary,
};

Color tournamentTypeColor(String type) => _typeColor(type);
