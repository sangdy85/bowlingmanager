import 'package:bowlingmanager_mobile/features/centers/application/center_providers.dart';
import 'package:bowlingmanager_mobile/features/centers/data/centers_api.dart';
import 'package:bowlingmanager_mobile/features/centers/domain/center_models.dart';
import 'package:bowlingmanager_mobile/features/centers/presentation/center_round_screen.dart';
import 'package:bowlingmanager_mobile/features/centers/presentation/center_tournament_screen.dart';
import 'package:bowlingmanager_mobile/features/centers/presentation/centers_screen.dart';
import 'package:bowlingmanager_mobile/features/centers/presentation/league_leaderboard_screens.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

const String _base = '/centers/c1/tournaments/t1';

class _FakeCentersApi implements CentersApi {
  @override
  Future<List<CenterSummary>> fetchCenters() async => <CenterSummary>[
    CenterSummary.fromJson(<String, dynamic>{
      'id': 'c1',
      'name': '테스트 볼링장',
      'address': '서울시 어딘가',
      'isMember': true,
      'activeTournamentCount': 2,
    }),
  ];

  @override
  Future<CenterDetail> fetchCenter(String centerId) async =>
      CenterDetail.fromJson(<String, dynamic>{
        'id': 'c1',
        'name': '테스트 볼링장',
        'address': '서울시 어딘가',
        'membership': <String, dynamic>{'teamName': '배볼러'},
        'webUrl': 'https://www.bowlingmanager.co.kr/centers/c1',
        'tournaments': <Map<String, dynamic>>[
          <String, dynamic>{
            'id': 't1',
            'name': '2026 상주리그',
            'type': 'LEAGUE',
            'typeLabel': '상주리그',
            'status': 'ONGOING',
            'statusLabel': '진행 중',
            'startDate': '2026-03-01T10:00:00.000Z',
            'endDate': '2026-12-01T10:00:00.000Z',
            'nextRound': <String, dynamic>{
              'id': 'r9',
              'roundNumber': 9,
              'date': '2026-12-02T10:30:00.000Z',
              'status': 'UPCOMING',
              'statusLabel': '진행 예정',
              'participantCount': 0,
              'isRegistered': false,
            },
          },
          <String, dynamic>{
            'id': 't0',
            'name': '여름 이벤트전',
            'type': 'EVENT',
            'typeLabel': '이벤트전',
            'status': 'FINISHED',
            'statusLabel': '종료',
            'startDate': '2026-07-01T10:00:00.000Z',
            'endDate': '2026-07-01T10:00:00.000Z',
          },
        ],
      });

  @override
  Future<CenterTournamentDetail> fetchTournament(
    String centerId,
    String tournamentId,
  ) async => CenterTournamentDetail.fromJson(<String, dynamic>{
    'id': 't1',
    'name': '2026 상주리그',
    'type': 'LEAGUE',
    'typeLabel': '상주리그',
    'status': 'ONGOING',
    'statusLabel': '진행 중',
    'center': <String, dynamic>{'name': '테스트 볼링장'},
    'isRegistered': true,
    'hasTeamLeaderboard': true,
    'hasIndividualLeaderboard': true,
    'infoItems': <Map<String, dynamic>>[
      <String, dynamic>{'label': '경기 방식', 'value': '4인조 3게임'},
    ],
    'rounds': <Map<String, dynamic>>[
      <String, dynamic>{
        'id': 'r1',
        'roundNumber': 1,
        'label': '1주차',
        'date': '2026-03-04T10:30:00.000Z',
        'status': 'FINISHED',
        'statusLabel': '종료',
        'hasResults': true,
      },
    ],
  });

  @override
  Future<LeagueTeamLeaderboard> fetchTeamLeaderboard(
    String centerId,
    String tournamentId,
  ) async => LeagueTeamLeaderboard.fromJson(<String, dynamic>{
    'tournament': <String, dynamic>{'name': '2026 상주리그'},
    'currentRound': 8,
    'standings': <Map<String, dynamic>>[
      <String, dynamic>{
        'rank': 1,
        'name': '배볼러',
        'wins': 20,
        'draws': 1,
        'losses': 3,
        'points': 20.5,
        'totalPinfall': 18000,
        'average': 187.5,
        'highSeries': 2500,
        'highGame': 900,
        'isMine': true,
      },
    ],
    'awards': <String, dynamic>{
      'team': <String, dynamic>{
        'average': <Map<String, dynamic>>[
          <String, dynamic>{'rank': 1, 'name': '배볼러', 'value': 750.2},
        ],
      },
      'individual': <String, dynamic>{},
    },
  });

  @override
  Future<LeagueIndividualLeaderboard> fetchIndividualLeaderboard(
    String centerId,
    String tournamentId,
  ) async => LeagueIndividualLeaderboard.fromJson(<String, dynamic>{
    'tournament': <String, dynamic>{'name': '2026 상주리그'},
    'currentRound': 8,
    'top': <Map<String, dynamic>>[
      <String, dynamic>{
        'rank': 1,
        'name': '홍길동',
        'teamName': '배볼러',
        'games': 24,
        'average': 201.3,
        'isMe': true,
      },
    ],
    'teams': <Map<String, dynamic>>[
      <String, dynamic>{
        'rank': 1,
        'name': '배볼러',
        'players': <Map<String, dynamic>>[
          <String, dynamic>{'rank': 1, 'name': '홍길동', 'games': 24},
        ],
      },
    ],
  });

  @override
  Future<CenterRoundDetail> fetchRound(
    String centerId,
    String tournamentId,
    String roundId,
  ) async => roundId == 'league'
      ? CenterRoundDetail.fromJson(<String, dynamic>{
          'id': 'league',
          'label': '1주차',
          'status': 'FINISHED',
          'statusLabel': '종료',
          'tournament': <String, dynamic>{
            'name': '2026 상주리그',
            'type': 'LEAGUE',
          },
          'league': <String, dynamic>{
            'matchups': <Map<String, dynamic>>[
              <String, dynamic>{
                'id': 'm1',
                'lanes': '1-2',
                'status': 'FINISHED',
                'teamA': <String, dynamic>{
                  'name': '배볼러',
                  'points': 3,
                  'record': '3승1패',
                  'games': <int>[700, 720, 710],
                  'total': 2130,
                  'players': <Map<String, dynamic>>[
                    <String, dynamic>{
                      'name': '홍길동',
                      'handicap': 5,
                      'games': <int>[200, 210, 190],
                      'series': 600,
                      'isMe': true,
                    },
                  ],
                },
                'teamB': <String, dynamic>{
                  'name': '스트라이크',
                  'points': 1,
                  'record': '1승3패',
                  'games': <int>[690, 700, 705],
                  'total': 2095,
                },
              },
            ],
          },
        })
      : CenterRoundDetail.fromJson(<String, dynamic>{
          'id': 'champ',
          'label': '3회차',
          'status': 'FINISHED',
          'statusLabel': '종료',
          'myLane': '5-2',
          'tournament': <String, dynamic>{'name': '챔프전', 'type': 'CHAMP'},
          'champ': <String, dynamic>{
            'gameCount': 3,
            'results': <Map<String, dynamic>>[
              <String, dynamic>{
                'rank': 1,
                'name': '김볼링',
                'lane': '3-1',
                'games': <int>[220, 230, 240],
                'handicap': 0,
                'total': 690,
              },
            ],
          },
          'lanes': <Map<String, dynamic>>[
            <String, dynamic>{
              'lane': '3-1',
              'laneNumber': 3,
              'name': '김볼링',
              'teamName': '센터',
            },
            <String, dynamic>{
              'lane': '5-2',
              'laneNumber': 5,
              'name': '홍길동',
              'isMe': true,
            },
          ],
        });
}

Widget _app(String initialLocation) {
  final GoRouter router = GoRouter(
    initialLocation: initialLocation,
    routes: <RouteBase>[
      GoRoute(path: '/centers', builder: (_, _) => const CentersScreen()),
      GoRoute(
        path: '/centers/:centerId',
        builder: (_, GoRouterState state) =>
            CenterDetailScreen(centerId: state.pathParameters['centerId']!),
      ),
      GoRoute(
        path: _base,
        builder: (_, _) =>
            const CenterTournamentScreen(centerId: 'c1', tournamentId: 't1'),
      ),
      GoRoute(
        path: '$_base/leaderboard',
        builder: (_, _) => const LeagueTeamLeaderboardScreen(
          centerId: 'c1',
          tournamentId: 't1',
        ),
      ),
      GoRoute(
        path: '$_base/individual-leaderboard',
        builder: (_, _) => const LeagueIndividualLeaderboardScreen(
          centerId: 'c1',
          tournamentId: 't1',
        ),
      ),
      GoRoute(
        path: '$_base/rounds/:roundId',
        builder: (_, GoRouterState state) => CenterRoundScreen(
          centerId: 'c1',
          tournamentId: 't1',
          roundId: state.pathParameters['roundId']!,
        ),
      ),
    ],
  );
  return ProviderScope(
    overrides: [centersApiProvider.overrideWithValue(_FakeCentersApi())],
    child: MaterialApp.router(routerConfig: router),
  );
}

void _phone(WidgetTester tester) {
  tester.view.physicalSize = const Size(360, 760);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

void main() {
  testWidgets('center list opens a center with active and past tournaments', (
    WidgetTester tester,
  ) async {
    _phone(tester);
    await tester.pumpWidget(_app('/centers'));
    await tester.pumpAndSettle();
    expect(find.text('테스트 볼링장'), findsOneWidget);
    expect(find.text('내 볼링장'), findsOneWidget);

    await tester.tap(find.byKey(const Key('center-c1')));
    await tester.pumpAndSettle();
    expect(find.text('진행 · 예정 대회'), findsOneWidget);
    expect(find.text('2026 상주리그'), findsOneWidget);
    expect(find.text('지난 대회'), findsOneWidget);
    expect(find.text('여름 이벤트전'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('league tournament links to standings and weekly results', (
    WidgetTester tester,
  ) async {
    _phone(tester);
    await tester.pumpWidget(_app(_base));
    await tester.pumpAndSettle();
    expect(find.text('참가 신청함'), findsOneWidget);
    expect(find.text('4인조 3게임'), findsOneWidget);

    await tester.tap(find.byKey(const Key('team-leaderboard-link')));
    await tester.pumpAndSettle();
    expect(find.text('8주차까지 집계'), findsOneWidget);
    expect(find.text('배볼러'), findsWidgets);
    expect(find.text('팀 시상'), findsOneWidget);
    expect(find.text('개인 시상'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('individual leaderboard switches between top and per team', (
    WidgetTester tester,
  ) async {
    _phone(tester);
    await tester.pumpWidget(_app('$_base/individual-leaderboard'));
    await tester.pumpAndSettle();
    expect(find.text('201.3'), findsOneWidget);
    await tester.tap(find.text('팀별 기록'));
    await tester.pumpAndSettle();
    expect(find.text('1. 배볼러'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('league round shows matchup points and expands team scores', (
    WidgetTester tester,
  ) async {
    _phone(tester);
    await tester.pumpWidget(_app('$_base/rounds/league'));
    await tester.pumpAndSettle();
    expect(find.text('3 : 1'), findsOneWidget);
    await tester.tap(find.byKey(const Key('matchup-m1')));
    await tester.pumpAndSettle();
    expect(find.text('홍길동'), findsOneWidget);
    expect(find.text('2130'), findsWidgets);
    expect(tester.takeException(), isNull);
  });

  testWidgets('champ round shows my lane, results and the lane draw list', (
    WidgetTester tester,
  ) async {
    _phone(tester);
    await tester.pumpWidget(_app('$_base/rounds/champ'));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('my-lane')), findsOneWidget);
    expect(find.text('690'), findsOneWidget);
    await tester.tap(find.text('레인 배정 (2)'));
    await tester.pumpAndSettle();
    expect(find.text('홍길동'), findsOneWidget);
    expect(find.text('5-2'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
