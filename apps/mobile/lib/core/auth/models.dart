/// Auth models mirroring the API schemas `CurrentUser`, `AuthTokens`, `LoginResult`.
library;

/// System role codes (PRD §3), in priority order used to pick the app layout
/// when a user holds several roles.
const kRolePriority = [
  'OWNER',
  'MANAGER',
  'ACCOUNTANT',
  'PURCHASE_MANAGER',
  'INVENTORY',
  'BAKER',
  'CASHIER',
];

final class BranchRef {
  const BranchRef({required this.id, required this.name});

  factory BranchRef.fromJson(Map<String, dynamic> json) =>
      BranchRef(id: json['id'] as String, name: json['name'] as String? ?? '');

  final String id;
  final String name;
}

final class RoleAssignment {
  const RoleAssignment({required this.roleCode, this.branchId});

  factory RoleAssignment.fromJson(Map<String, dynamic> json) => RoleAssignment(
        roleCode: json['roleCode'] as String? ?? '',
        branchId: json['branchId'] as String?,
      );

  final String roleCode;

  /// null = all branches (owner).
  final String? branchId;
}

final class CurrentUser {
  const CurrentUser({
    required this.id,
    required this.name,
    required this.activeBranchId,
    required this.branches,
    required this.roles,
    required this.permissions,
    this.email,
    this.mustChangePassword = false,
  });

  factory CurrentUser.fromJson(Map<String, dynamic> json) => CurrentUser(
        id: json['id'] as String,
        name: json['name'] as String,
        email: json['email'] as String?,
        activeBranchId: json['activeBranchId'] as String,
        branches: (json['branches'] as List? ?? const [])
            .cast<Map<String, dynamic>>()
            .map(BranchRef.fromJson)
            .toList(),
        roles: (json['roles'] as List? ?? const [])
            .cast<Map<String, dynamic>>()
            .map(RoleAssignment.fromJson)
            .toList(),
        permissions: {...(json['permissions'] as List? ?? const []).cast<String>()},
        mustChangePassword: json['mustChangePassword'] as bool? ?? false,
      );

  final String id;
  final String name;
  final String? email;
  final String activeBranchId;
  final List<BranchRef> branches;
  final List<RoleAssignment> roles;

  /// Effective permission codes for [activeBranchId], as computed by the server.
  final Set<String> permissions;
  final bool mustChangePassword;

  bool can(String permission) => permissions.contains(permission);
  bool canAny(Iterable<String> required) => required.isEmpty || required.any(permissions.contains);

  /// Highest-priority role in the active branch; decides the app layout.
  String get primaryRole {
    final codes = roles
        .where((r) => r.branchId == null || r.branchId == activeBranchId)
        .map((r) => r.roleCode)
        .toSet();
    return kRolePriority.firstWhere(codes.contains, orElse: () => codes.isEmpty ? 'CASHIER' : codes.first);
  }

  String get activeBranchName =>
      branches.where((b) => b.id == activeBranchId).map((b) => b.name).firstOrNull ?? '';
}

final class AuthTokens {
  const AuthTokens({
    required this.accessToken,
    required this.refreshToken,
    required this.accessExpiresAt,
    required this.refreshExpiresAt,
  });

  factory AuthTokens.fromJson(Map<String, dynamic> json) => AuthTokens(
        accessToken: json['accessToken'] as String,
        refreshToken: json['refreshToken'] as String,
        accessExpiresAt: DateTime.parse(json['accessExpiresAt'] as String),
        refreshExpiresAt: DateTime.parse(json['refreshExpiresAt'] as String),
      );

  final String accessToken;
  final String refreshToken;
  final DateTime accessExpiresAt;
  final DateTime refreshExpiresAt;

  Map<String, dynamic> toJson() => {
        'accessToken': accessToken,
        'refreshToken': refreshToken,
        'accessExpiresAt': accessExpiresAt.toIso8601String(),
        'refreshExpiresAt': refreshExpiresAt.toIso8601String(),
      };
}
