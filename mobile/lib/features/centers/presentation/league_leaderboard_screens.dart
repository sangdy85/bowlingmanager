import 'package:bowlingmanager_mobile/core/theme/app_colors.dart';
import 'package:bowlingmanager_mobile/features/centers/application/center_providers.dart';
import 'package:bowlingmanager_mobile/features/centers/domain/center_models.dart';
import 'package:bowlingmanager_mobile/features/centers/presentation/center_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class LeagueTeamLeaderboardScreen extends ConsumerWidget {
  const LeagueTeamLeaderboardScreen({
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
    final AsyncValue<LeagueTeamLeaderboard> value = ref.watch(
      centerTeamLeaderboardProvider(request),
    );
    return Scaffold(
      appBar: AppBar(
        title: const Text('팀 누적 순위표'),
        actions: <Widget>[WebLinkButton(url: value.value?.webUrl)],
      ),
      body: value.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (Object error, _) => CenterAsyncError(
          message: centerErrorMessage(error, '순위표를 불러오지 못했습니다.'),
          onRetry: () => ref.invalidate(centerTeamLeaderboardProvider(request)),
        ),
        data: (LeagueTeamLeaderboard board) {
          final List<LeagueTeamStanding> standings = board.standings;
          return RefreshIndicator(
            onRefresh: () =>
                ref.refresh(centerTeamLeaderboardProvider(request).future),
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
              children: <Widget>[
                Text(
                  board.tournamentName,
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                Text(
                  board.currentRound > 0
                      ? '${board.currentRound}주차까지 집계'
                      : '아직 집계된 경기가 없습니다.',
                  style: const TextStyle(color: AppColors.textSecondary),
                ),
                if (board.reportNotice != null) ...<Widget>[
                  const SizedBox(height: 10),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Text('📢 ${board.reportNotice}'),
                    ),
                  ),
                ],
                const CenterSectionTitle('팀 순위'),
                if (standings.isEmpty)
                  const CenterEmpty(message: '완료된 경기가 아직 없습니다.')
                else
                  CenterTable(
                    columns: const <String>[
                      '순위',
                      '팀',
                      '승',
                      '무',
                      '패',
                      '승점',
                      '총핀',
                      '평균',
                      'HS',
                      'HG',
                    ],
                    numericFrom: 2,
                    highlighted: <int>{
                      for (int index = 0; index < standings.length; index++)
                        if (standings[index].isMine) index,
                    },
                    rows: standings
                        .map(
                          (LeagueTeamStanding row) => <String>[
                            '${row.rank}',
                            row.name,
                            '${row.wins}',
                            '${row.draws}',
                            '${row.losses}',
                            formatAverage(row.points),
                            '${row.totalPinfall}',
                            formatAverage(row.average),
                            '${row.highSeries}',
                            '${row.highGame}',
                          ],
                        )
                        .toList(growable: false),
                  ),
                if (!board.teamAwards.isEmpty) ...<Widget>[
                  const CenterSectionTitle('팀 시상'),
                  _AwardCard(group: board.teamAwards),
                ],
                if (!board.individualAwards.isEmpty) ...<Widget>[
                  const CenterSectionTitle('개인 시상'),
                  _AwardCard(group: board.individualAwards),
                ],
              ],
            ),
          );
        },
      ),
    );
  }
}

class _AwardCard extends StatelessWidget {
  const _AwardCard({required this.group});

  final LeagueAwardGroup group;

  @override
  Widget build(BuildContext context) {
    Widget section(String title, List<LeagueAwardRow> rows) {
      if (rows.isEmpty) return const SizedBox.shrink();
      return Padding(
        padding: const EdgeInsets.only(bottom: 10),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(
              title,
              style: const TextStyle(
                color: AppColors.textSecondary,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 4),
            for (final LeagueAwardRow row in rows)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: Row(
                  children: <Widget>[
                    SizedBox(width: 28, child: Text('${row.rank}위')),
                    const SizedBox(width: 6),
                    Expanded(
                      child: Text(
                        row.teamName == null
                            ? row.name
                            : '${row.name} · ${row.teamName}',
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                    Text(
                      formatAverage(row.value),
                      style: const TextStyle(fontWeight: FontWeight.w800),
                    ),
                  ],
                ),
              ),
          ],
        ),
      );
    }

    return Card(
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 4),
        child: Column(
          children: <Widget>[
            section('에버리지', group.average),
            section('하이 시리즈', group.highSeries),
            section('하이 게임', group.highGame),
          ],
        ),
      ),
    );
  }
}

class LeagueIndividualLeaderboardScreen extends ConsumerStatefulWidget {
  const LeagueIndividualLeaderboardScreen({
    required this.centerId,
    required this.tournamentId,
    super.key,
  });

  final String centerId;
  final String tournamentId;

  @override
  ConsumerState<LeagueIndividualLeaderboardScreen> createState() =>
      _LeagueIndividualLeaderboardScreenState();
}

class _LeagueIndividualLeaderboardScreenState
    extends ConsumerState<LeagueIndividualLeaderboardScreen> {
  bool _byTeam = false;

  @override
  Widget build(BuildContext context) {
    final CenterTournamentRequest request = (
      centerId: widget.centerId,
      tournamentId: widget.tournamentId,
    );
    final AsyncValue<LeagueIndividualLeaderboard> value = ref.watch(
      centerIndividualLeaderboardProvider(request),
    );
    return Scaffold(
      appBar: AppBar(
        title: const Text('개인 순위표'),
        actions: <Widget>[WebLinkButton(url: value.value?.webUrl)],
      ),
      body: value.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (Object error, _) => CenterAsyncError(
          message: centerErrorMessage(error, '개인 순위표를 불러오지 못했습니다.'),
          onRetry: () =>
              ref.invalidate(centerIndividualLeaderboardProvider(request)),
        ),
        data: (LeagueIndividualLeaderboard board) => RefreshIndicator(
          onRefresh: () =>
              ref.refresh(centerIndividualLeaderboardProvider(request).future),
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
            children: <Widget>[
              Text(
                board.tournamentName,
                style: Theme.of(context).textTheme.titleLarge,
              ),
              Text(
                board.currentRound > 0
                    ? '${board.currentRound}주차까지 집계 · 핸디 포함 기준'
                    : '아직 집계된 경기가 없습니다.',
                style: const TextStyle(color: AppColors.textSecondary),
              ),
              const SizedBox(height: 12),
              SegmentedButton<bool>(
                segments: const <ButtonSegment<bool>>[
                  ButtonSegment<bool>(value: false, label: Text('평균 Top')),
                  ButtonSegment<bool>(value: true, label: Text('팀별 기록')),
                ],
                selected: <bool>{_byTeam},
                onSelectionChanged: (Set<bool> next) =>
                    setState(() => _byTeam = next.first),
              ),
              if (!_byTeam) ...<Widget>[
                if (board.avgMinParticipationPct > 0)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Text(
                      '참여율 ${board.avgMinParticipationPct}% 이상인 선수만 표시됩니다.',
                      style: const TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 12,
                      ),
                    ),
                  ),
                const SizedBox(height: 8),
                if (board.top.isEmpty)
                  const CenterEmpty(message: '집계된 개인 기록이 없습니다.')
                else
                  _playerTable(board.top, withTeam: true),
              ] else ...<Widget>[
                if (board.teams.isEmpty)
                  const Padding(
                    padding: EdgeInsets.only(top: 8),
                    child: CenterEmpty(message: '집계된 개인 기록이 없습니다.'),
                  )
                else
                  for (final LeagueTeamPlayers team in board.teams) ...<Widget>[
                    CenterSectionTitle('${team.rank}. ${team.name}'),
                    _playerTable(team.players, withTeam: false),
                  ],
              ],
            ],
          ),
        ),
      ),
    );
  }

  Widget _playerTable(List<LeaguePlayerRow> rows, {required bool withTeam}) {
    return CenterTable(
      columns: <String>[
        '순위',
        '이름',
        if (withTeam) '팀',
        '게임',
        '핸디',
        '평균',
        '총핀',
        'HS',
        'HG',
      ],
      numericFrom: withTeam ? 3 : 2,
      highlighted: <int>{
        for (int index = 0; index < rows.length; index++)
          if (rows[index].isMe) index,
      },
      rows: rows
          .map(
            (LeaguePlayerRow row) => <String>[
              '${row.rank}',
              row.name,
              if (withTeam) row.teamName ?? '-',
              '${row.games}',
              '${row.handicap}',
              formatAverage(row.average),
              '${row.totalPins}',
              '${row.highSeries}',
              '${row.highGame}',
            ],
          )
          .toList(growable: false),
    );
  }
}
