import 'dart:typed_data';

import 'package:bowlingmanager_mobile/core/config/app_web_urls.dart';
import 'package:bowlingmanager_mobile/core/config/kakao_config.dart';
import 'package:kakao_flutter_sdk_share/kakao_flutter_sdk_share.dart';

/// What a KakaoTalk feed message shows: a title, a short description,
/// an image, and one button that opens [link].
class KakaoTalkShareContent {
  const KakaoTalkShareContent({
    required this.title,
    required this.description,
    required this.link,
    this.buttonTitle = '자세히 보기',
    this.imagePng,
  });

  final String title;
  final String description;

  /// An https link on www.bowlingmanager.co.kr (the site domain registered in Kakao).
  final Uri link;
  final String buttonTitle;

  /// Optional card image. When null the default BowlingManager image is used.
  final Uint8List? imagePng;
}

abstract interface class KakaoTalkShareService {
  bool get isEnabled;

  Future<void> share(KakaoTalkShareContent content);
}

class SdkKakaoTalkShareService implements KakaoTalkShareService {
  const SdkKakaoTalkShareService();

  static final Uri defaultImageUrl = Uri.parse(
    '${AppWebUrls.baseUrl}/images/kakao-share.png',
  );

  @override
  bool get isEnabled => KakaoConfig.isEnabled;

  @override
  Future<void> share(KakaoTalkShareContent content) async {
    final Uri imageUrl = await _imageUrl(content.imagePng);
    final Link link = Link(
      webUrl: content.link,
      mobileWebUrl: content.link,
    );
    final FeedTemplate template = FeedTemplate(
      content: Content(
        title: _clip(content.title, 200),
        description: _clip(content.description, 200),
        imageUrl: imageUrl,
        link: link,
      ),
      buttons: <Button>[Button(title: content.buttonTitle, link: link)],
    );

    if (await ShareClient.instance.isKakaoTalkSharingAvailable()) {
      final Uri uri = await ShareClient.instance.shareDefault(
        template: template,
      );
      await ShareClient.instance.launchKakaoTalk(uri);
    } else {
      final Uri shareUrl = await WebSharerClient.instance.makeDefaultUrl(
        template: template,
      );
      await launchBrowserTab(shareUrl, popupOpen: true);
    }
  }

  Future<Uri> _imageUrl(Uint8List? png) async {
    if (png == null) return defaultImageUrl;
    try {
      final ImageUploadResult result = await ShareClient.instance.uploadImage(
        byteData: png,
      );
      return Uri.parse(result.infos.original.url);
    } on Object {
      // The card image is a nicety; fall back to the default image.
      return defaultImageUrl;
    }
  }
}

String _clip(String value, int max) {
  final String collapsed = value.replaceAll(RegExp(r'\s+'), ' ').trim();
  return collapsed.length <= max ? collapsed : collapsed.substring(0, max);
}
