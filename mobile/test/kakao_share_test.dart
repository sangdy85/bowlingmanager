import 'package:bowlingmanager_mobile/core/theme/app_theme.dart';
import 'package:bowlingmanager_mobile/features/club/share/club_invite_share_data.dart';
import 'package:bowlingmanager_mobile/features/club/share/club_invite_share_preview_sheet.dart';
import 'package:bowlingmanager_mobile/shared/share/kakao_talk_share_service.dart';
import 'package:bowlingmanager_mobile/shared/share/share_image_service.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const String _validUrl = 'https://www.bowlingmanager.co.kr/invite/team/A1B2C3';

void main() {
  testWidgets('invite preview hides KakaoTalk sharing without a Kakao key', (
    WidgetTester tester,
  ) async {
    await _pumpInvite(tester, const SdkKakaoTalkShareService());

    expect(find.byKey(const Key('kakao-talk-share')), findsNothing);
    expect(find.byKey(const Key('club-invite-copy')), findsOneWidget);
  });

  testWidgets('invite preview sends a KakaoTalk invite with the card image', (
    WidgetTester tester,
  ) async {
    final _FakeKakaoTalkShareService kakao = _FakeKakaoTalkShareService();
    await _pumpInvite(tester, kakao);

    final Finder button = find.byKey(const Key('kakao-talk-share'));
    expect(button, findsOneWidget);
    final double kakaoTop = tester.getTopLeft(button).dy;
    expect(
      kakaoTop,
      greaterThan(
        tester.getTopLeft(find.byKey(const Key('club-invite-share-submit'))).dy,
      ),
    );
    expect(
      kakaoTop,
      lessThan(tester.getTopLeft(find.byKey(const Key('club-invite-copy'))).dy),
    );

    await tester.runAsync(() async {
      await tester.tap(button);
      for (int i = 0; i < 50 && kakao.shared.isEmpty; i++) {
        await tester.pump();
        await Future<void>.delayed(const Duration(milliseconds: 20));
      }
    });
    await tester.pumpAndSettle();

    expect(kakao.shared, hasLength(1));
    final KakaoTalkShareContent content = kakao.shared.single;
    expect(content.title, '테스트 동호회 동호회에 초대합니다');
    expect(content.description, contains('회원 24명'));
    expect(content.link.toString(), _validUrl);
    expect(content.buttonTitle, '동호회 가입하기');
    expect(content.imagePng, isNotNull);
    expect(content.imagePng, isNotEmpty);
  });

  testWidgets('a KakaoTalk failure shows a message instead of crashing', (
    WidgetTester tester,
  ) async {
    final _FakeKakaoTalkShareService kakao = _FakeKakaoTalkShareService()
      ..error = StateError('KakaoTalk unavailable');
    await _pumpInvite(tester, kakao);

    await tester.runAsync(() async {
      await tester.tap(find.byKey(const Key('kakao-talk-share')));
      for (int i = 0; i < 50 && kakao.callCount == 0; i++) {
        await tester.pump();
        await Future<void>.delayed(const Duration(milliseconds: 20));
      }
    });
    await tester.pumpAndSettle();

    expect(find.textContaining('카카오톡으로 공유하지 못했습니다'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}

Future<void> _pumpInvite(
  WidgetTester tester,
  KakaoTalkShareService kakaoService,
) async {
  await tester.binding.setSurfaceSize(const Size(430, 900));
  addTearDown(() => tester.binding.setSurfaceSize(null));
  await tester.pumpWidget(
    MaterialApp(
      theme: AppTheme.dark,
      home: Scaffold(
        body: ClubInviteSharePreviewSheet(
          data: const ClubInviteShareData(
            clubName: '테스트 동호회',
            memberCount: 24,
            inviteUrl: _validUrl,
          ),
          service: const FlutterShareImageService(),
          clipboardWriter: (String value) async {},
          kakaoService: kakaoService,
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

class _FakeKakaoTalkShareService implements KakaoTalkShareService {
  final List<KakaoTalkShareContent> shared = <KakaoTalkShareContent>[];
  Object? error;
  int callCount = 0;

  @override
  bool get isEnabled => true;

  @override
  Future<void> share(KakaoTalkShareContent content) async {
    callCount += 1;
    if (error case final Object currentError) throw currentError;
    shared.add(content);
  }
}
