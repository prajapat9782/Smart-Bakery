import 'package:material_ui/material_ui.dart';

import '../../core/routing/destinations.dart';
import '../../core/theme/app_theme.dart';

const _phaseNames = {
  1: 'Foundation',
  2: 'Core operations',
  3: 'Bakery production',
  4: 'Finance & reporting',
  5: 'AI intelligence',
  6: 'Growth intelligence',
  7: 'Expansion',
};

/// Placeholder for modules that are routed and permission-gated but whose
/// screens arrive in a later delivery phase.
class ModuleScreen extends StatelessWidget {
  const ModuleScreen({super.key, required this.dest});

  final Dest dest;

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: Text(dest.label)),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(32),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(dest.icon, size: 48, color: AppColors.indigo),
                const SizedBox(height: 12),
                Text(dest.label, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
                const SizedBox(height: 8),
                Text(
                  'Arrives in phase ${dest.phase}: ${_phaseNames[dest.phase]}.',
                  textAlign: TextAlign.center,
                  style: const TextStyle(color: AppColors.muted),
                ),
                if (dest.wireframe != null) ...[
                  const SizedBox(height: 4),
                  Text('Wireframe ${dest.wireframe} in docs/wireframes/WIREFRAMES.md',
                      style: const TextStyle(fontSize: 12, color: AppColors.muted)),
                ],
              ],
            ),
          ),
        ),
      );
}
