import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/theme/app_theme.dart';
import '../../shared/widgets.dart';
import 'stock_repository.dart';

/// M05 · Stock (items tab). Batches/expiry tabs follow in phase 2.
class StockScreen extends ConsumerWidget {
  const StockScreen({super.key});

  static const _filters = <(String?, String)>[
    ('LOW', 'Low'),
    (null, 'All'),
    ('RAW_MATERIAL', 'Raw'),
    ('SEMI_FINISHED', 'Semi-finished'),
    ('FINISHED_GOOD', 'Finished'),
    ('PACKAGING', 'Packaging'),
  ];

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final filter = ref.watch(stockFilterProvider);
    final rows = ref.watch(stockItemsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Stock')),
      body: Column(
        children: [
          SizedBox(
            height: 52,
            child: ListView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
              children: [
                for (final (value, label) in _filters)
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      label: Text(label),
                      selected: filter == value,
                      onSelected: (_) => ref.read(stockFilterProvider.notifier).select(value),
                    ),
                  ),
              ],
            ),
          ),
          Expanded(
            child: AsyncBody(
              value: rows,
              onRetry: () => ref.invalidate(stockItemsProvider),
              data: (list) => list.isEmpty
                  ? const EmptyState(icon: Icons.inventory_2_outlined, message: 'No items')
                  : ListView.separated(
                      padding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
                      itemCount: list.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 8),
                      itemBuilder: (_, i) {
                        final r = list[i];
                        final (tone, badge) = _cover(r);
                        return AccentTile(
                          title: r.name,
                          subtitle: '${_qty(r.available)} ${r.unit} available'
                              '${_isZero(r.reserved) ? '' : ' · ${_qty(r.reserved)} reserved'}',
                          trailing: StatusBadge(badge, tone: tone),
                        );
                      },
                    ),
            ),
          ),
        ],
      ),
    );
  }

  static (Tone, String) _cover(StockRow r) => switch (r.status) {
        StockStatus.outOfStock => (Tone.critical, 'Out'),
        _ when r.daysOfCover == null => (Tone.neutral, '—'),
        _ when r.daysOfCover! <= 1 => (Tone.critical, '${r.daysOfCover!.round()} day'),
        StockStatus.low => (Tone.warn, '${r.daysOfCover!.round()} days'),
        _ => (Tone.ok, '${r.daysOfCover!.round()} days'),
      };

  /// "8.0000" → "8", "1.5000" → "1.5" (display only; no arithmetic).
  static String _qty(String v) => v.contains('.') ? v.replaceFirst(RegExp(r'\.?0+$'), '') : v;
  static bool _isZero(String v) => RegExp(r'^0+(\.0+)?$').hasMatch(v);
}
