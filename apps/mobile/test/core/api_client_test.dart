import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:smart_bakery/core/auth/models.dart';
import 'package:smart_bakery/core/auth/token_store.dart';
import 'package:smart_bakery/core/network/api_client.dart';
import 'package:smart_bakery/core/network/api_exception.dart';

/// Scripted HTTP adapter: records requests, answers from a handler.
class FakeAdapter implements HttpClientAdapter {
  FakeAdapter(this.handler);

  final (int, Object?) Function(RequestOptions req) handler;
  final requests = <RequestOptions>[];

  @override
  Future<ResponseBody> fetch(RequestOptions options, Stream<Uint8List>? requestStream, Future<void>? cancelFuture) async {
    requests.add(options);
    final (status, body) = handler(options);
    return ResponseBody.fromString(body == null ? '' : jsonEncode(body), status, headers: {
      Headers.contentTypeHeader: [Headers.jsonContentType],
    });
  }

  @override
  void close({bool force = false}) {}
}

AuthTokens tokens(String access, [String refresh = 'r1']) => AuthTokens(
      accessToken: access,
      refreshToken: refresh,
      accessExpiresAt: DateTime.utc(2030),
      refreshExpiresAt: DateTime.utc(2030),
    );

Map<String, Object?> ok(Object? data, {Map<String, Object?>? meta}) =>
    {'success': true, 'data': data, 'meta': ?meta};

void main() {
  late MemoryTokenStore store;
  setUp(() => store = MemoryTokenStore());

  ApiClient client(FakeAdapter adapter, {void Function()? onExpired}) => ApiClient(
        baseUrl: 'https://api.test/api/v1',
        tokenStore: store,
        activeBranchId: () => 'branch-1',
        adapter: adapter,
        onSessionExpired: onExpired,
      );

  test('unwraps the success envelope and sends mobile, auth and branch headers', () async {
    await store.save(tokens('a1'));
    final adapter = FakeAdapter((_) => (200, ok({'value': 42})));
    final value = await client(adapter).get('/dashboard/overview', parse: (d) => (d! as Map)['value']);

    expect(value, 42);
    final h = adapter.requests.single.headers;
    expect(h['Authorization'], 'Bearer a1');
    expect(h['X-Branch-Id'], 'branch-1');
    expect(h['X-Client-Type'], 'mobile');
  });

  test('omits X-Branch-Id for non branch-scoped calls', () async {
    final adapter = FakeAdapter((_) => (200, ok({})));
    await client(adapter).get('/auth/me', branchScoped: false, parse: (d) => d);
    expect(adapter.requests.single.headers.containsKey('X-Branch-Id'), isFalse);
  });

  test('maps the error envelope to ApiException with errorCode and details', () async {
    final adapter = FakeAdapter((_) => (422, {
          'success': false,
          'message': 'Insufficient inventory',
          'errorCode': 'INSUFFICIENT_STOCK',
          'details': [
            {'field': 'lines[0].quantity', 'message': 'Only 1 available'}
          ],
          'requestId': 'req_1',
        }));

    await expectLater(
      client(adapter).post('/sales', body: {}, idempotencyKey: 'k1', parse: (d) => d),
      throwsA(isA<ApiException>()
          .having((e) => e.errorCode, 'errorCode', 'INSUFFICIENT_STOCK')
          .having((e) => e.statusCode, 'statusCode', 422)
          .having((e) => e.details.single.field, 'field', 'lines[0].quantity')),
    );
  });

  test('sends the Idempotency-Key header on money/stock writes', () async {
    final adapter = FakeAdapter((_) => (201, ok({'id': 's1'})));
    final key = ApiClient.newIdempotencyKey();
    await client(adapter).post('/sales', body: {'action': 'COMPLETE'}, idempotencyKey: key, parse: (d) => d);
    expect(adapter.requests.single.headers['Idempotency-Key'], key);
  });

  test('reads pagination meta', () async {
    final adapter = FakeAdapter((_) => (200, ok([
          {'id': 'a'},
          {'id': 'b'}
        ], meta: {'page': 1, 'pageSize': 2, 'totalItems': 5, 'totalPages': 3})));
    final page = await client(adapter).getPage('/sales', item: (j) => j['id']);
    expect(page.items, ['a', 'b']);
    expect(page.totalItems, 5);
    expect(page.hasMore, isTrue);
  });

  test('refreshes once on TOKEN_EXPIRED and retries with the new token', () async {
    await store.save(tokens('old', 'r-old'));
    final adapter = FakeAdapter((req) {
      if (req.path == '/auth/refresh') {
        expect((req.data as Map)['refreshToken'], 'r-old');
        return (200, ok({'user': null, 'tokens': tokens('new', 'r-new').toJson()}));
      }
      return req.headers['Authorization'] == 'Bearer new'
          ? (200, ok('fine'))
          : (401, {'success': false, 'message': 'expired', 'errorCode': 'TOKEN_EXPIRED', 'details': []});
    });

    final result = await client(adapter).get('/inventory/overview', parse: (d) => d);

    expect(result, 'fine');
    expect(adapter.requests.map((r) => r.path), ['/inventory/overview', '/auth/refresh', '/inventory/overview']);
    expect((await store.read())!.refreshToken, 'r-new');
  });

  test('signs out when the refresh token is rejected', () async {
    await store.save(tokens('old'));
    var expired = false;
    final adapter = FakeAdapter((req) => (401, {
          'success': false,
          'message': 'no',
          'errorCode': req.path == '/auth/refresh' ? 'UNAUTHENTICATED' : 'TOKEN_EXPIRED',
          'details': [],
        }));

    await expectLater(
      client(adapter, onExpired: () => expired = true).get('/sales', parse: (d) => d),
      throwsA(isA<ApiException>().having((e) => e.isUnauthenticated, 'unauthenticated', isTrue)),
    );
    expect(expired, isTrue);
    expect(await store.read(), isNull);
  });

  test('reports network failures as NETWORK_ERROR', () async {
    final adapter = FakeAdapter((req) => throw DioException.connectionError(requestOptions: req, reason: 'offline'));
    await expectLater(
      client(adapter).get('/health', parse: (d) => d),
      throwsA(isA<ApiException>().having((e) => e.isNetwork, 'network', isTrue)),
    );
  });
}
