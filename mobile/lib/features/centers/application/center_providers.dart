import 'package:bowlingmanager_mobile/features/auth/application/auth_providers.dart';
import 'package:bowlingmanager_mobile/features/centers/data/centers_api.dart';
import 'package:bowlingmanager_mobile/features/centers/domain/center_models.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

typedef CenterTournamentRequest = ({String centerId, String tournamentId});
typedef CenterRoundRequest = ({
  String centerId,
  String tournamentId,
  String roundId,
});

final Provider<CentersApi> centersApiProvider = Provider<CentersApi>(
  (Ref ref) => MobileCentersApi(ref.watch(apiClientProvider).dio),
);

final centersProvider = FutureProvider.autoDispose<List<CenterSummary>>(
  (ref) => ref.watch(centersApiProvider).fetchCenters(),
  retry: (_, _) => null,
);

final centerDetailProvider = FutureProvider.autoDispose
    .family<CenterDetail, String>(
      (ref, centerId) => ref.watch(centersApiProvider).fetchCenter(centerId),
      retry: (_, _) => null,
    );

final centerTournamentProvider = FutureProvider.autoDispose
    .family<CenterTournamentDetail, CenterTournamentRequest>(
      (ref, request) => ref
          .watch(centersApiProvider)
          .fetchTournament(request.centerId, request.tournamentId),
      retry: (_, _) => null,
    );

final centerTeamLeaderboardProvider = FutureProvider.autoDispose
    .family<LeagueTeamLeaderboard, CenterTournamentRequest>(
      (ref, request) => ref
          .watch(centersApiProvider)
          .fetchTeamLeaderboard(request.centerId, request.tournamentId),
      retry: (_, _) => null,
    );

final centerIndividualLeaderboardProvider = FutureProvider.autoDispose
    .family<LeagueIndividualLeaderboard, CenterTournamentRequest>(
      (ref, request) => ref
          .watch(centersApiProvider)
          .fetchIndividualLeaderboard(request.centerId, request.tournamentId),
      retry: (_, _) => null,
    );

final centerRoundProvider = FutureProvider.autoDispose
    .family<CenterRoundDetail, CenterRoundRequest>(
      (ref, request) => ref
          .watch(centersApiProvider)
          .fetchRound(request.centerId, request.tournamentId, request.roundId),
      retry: (_, _) => null,
    );
