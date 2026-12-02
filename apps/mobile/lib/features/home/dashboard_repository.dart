import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/format/money.dart';
import '../../core/network/api_client.dart';
import '../../core/providers.dart';

/// Subset of the API `DashboardOverview` schema used by the Home screen.
final class DashboardOverview {
  const DashboardOverview({
    required this.netSales,
    required this.netSalesChangePercent,
    required this.grossProfit,
    required this.orders,
    required this.averageOrderValue,
    required this.wastageCost,
    required this.expiryRiskValue,
    required this.operatingProfitIsComplete,
    required this.alerts,
  });

  factory DashboardOverview.fromJson(Map<String, dynamic> json) {
    final kpis = json['kpis'] as Map<String, dynamic>;
    Money? kpi(String key) => Money.tryParse((kpis[key] as Map<String, dynamic>?)?['value']);
    final alerts = (json['alerts'] as Map<String, dynamic>? ?? const {}).cast<String, int>();
    return DashboardOverview(
      netSales: kpi('netSales') ?? Money.zero,
      netSalesChangePercent: double.tryParse('${(kpis['netSales'] as Map?)?['changePercent'] ?? ''}'),
      grossProfit: kpi('grossProfit'),
      orders: ((kpis['orders'] as Map?)?['value'] as int?) ?? 0,
      averageOrderValue: kpi('averageOrderValue') ?? Money.zero,
      wastageCost: kpi('wastageCost') ?? Money.zero,
      expiryRiskValue: kpi('expiryRiskValue') ?? Money.zero,
      operatingProfitIsComplete: json['operatingProfitIsComplete'] as bool? ?? false,
      alerts: alerts,
    );
  }

  final Money netSales;
  final double? netSalesChangePercent;

  /// null when the user lacks `dashboard.financials` (field-level, SCOPE-3).
  final Money? grossProfit;
  final int orders;
  final Money averageOrderValue;
  final Money wastageCost;
  final Money expiryRiskValue;
  final bool operatingProfitIsComplete;

  /// lowStock, nearExpiry, expired, pendingApprovals, criticalRecommendations
  final Map<String, int> alerts;
}

final class AiSummary {
  const AiSummary({required this.text, required this.businessDate});

  factory AiSummary.fromJson(Map<String, dynamic> json) =>
      AiSummary(text: json['summaryText'] as String, businessDate: DateTime.parse(json['businessDate'] as String));

  final String text;
  final DateTime businessDate;
}

abstract interface class DashboardRepository {
  Future<DashboardOverview> overview();
  Future<AiSummary?> aiSummary();
}

final class ApiDashboardRepository implements DashboardRepository {
  ApiDashboardRepository(this._api);
  final ApiClient _api;

  @override
  Future<DashboardOverview> overview() {
    final today = DateTime.now().toIso8601String().substring(0, 10);
    return _api.get('/dashboard/overview',
        query: {'from': today, 'to': today, 'compare': 'previous_period'},
        parse: (d) => DashboardOverview.fromJson(d! as Map<String, dynamic>));
  }

  @override
  Future<AiSummary?> aiSummary() async {
    try {
      return await _api.get('/dashboard/ai-summary', parse: (d) => AiSummary.fromJson(d! as Map<String, dynamic>));
    } on Object {
      return null; // 404 until the first day close; the card simply hides
    }
  }
}

final class MockDashboardRepository implements DashboardRepository {
  MockDashboardRepository({required this.showFinancials});
  final bool showFinancials;

  @override
  Future<DashboardOverview> overview() async {
    await Future<void>.delayed(const Duration(milliseconds: 250));
    return DashboardOverview.fromJson({
      'kpis': {
        'netSales': {'value': '48250.00', 'changePercent': '12.40'},
        'grossProfit': {'value': showFinancials ? '21930.00' : null},
        'orders': {'value': 212},
        'averageOrderValue': {'value': '227.59'},
        'wastageCost': {'value': '1840.00'},
        'expiryRiskValue': {'value': '3410.00'},
      },
      'operatingProfitIsComplete': false,
      'alerts': {'lowStock': 4, 'nearExpiry': 11, 'expired': 2, 'pendingApprovals': 6, 'criticalRecommendations': 1},
    });
  }

  @override
  Future<AiSummary?> aiSummary() async => AiSummary(
        businessDate: DateTime.now().subtract(const Duration(days: 1)),
        text: 'Sales were ₹46,900 (+9%), led by Black Forest 1 kg. Chocolate pastry wastage doubled: '
            'production exceeded demand on 3 of the last 4 days. Butter will run out in about 4 days.',
      );
}

final dashboardRepositoryProvider = Provider<DashboardRepository>((ref) {
  if (ref.watch(useMockProvider)) {
    final user = ref.watch(currentUserProvider);
    return MockDashboardRepository(showFinancials: user?.can('dashboard.financials') ?? false);
  }
  return ApiDashboardRepository(ref.watch(apiClientProvider));
});

final dashboardOverviewProvider =
    FutureProvider<DashboardOverview>((ref) => ref.watch(dashboardRepositoryProvider).overview());

final aiSummaryProvider = FutureProvider<AiSummary?>((ref) => ref.watch(dashboardRepositoryProvider).aiSummary());
