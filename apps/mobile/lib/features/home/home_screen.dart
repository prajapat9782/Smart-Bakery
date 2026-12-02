import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/permissions.g.dart';
import '../../core/providers.dart';
import '../../core/routing/destinations.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/widgets.dart';
import 'dashboard_repository.dart';

/// M02 · Home (owner / manager / accountant).
class HomeScreen extends ConsumerWidget {
  const HomeScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(currentUserProvider);
    if (user == null) return const SizedBox.shrink(); // signing out; router redirects to /login
    final overview = ref.watch(dashboardOverviewProvider);
    final summary = ref.watch(aiSummaryProvider);

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Hello, ${user.name.split(' ').first}', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
            Text('${user.activeBranchName} · Today', style: const TextStyle(fontSize: 12, color: AppColors.muted)),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'Notifications',
            icon: const Icon(Icons.notifications_outlined),
            onPressed: () => context.push(Dest.notifications.path),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          ref.invalidate(dashboardOverviewProvider);
          ref.invalidate(aiSummaryProvider);
          await ref.read(dashboardOverviewProvider.future);
        },
        child: AsyncBody(
          value: overview,
          onRetry: () => ref.invalidate(dashboardOverviewProvider),
          data: (o) => ListView(
            padding: const EdgeInsets.all(14),
            children: [
              GridView.count(
                crossAxisCount: 2,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                mainAxisSpacing: 10,
                crossAxisSpacing: 10,
                childAspectRatio: 1.6,
                children: [
                  KpiTile(
                    label: 'Net sales',
                    value: o.netSales.format(showPaise: false),
                    caption: o.netSalesChangePercent == null
                        ? null
                        : '${o.netSalesChangePercent! >= 0 ? '▲' : '▼'} ${o.netSalesChangePercent!.abs().toStringAsFixed(1)}% vs prev',
                    captionTone: (o.netSalesChangePercent ?? 0) >= 0 ? Tone.ok : Tone.critical,
                  ),
                  // SCOPE-3: the server returns null without dashboard.financials.
                  if (o.grossProfit != null)
                    KpiTile(label: 'Gross profit', value: o.grossProfit!.format(showPaise: false))
                  else
                    KpiTile(label: 'Avg order value', value: o.averageOrderValue.format(showPaise: false)),
                  KpiTile(label: 'Orders', value: '${o.orders}'),
                  KpiTile(
                    label: 'Wastage',
                    value: o.wastageCost.format(showPaise: false),
                    captionTone: Tone.critical,
                    caption: 'Expiry risk ${o.expiryRiskValue.format(showPaise: false)}',
                  ),
                ],
              ),
              const SizedBox(height: 12),
              if (user.can(Perm.aiView))
                switch (summary) {
                  AsyncData(value: final s?) => Card(
                      child: Container(
                        decoration: const BoxDecoration(border: Border(left: BorderSide(color: AppColors.indigo, width: 3))),
                        padding: const EdgeInsets.all(12),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const Text('✦ AI summary', style: TextStyle(fontWeight: FontWeight.w700)),
                            const SizedBox(height: 6),
                            Text(s.text),
                          ],
                        ),
                      ),
                    ),
                  _ => const SizedBox.shrink(),
                },
              const SectionTitle('Needs you'),
              const SizedBox(height: 6),
              if ((o.alerts['expired'] ?? 0) > 0)
                AccentTile(
                  tone: Tone.critical,
                  title: '${o.alerts['expired']} expired batches blocked',
                  subtitle: 'Dispose or return to supplier',
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => context.go(Dest.stock.path),
                ),
              const SizedBox(height: 8),
              if ((o.alerts['pendingApprovals'] ?? 0) > 0 && Dest.approvals.allowedFor(user))
                AccentTile(
                  tone: Tone.warn,
                  title: '${o.alerts['pendingApprovals']} items waiting for approval',
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => context.go(Dest.approvals.path),
                ),
              const SizedBox(height: 8),
              if ((o.alerts['lowStock'] ?? 0) > 0)
                AccentTile(
                  tone: Tone.warn,
                  title: '${o.alerts['lowStock']} items low on stock',
                  subtitle: '${o.alerts['nearExpiry'] ?? 0} batches near expiry',
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => context.go(Dest.stock.path),
                ),
              if (!o.operatingProfitIsComplete && user.can(Perm.dashboardFinancials))
                const Padding(
                  padding: EdgeInsets.only(top: 12),
                  child: Text(
                    'Operating result is partial: some expenses for this period are not recorded yet.',
                    style: TextStyle(fontSize: 12, color: AppColors.muted),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
