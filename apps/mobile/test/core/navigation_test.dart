import 'package:flutter_test/flutter_test.dart';
import 'package:smart_bakery/core/auth/auth_repository.dart';
import 'package:smart_bakery/core/auth/permissions.g.dart';
import 'package:smart_bakery/core/routing/destinations.dart';
import 'package:smart_bakery/features/approvals/approvals_repository.dart';

void main() {
  final owner = MockAuthRepository.userFor('owner@demo');
  final manager = MockAuthRepository.userFor('manager@demo');
  final cashier = MockAuthRepository.userFor('cashier@demo');
  final baker = MockAuthRepository.userFor('baker@demo');
  final purchase = MockAuthRepository.userFor('purchase@demo');
  final accountant = MockAuthRepository.userFor('accounts@demo');

  test('generated grants: owner holds every permission', () {
    expect(kDefaultRoleGrants['OWNER']!.length, 88);
    for (final grants in kDefaultRoleGrants.values) {
      expect(kDefaultRoleGrants['OWNER'], containsAll(grants));
    }
  });

  test('bottom tabs follow the role presets (WIREFRAMES.md §1.2)', () {
    expect(tabsFor(owner), [Dest.home, Dest.approvals, Dest.stock, Dest.ai, Dest.more]);
    expect(tabsFor(cashier), [Dest.sell, Dest.orders, Dest.customers, Dest.session, Dest.more]);
    expect(tabsFor(baker), [Dest.production, Dest.recipes, Dest.stock, Dest.wastage, Dest.more]);
    expect(tabsFor(accountant), [Dest.home, Dest.expenses, Dest.payables, Dest.reports, Dest.more]);
  });

  test('tabs the role cannot open are dropped', () {
    // Purchase manager holds no approve permission by default.
    expect(tabsFor(purchase), [Dest.purchase, Dest.suppliers, Dest.stock, Dest.more]);
  });

  test('landing screen per role', () {
    expect(landingFor(owner), Dest.home);
    expect(landingFor(cashier), Dest.sell);
    expect(landingFor(baker), Dest.production);
  });

  test('More only lists permitted modules', () {
    final cashierMore = moreSectionsFor(cashier).expand((s) => s.$2).toSet();
    expect(cashierMore, containsAll([Dest.sell, Dest.sales, Dest.orders, Dest.customers, Dest.products]));
    expect(cashierMore, isNot(contains(Dest.finance)));
    expect(cashierMore, isNot(contains(Dest.settings)));
    expect(cashierMore, isNot(contains(Dest.purchase)));

    final ownerMore = moreSectionsFor(owner).expand((s) => s.$2).toSet();
    expect(ownerMore, containsAll([Dest.finance, Dest.settings, Dest.purchase, Dest.production]));
  });

  test('field-level and rule permissions match the matrix', () {
    expect(cashier.can(Perm.salesViewAll), isFalse);
    expect(manager.can(Perm.salesDiscountOverride), isTrue);
    expect(manager.can(Perm.catalogPriceChange), isFalse);
    expect(accountant.can(Perm.dashboardFinancials), isTrue);
    expect(manager.can(Perm.dashboardFinancials), isFalse);
  });

  test('SOD-1: a manager cannot approve their own wastage; owner can', () {
    const item = ApprovalItem(
      kind: ApprovalKind.wastage,
      id: 'w1',
      title: 't',
      subtitle: 's',
      createdBy: 'demo-MANAGER',
    );
    expect(item.canBeApprovedBy(manager), isFalse);
    expect(item.canBeApprovedBy(owner), isTrue);
  });

  test('Dest.fromPath', () {
    expect(Dest.fromPath('/stock'), Dest.stock);
    expect(Dest.fromPath('/approvals/x'), Dest.approvals);
    expect(Dest.fromPath('/unknown'), isNull);
  });
}
