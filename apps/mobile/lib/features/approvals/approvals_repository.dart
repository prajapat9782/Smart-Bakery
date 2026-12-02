import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/models.dart';
import '../../core/auth/permissions.g.dart';
import '../../core/format/money.dart';
import '../../core/network/api_client.dart';
import '../../core/providers.dart';

enum ApprovalKind {
  purchaseOrder('PO', Perm.purchaseApprove),
  production('Production', Perm.productionApprove),
  refund('Refund', Perm.salesRefundApprove),
  adjustment('Stock', Perm.inventoryAdjustApprove),
  wastage('Wastage', Perm.wastageApprove),
  aiRecommendation('AI', Perm.aiReview);

  const ApprovalKind(this.label, this.permission);
  final String label;
  final String permission;
}

/// One pending item in the mobile approvals inbox (M03).
final class ApprovalItem {
  const ApprovalItem({
    required this.kind,
    required this.id,
    required this.title,
    required this.subtitle,
    required this.createdBy,
    this.amount,
    this.highPriority = false,
  });

  final ApprovalKind kind;
  final String id;
  final String title;
  final String subtitle;
  final String createdBy;
  final Money? amount;
  final bool highPriority;

  /// SOD-1: creators can see but not approve their own items (owner exempt).
  bool canBeApprovedBy(CurrentUser user) =>
      user.can(kind.permission) && (createdBy != user.id || user.primaryRole == 'OWNER');
}

abstract interface class ApprovalsRepository {
  Future<List<ApprovalItem>> pending(CurrentUser user);
  Future<void> approve(ApprovalItem item, {String? note});
  Future<void> reject(ApprovalItem item, {required String reason});
}

/// Aggregates the pending lists of each module. The API has no single inbox
/// endpoint by design: each source keeps its own permission and state machine.
final class ApiApprovalsRepository implements ApprovalsRepository {
  ApiApprovalsRepository(this._api);
  final ApiClient _api;

  static String _approvePath(ApprovalItem i) => switch (i.kind) {
        ApprovalKind.purchaseOrder => '/purchase/orders/${i.id}/approve',
        ApprovalKind.production => '/production/orders/${i.id}/approve',
        ApprovalKind.refund => '/refunds/${i.id}/approve',
        ApprovalKind.adjustment => '/inventory/adjustments/${i.id}/approve',
        ApprovalKind.wastage => '/wastage/${i.id}/approve',
        ApprovalKind.aiRecommendation => '/ai/recommendations/${i.id}/accept',
      };

  static String _rejectPath(ApprovalItem i) => switch (i.kind) {
        // production orders have no reject transition; cancelling with a reason is the rejection
        ApprovalKind.production => '/production/orders/${i.id}/cancel',
        _ => _approvePath(i).replaceFirst(RegExp(r'/(approve|accept)$'), '/reject'),
      };

  @override
  Future<List<ApprovalItem>> pending(CurrentUser user) async {
    final results = <ApprovalItem>[];
    if (user.can(Perm.purchaseApprove)) {
      final page = await _api.getPage('/purchase/orders',
          query: {'status': 'PENDING_APPROVAL'},
          item: (j) => ApprovalItem(
                kind: ApprovalKind.purchaseOrder,
                id: j['id'] as String,
                title: '${j['poNumber']} · ${(j['supplier'] as Map)['name']}',
                subtitle: 'by ${(j['createdBy'] as Map)['name']}',
                createdBy: (j['createdBy'] as Map)['id'] as String,
                amount: Money.tryParse(j['grandTotal']),
              ));
      results.addAll(page.items);
    }
    // Production orders, refunds, adjustments and AI recommendations follow the
    // same pattern; wired up in their delivery phases (see x-phase in the API spec).
    return results;
  }

  @override
  Future<void> approve(ApprovalItem item, {String? note}) => _api.post(_approvePath(item),
      body: {'note': ?note}, idempotencyKey: ApiClient.newIdempotencyKey(), parse: (_) {});

  @override
  Future<void> reject(ApprovalItem item, {required String reason}) =>
      _api.post(_rejectPath(item), body: {'reason': reason}, parse: (_) {});
}

final class MockApprovalsRepository implements ApprovalsRepository {
  final _items = <ApprovalItem>[
    ApprovalItem(kind: ApprovalKind.purchaseOrder, id: 'po-43', title: 'PO-0043 · Shree Dairy', subtitle: 'by Imran (Purchase) · 25 min ago', createdBy: 'demo-PURCHASE_MANAGER', amount: Money.parse('8316.00')),
    const ApprovalItem(kind: ApprovalKind.production, id: 'prd-121', title: 'PRD-0121 · Black Forest × 4', subtitle: 'Cream short 1.4 L · by Ravi', createdBy: 'demo-BAKER'),
    ApprovalItem(kind: ApprovalKind.refund, id: 'rf-198', title: 'Refund INV-00198', subtitle: 'Stale pastry · by Asha', createdBy: 'demo-CASHIER', amount: Money.parse('240.00')),
    ApprovalItem(kind: ApprovalKind.adjustment, id: 'adj-31', title: 'Adjustment ADJ-0031', subtitle: 'Eggs −12 pcs · damage', createdBy: 'demo-INVENTORY', amount: Money.parse('74.40')),
    ApprovalItem(kind: ApprovalKind.wastage, id: 'w-88', title: 'Wastage above threshold', subtitle: 'Unsold cakes · by Meena', createdBy: 'demo-MANAGER', amount: Money.parse('1150.00')),
    const ApprovalItem(kind: ApprovalKind.aiRecommendation, id: 'ai-7', title: '✦ Butter purchase 6 kg', subtitle: 'AI recommendation · stock-out 06-Dec', createdBy: 'system', highPriority: true),
  ];

  @override
  Future<List<ApprovalItem>> pending(CurrentUser user) async {
    await Future<void>.delayed(const Duration(milliseconds: 200));
    return _items.where((i) => user.can(i.kind.permission)).toList();
  }

  @override
  Future<void> approve(ApprovalItem item, {String? note}) async => _items.remove(item);

  @override
  Future<void> reject(ApprovalItem item, {required String reason}) async => _items.remove(item);
}

final approvalsRepositoryProvider = Provider<ApprovalsRepository>((ref) =>
    ref.watch(useMockProvider) ? MockApprovalsRepository() : ApiApprovalsRepository(ref.watch(apiClientProvider)));

final pendingApprovalsProvider = FutureProvider<List<ApprovalItem>>((ref) {
  final user = ref.watch(currentUserProvider);
  if (user == null) return const [];
  return ref.watch(approvalsRepositoryProvider).pending(user);
});
