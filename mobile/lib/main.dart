import 'package:bowlingmanager_mobile/app/app.dart';
import 'package:bowlingmanager_mobile/core/config/kakao_config.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:kakao_flutter_sdk_share/kakao_flutter_sdk_share.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  if (KakaoConfig.isEnabled) {
    KakaoSdk.init(nativeAppKey: KakaoConfig.nativeAppKey);
  }
  runApp(const ProviderScope(child: BowlingManagerApp()));
}
