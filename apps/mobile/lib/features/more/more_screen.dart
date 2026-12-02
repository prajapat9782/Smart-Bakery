import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/providers.dart';
import '../../core/routing/destinations.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/widgets.dart';

/// M11 · More: every module the user can open, grouped (permission-gated).
class MoreScreen extends ConsumerWidget {
  const MoreScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(currentUserProvider);
    if (user == null) return const SizedBox.shrink(); // signing out; router redirects to /login
    return Scaffold(
      appBar: AppBar(title: const Text('More')),
      body: ListView(
        padding: const EdgeInsets.all(14),
        children: [
          Card(
            child: ListTile(
              leading: CircleAvatar(child: Text(user.name.characters.first)),
              title: Text(user.name, style: const TextStyle(fontWeight: FontWeight.w600)),
              subtitle: Text('${user.primaryRole.replaceAll('_', ' ').toLowerCase()} · ${user.activeBranchName}'),
            ),
          ),
          for (final (title, dests) in moreSectionsFor(user)) ...[
            const SizedBox(height: 8),
            SectionTitle(title),
            const SizedBox(height: 6),
            Card(
              child: Column(
                children: [
                  for (final (i, d) in dests.indexed) ...[
                    if (i > 0) const Divider(),
                    ListTile(
                      key: Key('more.${d.name}'),
                      leading: Icon(d.icon, color: AppColors.ink),
                      title: Text(d.label),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => context.push(d.path),
                    ),
                  ],
                ],
              ),
            ),
          ],
          const SizedBox(height: 16),
          OutlinedButton.icon(
            key: const Key('more.signOut'),
            style: OutlinedButton.styleFrom(foregroundColor: AppColors.critical),
            icon: const Icon(Icons.logout),
            label: const Text('Sign out'),
            onPressed: () => ref.read(authControllerProvider.notifier).logout(),
          ),
        ],
      ),
    );
  }
}
