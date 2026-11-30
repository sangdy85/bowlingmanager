import 'package:bowlingmanager_mobile/core/network/api_exception.dart';
import 'package:bowlingmanager_mobile/features/centers/domain/center_models.dart';
import 'package:dio/dio.dart';

abstract interface class CentersApi {
  Future<List<CenterSummary>> fetchCenters();
  Future<CenterDetail> fetchCenter(String centerId);
  Future<CenterTournamentDetail> fetchTournament(
    String centerId,
    String tournamentId,
  );
  Future<LeagueTeamLeaderboard> fetchTeamLeaderboard(
    String centerId,
    String tournamentId,
  );
  Future<LeagueIndividualLeaderboard> fetchIndividualLeaderboard(
    String centerId,
    String tournamentId,
  );
  Future<CenterRoundDetail> fetchRound(
    String centerId,
    String tournamentId,
    String roundId,
  );
}

class MobileCentersApi implements CentersApi {
  MobileCentersApi(this._dio);

  final Dio _dio;

  static String _tournamentPath(String centerId, String tournamentId) =>
      '/centers/${Uri.encodeComponent(centerId)}/tournaments/${Uri.encodeComponent(tournamentId)}';

  Future<Map<String, dynamic>> _get(String path) async {
    try {
      final Response<dynamic> response = await _dio.get<dynamic>(path);
      final Object? body = response.data;
      if (body is! Map || body['success'] != true || body['data'] is! Map) {
        throw const FormatException('Invalid API response envelope.');
      }
      return Map<String, dynamic>.from(body['data'] as Map);
    } on DioException catch (error) {
      throw ApiException.fromDio(error);
    } on FormatException {
      throw ApiException.malformedResponse();
    }
  }

  @override
  Future<List<CenterSummary>> fetchCenters() async {
    final Map<String, dynamic> data = await _get('/centers');
    final Object? items = data['items'];
    if (items is! List) throw ApiException.malformedResponse();
    return items
        .whereType<Map>()
        .map(
          (Map item) => CenterSummary.fromJson(Map<String, dynamic>.from(item)),
        )
        .toList(growable: false);
  }

  @override
  Future<CenterDetail> fetchCenter(String centerId) async =>
      CenterDetail.fromJson(
        await _get('/centers/${Uri.encodeComponent(centerId)}'),
      );

  @override
  Future<CenterTournamentDetail> fetchTournament(
    String centerId,
    String tournamentId,
  ) async => CenterTournamentDetail.fromJson(
    await _get(_tournamentPath(centerId, tournamentId)),
  );

  @override
  Future<LeagueTeamLeaderboard> fetchTeamLeaderboard(
    String centerId,
    String tournamentId,
  ) async => LeagueTeamLeaderboard.fromJson(
    await _get('${_tournamentPath(centerId, tournamentId)}/leaderboard'),
  );

  @override
  Future<LeagueIndividualLeaderboard> fetchIndividualLeaderboard(
    String centerId,
    String tournamentId,
  ) async => LeagueIndividualLeaderboard.fromJson(
    await _get(
      '${_tournamentPath(centerId, tournamentId)}/individual-leaderboard',
    ),
  );

  @override
  Future<CenterRoundDetail> fetchRound(
    String centerId,
    String tournamentId,
    String roundId,
  ) async => CenterRoundDetail.fromJson(
    await _get(
      '${_tournamentPath(centerId, tournamentId)}/rounds/${Uri.encodeComponent(roundId)}',
    ),
  );
}
