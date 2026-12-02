import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/network/api_exception.dart';
import '../../core/providers.dart';
import '../../core/theme/app_theme.dart';
import '../../shared/widgets.dart';
import 'approvals_repository.dart';

/// M03 · Approvals inbox (+ approve / reject sheet, M04).
class ApprovalsScreen extends ConsumerWidget {
  const ApprovalsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final items = ref.watch(pendingApprovalsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Approvals')),
      body: RefreshIndicator(
        onRefresh: () => ref.refresh(pendingApprovalsProvider.future),
        child: AsyncBody(
          value: items,
          onRetry: () => ref.invalidate(pendingApprovalsProvider),
          data: (list) => list.isEmpty
              ? const EmptyState(icon: Icons.task_alt, message: 'Nothing waiting for you')
              : ListView.separated(
                  padding: const EdgeInsets.all(14),
                  itemCount: list.length,
                  separatorBuilder: (_, _) => const SizedBox(height: 8),
                  itemBuilder: (context, i) {
                    final item = list[i];
                    return AccentTile(
                      key: Key('approval.${item.id}'),
                      tone: item.highPriority ? Tone.warn : Tone.neutral,
                      title: item.title,
                      subtitle: [item.subtitle, if (item.amount != null) item.amount!.format()].join(' · '),
                      trailing: StatusBadge(item.kind.label,
                          tone: item.kind == ApprovalKind.aiRecommendation ? Tone.info : Tone.neutral),
                      onTap: () => _openSheet(context, ref, item),
                    );
                  },
                ),
        ),
      ),
    );
  }

  Future<void> _openSheet(BuildContext context, WidgetRef ref, ApprovalItem item) async {
    final user = ref.read(currentUserProvider)!;
    final canApprove = item.canBeApprovedBy(user);
    final decision = await showModalBottomSheet<bool>(
      context: context,
      showDragHandle: true,
      builder: (context) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(item.title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700)),
              const SizedBox(height: 4),
              Text(item.subtitle, style: const TextStyle(color: AppColors.muted)),
              if (item.amount != null) ...[
                const SizedBox(height: 8),
                Text(item.amount!.format(), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w700)),
              ],
              const SizedBox(height: 16),
              if (!canApprove)
                const Text('You created this item, so someone else must approve it.',
                    style: TextStyle(color: AppColors.muted))
              else
                Row(children: [
                  Expanded(
                    child: OutlinedButton(
                      style: OutlinedButton.styleFrom(foregroundColor: AppColors.critical),
                      onPressed: () => Navigator.pop(context, false),
                      child: const Text('Reject'),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: FilledButton(
                      key: const Key('approval.approve'),
                      onPressed: () => Navigator.pop(context, true),
                      child: Text(item.kind == ApprovalKind.aiRecommendation ? 'Accept' : 'Approve'),
                    ),
                  ),
                ]),
            ],
          ),
        ),
      ),
    );
    if (decision == null || !context.mounted) return;

    final repo = ref.read(approvalsRepositoryProvider);
    try {
      if (decision) {
        await repo.approve(item);
      } else {
        final reason = await _askReason(context);
        if (reason == null) return;
        await repo.reject(item, reason: reason);
      }
      ref.invalidate(pendingApprovalsProvider);
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(decision ? 'Approved' : 'Rejected')));
      }
    } on ApiException catch (e) {
      if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(e.userMessage)));
    }
  }

  Future<String?> _askReason(BuildContext context) {
    final controller = TextEditingController();
    return showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Reason for rejecting'),
        content: TextField(controller: controller, autofocus: true, maxLength: 255, minLines: 2, maxLines: 4),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancel')),
          FilledButton(
            onPressed: () {
              if (controller.text.trim().length >= 3) Navigator.pop(context, controller.text.trim());
            },
            child: const Text('Reject'),
          ),
        ],
      ),
    ).whenComplete(controller.dispose);
  }
}
