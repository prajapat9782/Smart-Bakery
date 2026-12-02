import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'auth/auth_repository.dart';
import 'auth/models.dart';
import 'auth/token_store.dart';
import 'config/env.dart';
import 'network/api_client.dart';

/// Root dependencies. Tests and the demo mode override these.

final useMockProvider = Provider<bool>((ref) => Env.useMock);

final tokenStoreProvider = Provider<TokenStore>(
  (ref) => ref.watch(useMockProvider) ? MemoryTokenStore() : SecureTokenStore(),
);

final apiClientProvider = Provider<ApiClient>((ref) {
  return ApiClient(
    baseUrl: Env.apiBaseUrl,
    tokenStore: ref.watch(tokenStoreProvider),
    activeBranchId: () => ref.read(authControllerProvider).value?.activeBranchId,
    onSessionExpired: () => ref.read(authControllerProvider.notifier).sessionExpired(),
  );
});

final authRepositoryProvider = Provider<AuthRepository>((ref) {
  if (ref.watch(useMockProvider)) return MockAuthRepository();
  return ApiAuthRepository(ref.watch(apiClientProvider), ref.watch(tokenStoreProvider));
});

/// The signed-in user (null = signed out). Loading while the saved session
/// is restored at start-up.
final authControllerProvider = AsyncNotifierProvider<AuthController, CurrentUser?>(AuthController.new);

class AuthController extends AsyncNotifier<CurrentUser?> {
  @override
  Future<CurrentUser?> build() async {
    try {
      return await ref.read(authRepositoryProvider).restore();
    } on Object {
      return null; // offline at start-up: show login instead of an error page
    }
  }

  /// Returns the error to show, or null on success.
  Future<Object?> login(String login, String password) async {
    try {
      final user = await ref.read(authRepositoryProvider).login(login: login, password: password);
      state = AsyncData(user);
      return null;
    } on Object catch (e) {
      state = const AsyncData(null);
      return e;
    }
  }

  Future<void> logout() async {
    await ref.read(authRepositoryProvider).logout();
    state = const AsyncData(null);
  }

  void sessionExpired() => state = const AsyncData(null);
}

/// Convenience: the current user, assuming the route is behind the auth guard.
final currentUserProvider = Provider<CurrentUser?>((ref) => ref.watch(authControllerProvider).value);
