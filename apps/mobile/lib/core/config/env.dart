/// Build-time configuration, set with `--dart-define`.
///
///   flutter run --dart-define=USE_MOCK=false --dart-define=API_BASE_URL=https://bakery.example.in/api/v1
///
/// USE_MOCK defaults to true until the NestJS API exists, so the app runs
/// end-to-end with demo data for every role.
abstract final class Env {
  /// Base URL of the Smart Bakery REST API (`/api/v1`).
  /// 10.0.2.2 is the host machine as seen from the Android emulator.
  static const apiBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: 'http://10.0.2.2:3000/api/v1',
  );

  /// Use in-memory demo repositories instead of the real API.
  static const useMock = bool.fromEnvironment('USE_MOCK', defaultValue: true);
}
