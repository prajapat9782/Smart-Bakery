import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../providers.dart';
import 'destinations.dart';

/// Scaffold with the role-specific bottom navigation (WIREFRAMES.md §1.2).
/// Screens that are not tabs (opened from More) highlight the More tab.
class AppShell extends ConsumerWidget {
  const AppShell({super.key, required this.location, required this.child});

  final String location;
  final Widget child;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(currentUserProvider);
    if (user == null) return child; // redirecting to /login
    final tabs = tabsFor(user);
    final current = Dest.fromPath(location);
    final index = current != null && tabs.contains(current) ? tabs.indexOf(current) : tabs.length - 1;

    return Scaffold(
      body: child,
      bottomNavigationBar: NavigationBar(
        selectedIndex: index,
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        onDestinationSelected: (i) => context.go(tabs[i].path),
        destinations: [
          for (final t in tabs)
            NavigationDestination(key: Key('tab.${t.name}'), icon: Icon(t.icon), label: t.label),
        ],
      ),
    );
  }
}
