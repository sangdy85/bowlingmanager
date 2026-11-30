import 'package:bowlingmanager_mobile/core/network/api_exception.dart';
import 'package:bowlingmanager_mobile/core/theme/app_colors.dart';
import 'package:bowlingmanager_mobile/features/centers/domain/center_models.dart';
import 'package:flutter/material.dart';
import 'package:url_launcher/url_launcher.dart';

String centerErrorMessage(Object error, String fallback) =>
    error is ApiException ? error.userMessage : fallback;

String _two(int value) => value.toString().padLeft(2, '0');

const List<String> _weekdays = <String>['월', '화', '수', '목', '금', '토', '일'];

String formatCenterDate(DateTime? value, {bool withTime = false}) {
  if (value == null) return '일정 미정';
  final String date =
      '${value.year}.${_two(value.month)}.${_two(value.day)} (${_weekdays[value.weekday - 1]})';
  if (!withTime || (value.hour == 0 && value.minute == 0)) return date;
  return '$date ${_two(value.hour)}:${_two(value.minute)}';
}

String formatCenterPeriod(DateTime? start, DateTime? end) {
  if (start == null) return '일정 미정';
  if (end == null ||
      (start.year == end.year &&
          start.month == end.month &&
          start.day == end.day)) {
    return formatCenterDate(start);
  }
  return '${formatCenterDate(start)} ~ ${formatCenterDate(end)}';
}

String formatAverage(double value) => value == value.roundToDouble()
    ? value.toStringAsFixed(0)
    : value.toStringAsFixed(1);

Color tournamentStatusColor(CenterTournamentStatus status) => switch (status) {
  CenterTournamentStatus.open => AppColors.success,
  CenterTournamentStatus.closed => AppColors.warning,
  CenterTournamentStatus.ongoing => AppColors.primaryBright,
  CenterTournamentStatus.upcoming => AppColors.textSecondary,
  CenterTournamentStatus.finished => AppColors.error,
};

Future<void> openCenterWebUrl(BuildContext context, String? url) async {
  final Uri? uri = url == null ? null : Uri.tryParse(url);
  if (uri == null || uri.scheme != 'https') return;
  final bool opened = await launchUrl(
    uri,
    mode: LaunchMode.externalApplication,
  );
  if (!opened && context.mounted) {
    ScaffoldMessenger.of(context)
        .showSnackBar(const SnackBar(content: Text('브라우저를 열지 못했습니다.')));
  }
}

class CenterChip extends StatelessWidget {
  const CenterChip({required this.label, required this.color, super.key});

  final String label;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
    decoration: BoxDecoration(
      color: color.withValues(alpha: 0.16),
      borderRadius: BorderRadius.circular(999),
      border: Border.all(color: color.withValues(alpha: 0.5)),
    ),
    child: Text(
      label,
      style: TextStyle(color: color, fontSize: 12, fontWeight: FontWeight.w700),
    ),
  );
}

class StatusChip extends StatelessWidget {
  const StatusChip({required this.status, required this.label, super.key});

  final CenterTournamentStatus status;
  final String label;

  @override
  Widget build(BuildContext context) =>
      CenterChip(label: label, color: tournamentStatusColor(status));
}

class CenterAsyncError extends StatelessWidget {
  const CenterAsyncError({
    required this.message,
    required this.onRetry,
    super.key,
  });

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          Text(message, textAlign: TextAlign.center),
          const SizedBox(height: 12),
          FilledButton(onPressed: onRetry, child: const Text('다시 시도')),
        ],
      ),
    ),
  );
}

class CenterEmpty extends StatelessWidget {
  const CenterEmpty({required this.message, super.key});

  final String message;

  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(20),
      child: Text(
        message,
        textAlign: TextAlign.center,
        style: const TextStyle(color: AppColors.textSecondary),
      ),
    ),
  );
}

class CenterSectionTitle extends StatelessWidget {
  const CenterSectionTitle(this.title, {this.trailing, super.key});

  final String title;
  final Widget? trailing;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 20, bottom: 8),
    child: Row(
      children: <Widget>[
        Expanded(
          child: Text(title, style: Theme.of(context).textTheme.titleMedium),
        ),
        ?trailing,
      ],
    ),
  );
}

/// Horizontally scrollable table that keeps the first column readable.
class CenterTable extends StatelessWidget {
  const CenterTable({
    required this.columns,
    required this.rows,
    this.highlighted = const <int>{},
    this.numericFrom = 1,
    super.key,
  });

  final List<String> columns;
  final List<List<String>> rows;
  final Set<int> highlighted;
  final int numericFrom;

  @override
  Widget build(BuildContext context) {
    return Card(
      clipBehavior: Clip.antiAlias,
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        child: DataTable(
          headingRowHeight: 38,
          dataRowMinHeight: 38,
          dataRowMaxHeight: 52,
          horizontalMargin: 12,
          columnSpacing: 16,
          headingTextStyle: const TextStyle(
            color: AppColors.textSecondary,
            fontSize: 12,
            fontWeight: FontWeight.w700,
          ),
          columns: <DataColumn>[
            for (int index = 0; index < columns.length; index++)
              DataColumn(
                label: Text(columns[index]),
                numeric: index >= numericFrom,
              ),
          ],
          rows: <DataRow>[
            for (int index = 0; index < rows.length; index++)
              DataRow(
                color: highlighted.contains(index)
                    ? WidgetStatePropertyAll<Color>(
                        AppColors.primary.withValues(alpha: 0.18),
                      )
                    : null,
                cells: rows[index]
                    .map(
                      (String value) => DataCell(
                        Text(
                          value,
                          style: TextStyle(
                            fontWeight: highlighted.contains(index)
                                ? FontWeight.w800
                                : FontWeight.w500,
                          ),
                        ),
                      ),
                    )
                    .toList(growable: false),
              ),
          ],
        ),
      ),
    );
  }
}

class WebLinkButton extends StatelessWidget {
  const WebLinkButton({required this.url, this.label = '웹에서 보기', super.key});

  final String? url;
  final String label;

  @override
  Widget build(BuildContext context) {
    if (url == null) return const SizedBox.shrink();
    return IconButton(
      tooltip: label,
      onPressed: () => openCenterWebUrl(context, url),
      icon: const Icon(Icons.open_in_new_rounded),
    );
  }
}
