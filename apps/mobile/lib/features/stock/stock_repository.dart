import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/network/api_client.dart';
import '../../core/providers.dart';

enum StockStatus { ok, low, outOfStock, overstock }

/// Row of `GET /inventory/items` (API schema `InventoryItemRow`).
final class StockRow {
  const StockRow({
    required this.itemId,
    required this.name,
    required this.itemType,
    required this.available,
    required this.reserved,
    required this.unit,
    required this.status,
    this.daysOfCover,
  });

  factory StockRow.fromJson(Map<String, dynamic> j) {
    final balance = j['balance'] as Map<String, dynamic>;
    return StockRow(
      itemId: (j['item'] as Map)['id'] as String,
      name: (j['item'] as Map)['name'] as String,
      itemType: j['itemType'] as String,
      available: balance['availableQty'] as String,
      reserved: balance['reservedQty'] as String,
      unit: balance['unitSymbol'] as String? ?? '',
      status: switch (balance['stockStatus']) {
        'LOW' => StockStatus.low,
        'OUT_OF_STOCK' => StockStatus.outOfStock,
        'OVERSTOCK' => StockStatus.overstock,
        _ => StockStatus.ok,
      },
      daysOfCover: (j['daysOfCover'] as num?)?.toDouble(),
    );
  }

  final String itemId;
  final String name;
  final String itemType;

  /// Decimal strings, displayed as-is (quantities are never recomputed client-side).
  final String available;
  final String reserved;
  final String unit;
  final StockStatus status;
  final double? daysOfCover;
}

abstract interface class StockRepository {
  Future<List<StockRow>> items({String? itemType, String? stockStatus, String? search});
}

final class ApiStockRepository implements StockRepository {
  ApiStockRepository(this._api);
  final ApiClient _api;

  @override
  Future<List<StockRow>> items({String? itemType, String? stockStatus, String? search}) async {
    final page = await _api.getPage('/inventory/items',
        query: {'itemType': ?itemType, 'stockStatus': ?stockStatus, 'q': ?search},
        pageSize: 100,
        item: StockRow.fromJson);
    return page.items;
  }
}

final class MockStockRepository implements StockRepository {
  static final _rows = [
    _row('Fresh cream', 'RAW_MATERIAL', '3.0000', '0.5000', 'L', 'LOW', 1),
    _row('Butter (Amul)', 'RAW_MATERIAL', '8.0000', '0.0000', 'kg', 'LOW', 4),
    _row('Cake boxes 1 kg', 'PACKAGING', '40.0000', '0.0000', 'pcs', 'LOW', 5),
    _row('Paneer', 'RAW_MATERIAL', '1.5000', '1.0000', 'kg', 'LOW', 2),
    _row('Maida', 'RAW_MATERIAL', '48.0000', '10.0000', 'kg', 'OK', 18),
    _row('Chocolate sponge', 'SEMI_FINISHED', '2.4000', '1.8000', 'kg', 'OK', 3),
    _row('Chocolate pastry', 'FINISHED_GOOD', '9.0000', '0.0000', 'pcs', 'OK', 1),
    _row('Coke 500 ml', 'FINISHED_GOOD', '0.0000', '0.0000', 'pcs', 'OUT_OF_STOCK', 0),
  ];

  static StockRow _row(String name, String type, String qty, String res, String unit, String status, double cover) =>
      StockRow.fromJson({
        'item': {'id': name.toLowerCase().replaceAll(' ', '-'), 'name': name},
        'itemType': type,
        'balance': {'availableQty': qty, 'reservedQty': res, 'unitSymbol': unit, 'stockStatus': status},
        'daysOfCover': cover,
      });

  @override
  Future<List<StockRow>> items({String? itemType, String? stockStatus, String? search}) async {
    await Future<void>.delayed(const Duration(milliseconds: 200));
    return _rows
        .where((r) => itemType == null || r.itemType == itemType)
        .where((r) => stockStatus != 'LOW' || r.status == StockStatus.low || r.status == StockStatus.outOfStock)
        .where((r) => search == null || r.name.toLowerCase().contains(search.toLowerCase()))
        .toList();
  }
}

final stockRepositoryProvider = Provider<StockRepository>((ref) =>
    ref.watch(useMockProvider) ? MockStockRepository() : ApiStockRepository(ref.watch(apiClientProvider)));

/// Filter chosen on the Stock screen: null = all, 'LOW', or an item type.
final stockFilterProvider = NotifierProvider<StockFilter, String?>(StockFilter.new);

class StockFilter extends Notifier<String?> {
  @override
  String? build() => 'LOW';

  void select(String? value) => state = value;
}

final stockItemsProvider = FutureProvider<List<StockRow>>((ref) {
  final filter = ref.watch(stockFilterProvider);
  final repo = ref.watch(stockRepositoryProvider);
  return filter == 'LOW' ? repo.items(stockStatus: 'LOW') : repo.items(itemType: filter);
});
