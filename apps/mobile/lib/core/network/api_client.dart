import 'dart:async';

import 'package:dio/dio.dart';
import 'package:uuid/uuid.dart';

import '../auth/models.dart';
import '../auth/token_store.dart';
import 'api_exception.dart';

/// One page of a paginated list (`meta` of the API envelope).
final class Paged<T> {
  const Paged({required this.items, required this.page, required this.pageSize, required this.totalItems});

  final List<T> items;
  final int page;
  final int pageSize;
  final int totalItems;

  bool get hasMore => page * pageSize < totalItems;
}

/// HTTP client for `/api/v1` implementing the API conventions
/// (docs/api/README.md):
///  * token mode: `X-Client-Type: mobile` + `Authorization: Bearer`
///  * `X-Branch-Id` on every branch-scoped call
///  * unwraps `{success, data, meta}`; errors become [ApiException]
///  * `Idempotency-Key` on money/stock writes
///  * one transparent refresh + retry on `TOKEN_EXPIRED`
class ApiClient {
  ApiClient({
    required String baseUrl,
    required this._tokenStore,
    required this._activeBranchId,
    HttpClientAdapter? adapter,
    this._onSessionExpired,
  })  : _dio = Dio(_options(baseUrl)),
        _refreshDio = Dio(_options(baseUrl)) {
    if (adapter != null) {
      _dio.httpClientAdapter = adapter;
      _refreshDio.httpClientAdapter = adapter;
    }
    _dio.interceptors.add(InterceptorsWrapper(onRequest: _onRequest, onError: _onError));
  }

  static BaseOptions _options(String baseUrl) => BaseOptions(
        baseUrl: baseUrl,
        connectTimeout: const Duration(seconds: 10),
        receiveTimeout: const Duration(seconds: 30),
        contentType: Headers.jsonContentType,
        responseType: ResponseType.json,
        headers: {'X-Client-Type': 'mobile', 'Accept': 'application/json'},
      );

  static const _uuid = Uuid();
  static const _skipBranch = 'sb.skipBranch';
  static const _retried = 'sb.retried';

  final Dio _dio;
  final Dio _refreshDio;
  final TokenStore _tokenStore;
  final String? Function() _activeBranchId;
  final void Function()? _onSessionExpired;
  Future<AuthTokens?>? _refreshing;

  /// New idempotency key for one user action. Reuse it when retrying that action.
  static String newIdempotencyKey() => _uuid.v4();

  Future<T> get<T>(
    String path, {
    Map<String, dynamic>? query,
    required T Function(Object? data) parse,
    bool branchScoped = true,
  }) async {
    final res = await _send(() => _dio.get<Object?>(path,
        queryParameters: query, options: Options(extra: {_skipBranch: !branchScoped})));
    return parse(_unwrap(res)['data']);
  }

  Future<Paged<T>> getPage<T>(
    String path, {
    Map<String, dynamic>? query,
    required T Function(Map<String, dynamic> json) item,
    int page = 1,
    int pageSize = 25,
  }) async {
    final res = await _send(() => _dio.get<Object?>(path,
        queryParameters: {...?query, 'page': page, 'pageSize': pageSize}));
    final body = _unwrap(res);
    final meta = body['meta'] as Map<String, dynamic>? ?? const {};
    return Paged(
      items: (body['data'] as List).cast<Map<String, dynamic>>().map(item).toList(),
      page: meta['page'] as int? ?? page,
      pageSize: meta['pageSize'] as int? ?? pageSize,
      totalItems: meta['totalItems'] as int? ?? 0,
    );
  }

  /// POST. Pass [idempotencyKey] (from [newIdempotencyKey]) for every
  /// operation marked 🔁 in docs/api/ENDPOINTS.md.
  Future<T> post<T>(
    String path, {
    Object? body,
    String? idempotencyKey,
    Map<String, String>? headers,
    required T Function(Object? data) parse,
    bool branchScoped = true,
  }) async {
    final res = await _send(() => _dio.post<Object?>(path,
        data: body,
        options: Options(
          headers: {...?headers, 'Idempotency-Key': ?idempotencyKey},
          extra: {_skipBranch: !branchScoped},
        )));
    if (res.statusCode == 204 || res.data == null) return parse(null);
    return parse(_unwrap(res)['data']);
  }

  Future<T> patch<T>(String path, {Object? body, required T Function(Object? data) parse}) async {
    final res = await _send(() => _dio.patch<Object?>(path, data: body));
    return parse(_unwrap(res)['data']);
  }

  // ---------------------------------------------------------------- internals

  Future<Response<Object?>> _send(Future<Response<Object?>> Function() call) async {
    try {
      return await call();
    } on DioException catch (e) {
      throw _toApiException(e);
    }
  }

  Map<String, dynamic> _unwrap(Response<Object?> res) {
    final body = res.data;
    if (body is Map<String, dynamic> && body['success'] == true) return body;
    if (body is Map<String, dynamic>) throw ApiException.fromEnvelope(body, statusCode: res.statusCode);
    throw ApiException(errorCode: 'INTERNAL_ERROR', message: 'Unexpected response', statusCode: res.statusCode);
  }

  ApiException _toApiException(DioException e) {
    final error = e.error;
    if (error is ApiException) return error;
    final data = e.response?.data;
    if (data is Map<String, dynamic> && data['success'] == false) {
      return ApiException.fromEnvelope(data, statusCode: e.response?.statusCode);
    }
    if (e.response == null) {
      return const ApiException(errorCode: ApiException.network, message: 'Network error');
    }
    return ApiException(
      errorCode: 'INTERNAL_ERROR',
      message: 'Server error (${e.response?.statusCode})',
      statusCode: e.response?.statusCode,
    );
  }

  Future<void> _onRequest(RequestOptions options, RequestInterceptorHandler handler) async {
    final tokens = await _tokenStore.read();
    if (tokens != null) options.headers['Authorization'] = 'Bearer ${tokens.accessToken}';
    final branch = _activeBranchId();
    if (branch != null && options.extra[_skipBranch] != true) options.headers['X-Branch-Id'] = branch;
    handler.next(options);
  }

  Future<void> _onError(DioException e, ErrorInterceptorHandler handler) async {
    final data = e.response?.data;
    final expired = e.response?.statusCode == 401 &&
        data is Map<String, dynamic> &&
        data['errorCode'] == 'TOKEN_EXPIRED' &&
        e.requestOptions.extra[_retried] != true;
    if (!expired) return handler.next(e);

    final tokens = await (_refreshing ??= _refresh().whenComplete(() => _refreshing = null));
    if (tokens == null) {
      _onSessionExpired?.call();
      return handler.next(e);
    }
    final retry = e.requestOptions
      ..extra[_retried] = true
      ..headers['Authorization'] = 'Bearer ${tokens.accessToken}';
    try {
      handler.resolve(await _dio.fetch<Object?>(retry));
    } on DioException catch (err) {
      handler.next(err);
    }
  }

  Future<AuthTokens?> _refresh() async {
    final current = await _tokenStore.read();
    if (current == null) return null;
    try {
      final res = await _refreshDio.post<Object?>('/auth/refresh', data: {'refreshToken': current.refreshToken});
      final data = _unwrap(res)['data'] as Map<String, dynamic>;
      final tokens = AuthTokens.fromJson(data['tokens'] as Map<String, dynamic>);
      await _tokenStore.save(tokens);
      return tokens;
    } on Object {
      await _tokenStore.clear();
      return null;
    }
  }
}
