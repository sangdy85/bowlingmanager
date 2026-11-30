import 'package:bowlingmanager_mobile/shared/share/kakao_talk_share_service.dart';
import 'package:flutter/material.dart';

/// Yellow "카카오톡으로 보내기" button. Builds nothing when Kakao is not configured.
class KakaoTalkShareButton extends StatefulWidget {
  const KakaoTalkShareButton({
    required this.service,
    required this.buildContent,
    this.label = '카카오톡으로 보내기',
    this.enabled = true,
    super.key,
  });

  final KakaoTalkShareService service;

  /// Builds the message at tap time, so it can capture the current card image.
  final Future<KakaoTalkShareContent> Function() buildContent;
  final String label;
  final bool enabled;

  @override
  State<KakaoTalkShareButton> createState() => _KakaoTalkShareButtonState();
}

class _KakaoTalkShareButtonState extends State<KakaoTalkShareButton> {
  static const Color _containerColor = Color(0xFFFEE500);
  static const Color _labelColor = Color(0xD9000000);

  bool _isSharing = false;

  Future<void> _share() async {
    if (_isSharing) return;
    setState(() => _isSharing = true);
    try {
      await widget.service.share(await widget.buildContent());
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('카카오톡으로 공유하지 못했습니다. 잠시 후 다시 시도해주세요.')),
        );
      }
    } finally {
      if (mounted) setState(() => _isSharing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!widget.service.isEnabled) return const SizedBox.shrink();
    return SizedBox(
      width: double.infinity,
      child: FilledButton.icon(
        key: const Key('kakao-talk-share'),
        onPressed: widget.enabled && !_isSharing ? _share : null,
        style: FilledButton.styleFrom(
          backgroundColor: _containerColor,
          foregroundColor: _labelColor,
          disabledBackgroundColor: _containerColor.withValues(alpha: 0.6),
          disabledForegroundColor: _labelColor,
        ),
        icon: _isSharing
            ? const SizedBox.square(
                dimension: 18,
                child: CircularProgressIndicator(
                  strokeWidth: 2,
                  color: _labelColor,
                ),
              )
            : const Icon(Icons.chat_bubble_rounded, color: Colors.black),
        label: Text(_isSharing ? '카카오톡 여는 중' : widget.label),
      ),
    );
  }
}
