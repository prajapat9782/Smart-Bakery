import 'package:material_ui/material_ui.dart';

import '../auth/models.dart';
import '../auth/permissions.g.dart';

/// Every top-level screen of the app, with the permissions that unlock it.
/// Mirrors docs/wireframes/WIREFRAMES.md §1.2 and §2.
enum Dest {
  home('Home', Icons.dashboard_outlined, [Perm.dashboardView], phase: 4, wireframe: 'M02'),
  approvals('Approvals', Icons.fact_check_outlined, [
    Perm.purchaseApprove,
    Perm.productionApprove,
    Perm.salesRefundApprove,
    Perm.inventoryAdjustApprove,
    Perm.wastageApprove,
    Perm.aiReview,
  ], phase: 2, wireframe: 'M03'),
  stock('Stock', Icons.inventory_2_outlined, [Perm.inventoryView], phase: 2, wireframe: 'M05'),
  ai('AI', Icons.auto_awesome_outlined, [Perm.aiChat, Perm.aiView], phase: 5, wireframe: 'M08'),
  sell('Sell', Icons.point_of_sale_outlined, [Perm.posAccess], phase: 2, wireframe: 'M09'),
  orders('Orders', Icons.cake_outlined, [Perm.customOrdersView], phase: 2),
  customers('Customers', Icons.people_outline, [Perm.customersView], phase: 2),
  session('Session', Icons.account_balance_wallet_outlined, [Perm.posAccess], phase: 2),
  production('Production', Icons.bakery_dining_outlined, [Perm.productionView], phase: 3, wireframe: 'M07'),
  recipes('Recipes', Icons.menu_book_outlined, [Perm.recipesView], phase: 3),
  wastage('Wastage', Icons.delete_sweep_outlined, [Perm.wastageView, Perm.wastageRecord], phase: 2),
  receive('Receive', Icons.qr_code_scanner, [Perm.purchaseReceive], phase: 2, wireframe: 'M06'),
  expiry('Expiry', Icons.event_busy_outlined, [Perm.inventoryView], phase: 2),
  counts('Counts', Icons.checklist_outlined, [Perm.inventoryCount], phase: 2),
  purchase('Purchase', Icons.local_shipping_outlined, [Perm.purchaseView], phase: 2, wireframe: 'M04'),
  suppliers('Suppliers', Icons.store_outlined, [Perm.purchaseView], phase: 2),
  sales('Sales & invoices', Icons.receipt_long_outlined, [Perm.salesView], phase: 2),
  products('Products & prices', Icons.sell_outlined, [Perm.catalogView], phase: 1),
  expenses('Expenses', Icons.payments_outlined, [Perm.financeView], phase: 4),
  payables('Payables', Icons.request_quote_outlined, [Perm.purchasePayablesView], phase: 2),
  finance('Finance', Icons.account_balance_outlined, [Perm.financeReports, Perm.financeView], phase: 4),
  reports('Reports', Icons.bar_chart_outlined, [
    Perm.reportsSales,
    Perm.reportsPurchase,
    Perm.reportsProduction,
    Perm.reportsProfitability,
  ], phase: 4),
  settings('Settings, users & roles', Icons.settings_outlined, [Perm.settingsView, Perm.usersView], phase: 1),
  notifications('Notifications', Icons.notifications_outlined, [], phase: 2, wireframe: 'M12'),
  more('More', Icons.menu, [], phase: 1, wireframe: 'M11');

  const Dest(this.label, this.icon, this.anyOf, {required this.phase, this.wireframe});

  final String label;
  final IconData icon;

  /// Visible when the user holds any of these (empty = every signed-in user).
  final List<String> anyOf;

  /// PRD roadmap phase in which the screen is delivered.
  final int phase;
  final String? wireframe;

  String get path => '/$name';

  bool allowedFor(CurrentUser user) => user.canAny(anyOf);

  static Dest? fromPath(String path) {
    final first = path.split('/').where((s) => s.isNotEmpty).firstOrNull;
    return Dest.values.where((d) => d.name == first).firstOrNull;
  }
}

/// Bottom-bar presets per primary role (WIREFRAMES.md §1.2). "More" is always last.
const Map<String, List<Dest>> kRoleTabs = {
  'OWNER': [Dest.home, Dest.approvals, Dest.stock, Dest.ai],
  'MANAGER': [Dest.home, Dest.approvals, Dest.stock, Dest.ai],
  'ACCOUNTANT': [Dest.home, Dest.expenses, Dest.payables, Dest.reports],
  'CASHIER': [Dest.sell, Dest.orders, Dest.customers, Dest.session],
  'BAKER': [Dest.production, Dest.recipes, Dest.stock, Dest.wastage],
  'INVENTORY': [Dest.stock, Dest.receive, Dest.expiry, Dest.counts],
  'PURCHASE_MANAGER': [Dest.purchase, Dest.suppliers, Dest.stock, Dest.approvals],
};

/// Bottom-bar tabs for [user]: their role preset, minus anything they can't open.
List<Dest> tabsFor(CurrentUser user) => [
      ...(kRoleTabs[user.primaryRole] ?? const [Dest.stock]).where((d) => d.allowedFor(user)),
      Dest.more,
    ];

/// First screen after login.
Dest landingFor(CurrentUser user) => tabsFor(user).first;

/// Sections of the "More" screen (M11). Only entries the user can open are shown.
const kMoreSections = <(String, List<Dest>)>[
  ('Operations', [Dest.sell, Dest.sales, Dest.orders, Dest.purchase, Dest.receive, Dest.production, Dest.stock, Dest.customers]),
  ('Business', [Dest.finance, Dest.expenses, Dest.payables, Dest.reports, Dest.ai]),
  ('Admin', [Dest.products, Dest.settings]),
];

List<(String, List<Dest>)> moreSectionsFor(CurrentUser user) => [
      for (final (title, dests) in kMoreSections)
        if (dests.any((d) => d.allowedFor(user))) (title, dests.where((d) => d.allowedFor(user)).toList()),
    ];
