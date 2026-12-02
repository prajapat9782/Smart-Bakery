import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import '../../features/approvals/approvals_screen.dart';
import '../../features/auth/login_screen.dart';
import '../../features/common/module_screen.dart';
import '../../features/home/home_screen.dart';
import '../../features/more/more_screen.dart';
import '../../features/stock/stock_screen.dart';
import '../providers.dart';
import 'app_shell.dart';
import 'destinations.dart';

Widget screenFor(Dest dest) => switch (dest) {
      Dest.home => const HomeScreen(),
      Dest.approvals => const ApprovalsScreen(),
      Dest.stock => const StockScreen(),
      Dest.more => const MoreScreen(),
      _ => ModuleScreen(dest: dest),
    };

/// Pure redirect rule, unit-tested separately:
///  * session still restoring → /splash
///  * signed out → /login
///  * signed in on /login, /splash or / → the role's landing tab
///  * route the user has no permission for → landing tab (the API would 403 anyway)
String? authRedirect(AsyncValue<Object?> auth, String location, {required String? Function() landingIfAllowed}) {
  if (auth.isLoading && !auth.hasValue) return location == '/splash' ? null : '/splash';
  if (auth.value == null) return location == '/login' ? null : '/login';
  return landingIfAllowed();
}

final routerProvider = Provider<GoRouter>((ref) {
  final refresh = ValueNotifier<int>(0);
  ref.listen(authControllerProvider, (_, _) => refresh.value++);

  final router = GoRouter(
    initialLocation: '/splash',
    refreshListenable: refresh,
    redirect: (context, state) {
      final auth = ref.read(authControllerProvider);
      final location = state.matchedLocation;
      return authRedirect(auth, location, landingIfAllowed: () {
        final user = auth.value!;
        if (location == '/login' || location == '/splash' || location == '/') return landingFor(user).path;
        final dest = Dest.fromPath(location);
        if (dest != null && !dest.allowedFor(user)) return landingFor(user).path;
        return null;
      });
    },
    routes: [
      GoRoute(path: '/splash', builder: (_, _) => const _Splash()),
      GoRoute(path: '/login', builder: (_, _) => const LoginScreen()),
      ShellRoute(
        builder: (context, state, child) => AppShell(location: state.matchedLocation, child: child),
        routes: [
          for (final dest in Dest.values)
            GoRoute(path: dest.path, pageBuilder: (_, _) => NoTransitionPage(child: screenFor(dest))),
        ],
      ),
    ],
  );
  ref.onDispose(() {
    router.dispose();
    refresh.dispose();
  });
  return router;
});

class _Splash extends StatelessWidget {
  const _Splash();

  @override
  Widget build(BuildContext context) => const Scaffold(body: Center(child: CircularProgressIndicator()));
}
