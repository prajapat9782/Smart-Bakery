import '../network/api_client.dart';
import '../network/api_exception.dart';
import 'models.dart';
import 'permissions.g.dart';
import 'token_store.dart';

abstract interface class AuthRepository {
  /// Restores a saved session on app start; null when signed out.
  Future<CurrentUser?> restore();

  Future<CurrentUser> login({required String login, required String password, String? branchId});

  Future<void> logout();
}

/// Talks to `/auth/*` in mobile token mode.
final class ApiAuthRepository implements AuthRepository {
  ApiAuthRepository(this._api, this._tokens);

  final ApiClient _api;
  final TokenStore _tokens;

  @override
  Future<CurrentUser?> restore() async {
    if (await _tokens.read() == null) return null;
    try {
      return await _api.get('/auth/me', branchScoped: false, parse: (d) => CurrentUser.fromJson(d! as Map<String, dynamic>));
    } on ApiException catch (e) {
      if (e.isUnauthenticated) {
        await _tokens.clear();
        return null;
      }
      rethrow;
    }
  }

  @override
  Future<CurrentUser> login({required String login, required String password, String? branchId}) async {
    final result = await _api.post(
      '/auth/login',
      branchScoped: false,
      body: {'login': login, 'password': password, 'branchId': ?branchId},
      parse: (d) => d! as Map<String, dynamic>,
    );
    final tokens = result['tokens'];
    if (tokens is! Map<String, dynamic>) {
      throw const ApiException(errorCode: 'INTERNAL_ERROR', message: 'Server did not return mobile tokens');
    }
    await _tokens.save(AuthTokens.fromJson(tokens));
    return CurrentUser.fromJson(result['user'] as Map<String, dynamic>);
  }

  @override
  Future<void> logout() async {
    try {
      await _api.post('/auth/logout', branchScoped: false, parse: (_) {});
    } on ApiException {
      // Logging out locally must always succeed.
    } finally {
      await _tokens.clear();
    }
  }
}

/// Demo users for every system role. Permissions come from the generated
/// default grants, so the demo shows exactly what each role would see.
final class MockAuthRepository implements AuthRepository {
  MockAuthRepository({this.latency = const Duration(milliseconds: 350)});

  final Duration latency;
  CurrentUser? _session;

  static const branch = BranchRef(id: '0193a4f2-0000-7000-8000-00000000b001', name: 'Main branch');
  static const password = 'demo1234';

  /// login id → (display name, role)
  static const demoUsers = {
    'owner@demo': ('Rakesh (Owner)', 'OWNER'),
    'manager@demo': ('Meena (Manager)', 'MANAGER'),
    'cashier@demo': ('Asha (Cashier)', 'CASHIER'),
    'baker@demo': ('Ravi (Baker)', 'BAKER'),
    'inventory@demo': ('Sunil (Inventory)', 'INVENTORY'),
    'purchase@demo': ('Imran (Purchase)', 'PURCHASE_MANAGER'),
    'accounts@demo': ('Neha (Accountant)', 'ACCOUNTANT'),
  };

  static CurrentUser userFor(String login) {
    final (name, role) = demoUsers[login]!;
    return CurrentUser(
      id: 'demo-$role',
      name: name,
      email: login,
      activeBranchId: branch.id,
      branches: const [branch],
      roles: [RoleAssignment(roleCode: role, branchId: role == 'OWNER' ? null : branch.id)],
      permissions: {...kDefaultRoleGrants[role]!},
    );
  }

  @override
  Future<CurrentUser?> restore() async => _session;

  @override
  Future<CurrentUser> login({required String login, required String password, String? branchId}) async {
    await Future<void>.delayed(latency);
    final key = login.trim().toLowerCase();
    if (!demoUsers.containsKey(key) || password != MockAuthRepository.password) {
      throw const ApiException(
        errorCode: 'INVALID_CREDENTIALS',
        message: 'Wrong login or password',
        statusCode: 401,
      );
    }
    return _session = userFor(key);
  }

  @override
  Future<void> logout() async => _session = null;
}
