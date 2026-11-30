import 'package:bowlingmanager_mobile/core/theme/app_colors.dart';
import 'package:bowlingmanager_mobile/features/centers/application/center_providers.dart';
import 'package:bowlingmanager_mobile/features/centers/domain/center_models.dart';
import 'package:bowlingmanager_mobile/features/centers/presentation/center_widgets.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

class CenterRoundScreen extends ConsumerStatefulWidget {
  const CenterRoundScreen({
    required this.centerId,
    required this.tournamentId,
    required this.roundId,
    super.key,
  });

  final String centerId;
  final String tournamentId;
  final String roundId;

  @override
  ConsumerState<CenterRoundScreen> createState() => _CenterRoundScreenState();
}

class _CenterRoundScreenState extends ConsumerState<CenterRoundScreen> {
  bool _showLanes = false;

  @override
  Widget build(BuildContext context) {
    final CenterRoundRequest request = (
      centerId: widget.centerId,
      tournamentId: widget.tournamentId,
      roundId: widget.roundId,
    );
    final AsyncValue<CenterRoundDetail> value = ref.watch(
      centerRoundProvider(request),
    );
    return Scaffold(
      appBar: AppBar(
        title: Text(value.value?.label ?? '경기 결과'),
        actions: <Widget>[WebLinkButton(url: value.value?.webUrl)],
      ),
      body: value.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (Object error, _) => CenterAsyncError(
          message: centerErrorMessage(error, '경기 결과를 불러오지 못했습니다.'),
          onRetry: () => ref.invalidate(centerRoundProvider(request)),
        ),
        data: (CenterRoundDetail round) => RefreshIndicator(
          onRefresh: () => ref.refresh(centerRoundProvider(request).future),
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 32),
            children: <Widget>[
              Text(
                round.tournamentName,
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: 4),
              Wrap(
                spacing: 8,
                runSpacing: 6,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: <Widget>[
                  Text(
                    '${round.label} · ${formatCenterDate(round.date, withTime: true)}',
                    style: const TextStyle(color: AppColors.textSecondary),
                  ),
                  StatusChip(status: round.status, label: round.statusLabel),
                ],
              ),
              if (round.myLane != null) ...<Widget>[
                const SizedBox(height: 12),
                Card(
                  color: AppColors.primary.withValues(alpha: 0.18),
                  child: ListTile(
                    key: const Key('my-lane'),
                    leading: const Icon(
                      Icons.flag_rounded,
                      color: AppColors.primaryBright,
                    ),
                    title: Text('내 레인 ${round.myLane}'),
                    subtitle: const Text('레인-순번 형식입니다.'),
                  ),
                ),
              ],
              if (round.isLeague)
                ..._leagueBody(round)
              else
                ..._champBody(round),
            ],
          ),
        ),
      ),
    );
  }

  List<Widget> _leagueBody(CenterRoundDetail round) {
    if (round.matchups.isEmpty) {
      return const <Widget>[
        SizedBox(height: 12),
        CenterEmpty(message: '이 주차의 대진이 아직 없습니다.'),
      ];
    }
    return <Widget>[
      const CenterSectionTitle('대진 · 팀 기록'),
      for (final LeagueMatchup matchup in round.matchups)
        _MatchupCard(matchup: matchup),
    ];
  }

  List<Widget> _champBody(CenterRoundDetail round) {
    return <Widget>[
      const SizedBox(height: 12),
      SegmentedButton<bool>(
        segments: <ButtonSegment<bool>>[
          ButtonSegment<bool>(
            value: false,
            label: Text('경기 결과 (${round.results.length})'),
          ),
          ButtonSegment<bool>(
            value: true,
            label: Text('레인 배정 (${round.lanes.length})'),
          ),
        ],
        selected: <bool>{_showLanes},
        onSelectionChanged: (Set<bool> next) =>
            setState(() => _showLanes = next.first),
      ),
      const SizedBox(height: 10),
      if (!_showLanes)
        if (round.results.isEmpty)
          const CenterEmpty(message: '아직 입력된 점수가 없습니다.')
        else
          CenterTable(
            columns: <String>[
              '순위',
              '이름',
              '레인',
              for (int game = 1; game <= round.gameCount; game++) '$game G',
              '핸디',
              '합계',
            ],
            numericFrom: 3,
            highlighted: <int>{
              for (int index = 0; index < round.results.length; index++)
                if (round.results[index].isMe) index,
            },
            rows: round.results
                .map(
                  (ChampResultRow row) => <String>[
                    '${row.rank}',
                    <String>[
                      row.name,
                      if (row.isFemaleChamp) '(여)',
                      if (row.teamName != null) '· ${row.teamName}',
                    ].join(' '),
                    row.lane ?? '-',
                    for (int index = 0; index < round.gameCount; index++)
                      index < row.games.length ? '${row.games[index]}' : '0',
                    '${row.handicap}',
                    '${row.total}',
                  ],
                )
                .toList(growable: false),
          )
      else if (round.lanes.isEmpty)
        const CenterEmpty(message: '아직 레인 배정 결과가 없습니다.')
      else
        CenterTable(
          columns: const <String>['레인', '이름', '소속'],
          numericFrom: 3,
          highlighted: <int>{
            for (int index = 0; index < round.lanes.length; index++)
              if (round.lanes[index].isMe) index,
          },
          rows: round.lanes
              .map(
                (LaneAssignment row) => <String>[
                  row.lane,
                  row.name,
                  row.teamName ?? '-',
                ],
              )
              .toList(growable: false),
        ),
    ];
  }
}

class _MatchupCard extends StatelessWidget {
  const _MatchupCard({required this.matchup});

  final LeagueMatchup matchup;

  @override
  Widget build(BuildContext context) {
    final LeagueMatchSide a = matchup.teamA;
    final LeagueMatchSide b = matchup.teamB;
    final bool finished = matchup.status == 'FINISHED';
    return Card(
      child: ExpansionTile(
        key: Key('matchup-${matchup.id}'),
        tilePadding: const EdgeInsets.symmetric(horizontal: 14),
        childrenPadding: const EdgeInsets.fromLTRB(14, 0, 14, 12),
        title: Row(
          children: <Widget>[
            Expanded(child: _sideSummary(a, alignEnd: false)),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 8),
              child: Column(
                children: <Widget>[
                  if (matchup.lanes != null)
                    Text(
                      '${matchup.lanes} 레인',
                      style: const TextStyle(
                        color: AppColors.textSecondary,
                        fontSize: 11,
                      ),
                    ),
                  Text(
                    finished
                        ? '${formatAverage(a.points ?? 0)} : ${formatAverage(b.points ?? 0)}'
                        : 'vs',
                    style: const TextStyle(
                      fontSize: 16,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                ],
              ),
            ),
            Expanded(child: _sideSummary(b, alignEnd: true)),
          ],
        ),
        children: <Widget>[
          _sideTable(a),
          const SizedBox(height: 8),
          _sideTable(b),
        ],
      ),
    );
  }

  Widget _sideSummary(LeagueMatchSide side, {required bool alignEnd}) => Column(
    crossAxisAlignment: alignEnd
        ? CrossAxisAlignment.end
        : CrossAxisAlignment.start,
    children: <Widget>[
      Text(
        side.name,
        overflow: TextOverflow.ellipsis,
        textAlign: alignEnd ? TextAlign.end : TextAlign.start,
        style: const TextStyle(fontWeight: FontWeight.w800),
      ),
      Text(
        <String>[
          if (side.total > 0) '${side.total}',
          if (side.record != null) side.record!,
        ].join(' · '),
        style: const TextStyle(color: AppColors.textSecondary, fontSize: 12),
      ),
    ],
  );

  Widget _sideTable(LeagueMatchSide side) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Text(
          '${side.name}${side.lane == null ? '' : ' · ${side.lane}레인'}',
          style: const TextStyle(fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 4),
        CenterTable(
          columns: const <String>['이름', '핸디', '1G', '2G', '3G', '합계'],
          highlighted: <int>{
            for (int index = 0; index < side.players.length; index++)
              if (side.players[index].isMe) index,
          },
          rows: <List<String>>[
            for (final LeagueMatchPlayer player in side.players)
              <String>[
                player.name,
                '${player.handicap}',
                for (int index = 0; index < 3; index++)
                  index < player.games.length ? '${player.games[index]}' : '0',
                '${player.series}',
              ],
            <String>[
              '팀 합계 (핸디 포함)',
              '',
              for (int index = 0; index < 3; index++)
                index < side.games.length ? '${side.games[index]}' : '0',
              '${side.total}',
            ],
          ],
        ),
      ],
    );
  }
}
