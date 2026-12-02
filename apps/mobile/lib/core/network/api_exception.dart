/// Error returned by the Smart Bakery API (docs/api/README.md §4) or raised
/// locally for network failures.
final class ApiException implements Exception {
  const ApiException({
    required this.errorCode,
    required this.message,
    this.statusCode,
    this.details = const [],
    this.requestId,
  });

  /// Builds from the standard error envelope:
  /// `{success:false, message, errorCode, details[], requestId}`.
  factory ApiException.fromEnvelope(Map<String, dynamic> json, {int? statusCode}) {
    final details = (json['details'] as List? ?? const [])
        .whereType<Map<String, dynamic>>()
        .map(ApiErrorDetail.fromJson)
        .toList();
    return ApiException(
      errorCode: json['errorCode'] as String? ?? 'INTERNAL_ERROR',
      message: json['message'] as String? ?? 'Something went wrong',
      statusCode: statusCode,
      details: details,
      requestId: json['requestId'] as String?,
    );
  }

  static const network = 'NETWORK_ERROR';

  final String errorCode;
  final String message;
  final int? statusCode;
  final List<ApiErrorDetail> details;
  final String? requestId;

  bool get isUnauthenticated =>
      errorCode == 'UNAUTHENTICATED' || errorCode == 'TOKEN_EXPIRED';
  bool get isNetwork => errorCode == network;

  /// Message suitable for a snackbar.
  String get userMessage => switch (errorCode) {
        network => 'No connection to the server. Check your internet and try again.',
        'FORBIDDEN' || 'BRANCH_ACCESS_DENIED' => "You don't have permission to do this.",
        'VERSION_CONFLICT' => 'Someone else changed this. Reload and try again.',
        'IDEMPOTENCY_IN_PROGRESS' => 'Still processing the previous request…',
        _ => message,
      };

  @override
  String toString() => 'ApiException($errorCode, $statusCode): $message';
}

final class ApiErrorDetail {
  const ApiErrorDetail({required this.message, this.field, this.code});

  factory ApiErrorDetail.fromJson(Map<String, dynamic> json) => ApiErrorDetail(
        message: json['message'] as String? ?? '',
        field: json['field'] as String?,
        code: json['code'] as String?,
      );

  final String message;
  final String? field;
  final String? code;
}
