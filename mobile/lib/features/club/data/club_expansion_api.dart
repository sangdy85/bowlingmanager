import 'dart:convert';
import 'dart:typed_data';

import 'package:bowlingmanager_mobile/core/network/api_client.dart';
import 'package:bowlingmanager_mobile/core/network/api_exception.dart';
import 'package:bowlingmanager_mobile/features/capture/domain/capture_models.dart';
import 'package:bowlingmanager_mobile/features/club/domain/club_expansion_models.dart';
import 'package:bowlingmanager_mobile/features/club/domain/club_legacy_import_models.dart';
import 'package:bowlingmanager_mobile/features/club/domain/club_season_final_models.dart';
import 'package:dio/dio.dart';

class ClubExpansionApi {
  ClubExpansionApi(this._dio);
  final Dio _dio;

  Future<ClubSeasonFinals> fetchSeasonFinals(String teamId) async =>
      _guard(() async {
        final response = await _dio.get<dynamic>(
          '/teams/${Uri.encodeComponent(teamId)}/season-finals',
        );
        return ClubSeasonFinals.fromJson(_data(response.data));
      });
  Future<ClubSeasonFinalDetail> fetchSeasonFinal(
    String teamId,
    String finalId,
  ) async => _guard(() async {
    final response = await _dio.get<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/season-finals/${Uri.encodeComponent(finalId)}',
    );
    return ClubSeasonFinalDetail.fromJson(_data(response.data));
  });
  Future<String> createSeasonFinal(
    String teamId,
    String seasonId,
    String name,
    String competitionMode,
  ) async => _guard(() async {
    final response = await _dio.post<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/season-finals',
      data: <String, String>{
        'seasonId': seasonId,
        'name': name,
        'competitionMode': competitionMode,
      },
    );
    final data = _data(response.data);
    if (data['tournamentId'] is! String) {
      throw const FormatException('Invalid tournament id.');
    }
    return data['tournamentId'] as String;
  });

  Future<ClubMemberProfile> fetchMember(
    String teamId,
    String memberId,
    int year,
  ) async => _guard(() async {
    final response = await _dio.get<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/members/${Uri.encodeComponent(memberId)}',
      queryParameters: <String, Object>{'year': year},
    );
    return ClubMemberProfile.fromJson(_map(_data(response.data)['member']));
  });
  Future<ClubTeamProfile> fetchProfile(String teamId) async => _guard(() async {
    final response = await _dio.get<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/profile',
    );
    return ClubTeamProfile.fromJson(_map(_data(response.data)['profile']));
  });
  Future<ClubTeamProfile> updateProfile(
    String teamId,
    Map<String, dynamic> body,
  ) async => _guard(() async {
    final response = await _dio.patch<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/profile',
      data: body,
    );
    return ClubTeamProfile.fromJson(_map(_data(response.data)['profile']));
  });
  Future<void> updateSeasonRankingMode(
    String teamId,
    String seasonId,
    String rankingMode, {
    bool confirmed = false,
  }) async => _guard(() async {
    await _dio.patch<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/seasons/${Uri.encodeComponent(seasonId)}/ranking-mode',
      data: <String, Object>{
        'rankingMode': rankingMode,
        'confirmed': confirmed,
      },
    );
  });

  Future<ClubSeason> createSeason(
    String teamId, {
    required String name,
    required String startDate,
    required String endDate,
    required String rankingMode,
  }) async => _guard(() async {
    final response = await _dio.post<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/seasons',
      data: <String, String>{
        'name': name,
        'startDate': startDate,
        'endDate': endDate,
        'rankingMode': rankingMode,
      },
    );
    return ClubSeason.fromJson(_data(response.data));
  });

  Future<ClubSeasonFinalRanking> finalizeSeason(
    String teamId,
    String seasonId, {
    List<String>? orderedMemberIds,
    List<Map<String, Object?>>? entries,
  }) async => _guard(() async {
    final response = await _dio.post<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/seasons/${Uri.encodeComponent(seasonId)}/final-ranking',
      data: <String, Object>{
        'orderedMemberIds': ?orderedMemberIds,
        'entries': ?entries,
      },
    );
    return ClubSeasonFinalRanking.fromJson(_data(response.data));
  });

  Future<ClubHistoricalRankingSnapshot> saveExplicitSeasonRanking(
    String teamId,
    String seasonId,
    List<Map<String, Object?>> entries,
  ) async => _guard(() async {
    final response = await _dio.put<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/seasons/${Uri.encodeComponent(seasonId)}/explicit-ranking',
      data: <String, Object>{'entries': entries},
    );
    return ClubHistoricalRankingSnapshot.fromJson(_data(response.data));
  });

  Future<void> createManualCompetition(
    String teamId,
    String seasonId,
    Map<String, Object> body,
  ) async => _guard(() async {
    await _dio.post<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/seasons/${Uri.encodeComponent(seasonId)}/manual-competitions',
      data: body,
    );
  });

  Future<List<ClubSeasonManualCompetition>> fetchManualCompetitions(
    String teamId,
    String seasonId,
  ) async => _guard(() async {
    final response = await _dio.get<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/seasons/${Uri.encodeComponent(seasonId)}/manual-competitions',
    );
    final value = _data(response.data)['competitions'];
    if (value is! List) throw const FormatException('Invalid competitions.');
    return List<ClubSeasonManualCompetition>.unmodifiable(
      value.map((item) => ClubSeasonManualCompetition.fromJson(_map(item))),
    );
  });

  Future<void> updateManualCompetition(
    String teamId,
    String seasonId,
    String competitionId,
    Map<String, Object> body,
  ) async => _guard(() async {
    await _dio.patch<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/seasons/${Uri.encodeComponent(seasonId)}/manual-competitions/${Uri.encodeComponent(competitionId)}',
      data: body,
    );
  });

  Future<void> saveStructuredSeasonRanking(
    String teamId,
    String seasonId, {
    required List<Map<String, Object?>> competitions,
    required List<Map<String, Object>> targetTotals,
  }) async => _guard(() async {
    await _dio.post<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/seasons/${Uri.encodeComponent(seasonId)}/structured-ranking',
      data: <String, Object>{
        'competitions': competitions,
        'targetTotals': targetTotals,
      },
    );
  });

  Future<Uint8List> fetchRankingImage(
    String teamId,
    String seasonId,
    String imageId,
  ) async => _guard(() async {
    final response = await _dio.get<List<int>>(
      '/teams/${Uri.encodeComponent(teamId)}/seasons/${Uri.encodeComponent(seasonId)}/ranking-images/${Uri.encodeComponent(imageId)}',
      options: Options(responseType: ResponseType.bytes),
    );
    final bytes = response.data;
    if (bytes == null || bytes.isEmpty) {
      throw const FormatException('Invalid ranking image.');
    }
    return Uint8List.fromList(bytes);
  });

  Future<void> uploadRankingImage(
    String teamId,
    String seasonId,
    CaptureImageData image,
  ) async => _guard(() async {
    await _dio.post<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/seasons/${Uri.encodeComponent(seasonId)}/ranking-images',
      data: FormData.fromMap(<String, dynamic>{
        'image': MultipartFile.fromBytes(
          image.bytes,
          filename: image.fileName,
          contentType: DioMediaType.parse(image.mimeType),
        ),
      }),
      options: Options(sendTimeout: mobileUploadSendTimeout),
    );
  });

  Future<void> deleteRankingImage(
    String teamId,
    String seasonId,
    String imageId,
  ) async => _guard(() async {
    await _dio.delete<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/seasons/${Uri.encodeComponent(seasonId)}/ranking-images/${Uri.encodeComponent(imageId)}',
    );
  });
  Future<ClubSeasonRanking> fetchSeasonRanking(
    String teamId, {
    String? seasonId,
    int? year,
    String competitionType = 'ALL',
  }) async => _guard(() async {
    final response = await _dio.get<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/season-ranking',
      queryParameters: <String, Object>{
        ..._seasonQuery(seasonId, competitionType),
        'year': ?year,
      },
    );
    return ClubSeasonRanking.fromJson(_data(response.data));
  });
  Future<ClubSeasonRankingRow> fetchSeasonMember(
    String teamId,
    String memberId, {
    String? seasonId,
    String competitionType = 'ALL',
  }) async => _guard(() async {
    final response = await _dio.get<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/season-ranking/members/${Uri.encodeComponent(memberId)}',
      queryParameters: _seasonQuery(seasonId, competitionType),
    );
    return ClubSeasonRankingRow.fromJson(_map(_data(response.data)['member']));
  });
  Future<int> createSeasonPointAdjustment(
    String teamId,
    String seasonId, {
    required String memberId,
    required int delta,
    required String reason,
  }) async => _guard(() async {
    final response = await _dio.post<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/seasons/${Uri.encodeComponent(seasonId)}/point-adjustments',
      data: <String, Object>{
        'memberId': memberId,
        'delta': delta,
        'reason': reason,
      },
    );
    final data = _data(response.data);
    if (data['totalPoints'] is! int) {
      throw const FormatException('Invalid season adjustment.');
    }
    return data['totalPoints'] as int;
  });
  Future<ClubLegacyImportPreview> previewSeasonLegacyImport(
    String teamId,
    String seasonId, {
    required String mode,
    required List<ClubLegacyImportRow> rows,
  }) async => _guard(() async {
    final response = await _dio.post<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/seasons/${Uri.encodeComponent(seasonId)}/legacy-imports/preview',
      data: <String, Object>{
        'mode': mode,
        'rows': rows.map((row) => row.toJson()).toList(growable: false),
      },
    );
    return ClubLegacyImportPreview.fromJson(_data(response.data));
  });
  Future<void> createSeasonLegacyImport(
    String teamId,
    String seasonId, {
    required String mode,
    required List<ClubLegacyImportRow> rows,
    required String importHash,
  }) async => _guard(() async {
    await _dio.post<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/seasons/${Uri.encodeComponent(seasonId)}/legacy-imports',
      data: <String, Object>{
        'mode': mode,
        'rows': rows.map((row) => row.toJson()).toList(growable: false),
        'importHash': importHash,
      },
    );
  });
  Future<List<ClubLegacyImportBatch>> fetchSeasonLegacyImports(
    String teamId,
    String seasonId,
  ) async => _guard(() async {
    final response = await _dio.get<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/seasons/${Uri.encodeComponent(seasonId)}/legacy-imports',
    );
    final batches = _data(response.data)['batches'];
    if (batches is! List) throw const FormatException('Invalid import list.');
    return List<ClubLegacyImportBatch>.unmodifiable(
      batches.map((item) => ClubLegacyImportBatch.fromJson(_map(item))),
    );
  });
  Future<void> reverseSeasonLegacyImport(
    String teamId,
    String seasonId,
    String batchId,
    String reason,
  ) async => _guard(() async {
    await _dio.post<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/seasons/${Uri.encodeComponent(seasonId)}/legacy-imports/${Uri.encodeComponent(batchId)}/reverse',
      data: <String, String>{'reason': reason},
    );
  });
  Future<ClubPostsPage> fetchPosts(String teamId, int page) async =>
      _guard(() async {
        final response = await _dio.get<dynamic>(
          '/teams/${Uri.encodeComponent(teamId)}/posts',
          queryParameters: <String, Object>{'page': page, 'limit': 20},
        );
        return ClubPostsPage.fromJson(_data(response.data));
      });
  Future<ClubPostDetail> fetchPost(
    String teamId,
    String postId,
  ) async => _guard(() async {
    final response = await _dio.get<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/posts/${Uri.encodeComponent(postId)}',
    );
    return ClubPostDetail.fromJson(_map(_data(response.data)['post']));
  });
  Future<String> savePost(
    String teamId, {
    String? postId,
    required String title,
    required String content,
    List<ClubPostImage> existingImages = const <ClubPostImage>[],
    List<CaptureImageData> newImages = const <CaptureImageData>[],
  }) async => _guard(() async {
    final path =
        '/teams/${Uri.encodeComponent(teamId)}/posts${postId == null ? '' : '/${Uri.encodeComponent(postId)}'}';
    final form = FormData.fromMap(<String, dynamic>{
      'title': title,
      'content': content,
      'existingImageIds': jsonEncode(
        existingImages.map((image) => image.id).toList(growable: false),
      ),
      'images': newImages
          .map(
            (image) => MultipartFile.fromBytes(
              image.bytes,
              filename: image.fileName,
              contentType: DioMediaType.parse(image.mimeType),
            ),
          )
          .toList(growable: false),
    });
    final options = Options(sendTimeout: mobileUploadSendTimeout);
    final response = postId == null
        ? await _dio.post<dynamic>(path, data: form, options: options)
        : await _dio.patch<dynamic>(path, data: form, options: options);
    return _data(response.data)['postId'] as String;
  });
  Future<Uint8List> fetchPostImage(
    String teamId,
    String imageId,
  ) async => _guard(() async {
    final response = await _dio.get<List<int>>(
      '/teams/${Uri.encodeComponent(teamId)}/posts/images/${Uri.encodeComponent(imageId)}',
      options: Options(responseType: ResponseType.bytes),
    );
    final bytes = response.data;
    if (bytes == null) throw const FormatException('Invalid image.');
    return Uint8List.fromList(bytes);
  });
  Future<void> deletePost(
    String teamId,
    String postId,
  ) async => _guard(() async {
    await _dio.delete<dynamic>(
      '/teams/${Uri.encodeComponent(teamId)}/posts/${Uri.encodeComponent(postId)}',
    );
  });

  Future<T> _guard<T>(Future<T> Function() operation) async {
    try {
      return await operation();
    } on DioException catch (error) {
      throw ApiException.fromDio(error);
    } on FormatException {
      throw ApiException.malformedResponse();
    } on TypeError {
      throw ApiException.malformedResponse();
    }
  }

  Map<String, dynamic> _data(Object? value) {
    final envelope = _map(value);
    if (envelope['success'] != true) {
      throw const FormatException('Invalid envelope.');
    }
    return _map(envelope['data']);
  }

  Map<String, dynamic> _map(Object? value) {
    if (value is! Map) throw const FormatException('Invalid response.');
    return Map<String, dynamic>.from(value);
  }

  Map<String, Object> _seasonQuery(String? seasonId, String competitionType) {
    final query = <String, Object>{'type': competitionType};
    if (seasonId != null) query['seasonId'] = seasonId;
    return query;
  }
}
