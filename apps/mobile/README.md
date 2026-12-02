# Smart Bakery AI — Mobile app (Flutter)

Android / iOS app for owners, managers and floor staff. It also builds for the web. Same `/api/v1` backend and the same permissions as the web app. Screens follow [`docs/wireframes/WIREFRAMES.md`](../../docs/wireframes/WIREFRAMES.md) (M01–M12).

![Demo screens](docs/demo-screens.png)

## Status (Phase 0 setup)

| Done | Next |
|---|---|
| Project for Android, iOS and web · theme from the design tokens | Screens per delivery phase (PRD §17) |
| API client: envelope, error codes, `X-Branch-Id`, idempotency keys, bearer tokens + automatic refresh | Wire to the real API once the NestJS backend exists |
| Login, session restore, secure token storage, sign out | Barcode scanning (`mobile_scanner`), biometric unlock (`local_auth`), push (FCM) |
| Role-based bottom tabs, permission-gated routes and More menu (generated from the permission matrix) | Offline cache (decision pending, PROJECT_REQUIREMENTS §7.2) |
| Working screens: Home (M02), Approvals (M03/M04), Stock (M05), More (M11). Other modules show a "coming in phase N" page. | |
| **Demo mode** with one user per role, so the app runs without a backend | |
| 29 tests: unit (money, API client, navigation/permissions) and widget flows per role | |

## Requirements

- Flutter **3.50.x** stable (Dart 3.14). Check with `flutter --version`.
- Android Studio (Android SDK) and/or Xcode for device builds.

## Run

```bash
cd apps/mobile
```

```bash
flutter pub get
```

Demo mode (default, no backend needed). Sign in with a role chip, or type e.g. `owner@demo` / `demo1234`:

```bash
flutter run
```

Against a real API (once it exists). `10.0.2.2` is your computer as seen from the Android emulator:

```bash
flutter run --dart-define=USE_MOCK=false --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1
```

Checks (the same ones CI runs):

```bash
flutter analyze
```

```bash
flutter test
```

Release builds:

```bash
flutter build apk --release --dart-define=USE_MOCK=false --dart-define=API_BASE_URL=https://YOUR-HOST/api/v1
```

```bash
flutter build ipa --release --dart-define=USE_MOCK=false --dart-define=API_BASE_URL=https://YOUR-HOST/api/v1
```

Release builds must use HTTPS. Plain HTTP is allowed only in Android **debug** builds (`android/app/src/debug/AndroidManifest.xml`).

## Architecture

```
lib/
  main.dart, app.dart            ProviderScope + MaterialApp.router
  core/
    config/env.dart              --dart-define settings (USE_MOCK, API_BASE_URL)
    theme/app_theme.dart         design tokens (navy / indigo / status colours)
    format/money.dart            Money in integer paise, parsed from API decimal strings
    network/                     ApiClient (Dio) + ApiException
    auth/                        models, token storage, repositories (API + demo),
                                 permissions.g.dart  ← GENERATED from docs/rbac/permissions.yaml
    providers.dart               root providers + AuthController
    routing/                     destinations (tabs per role, More sections), go_router guards, shell
  features/<module>/             <module>_repository.dart (API + Mock) and screens
  shared/widgets.dart            badges, KPI tiles, list rows, async/empty states
```

- **State:** Riverpod 3 (`Provider`, `FutureProvider`, `Notifier`/`AsyncNotifier`). No code generation.
- **Navigation:** go_router. One guard redirects to `/login` when signed out and to the role's landing tab when the user opens a route they lack permission for. The backend enforces permissions anyway.
- **Data:** each feature has an `interface`, an `Api…` implementation and a `Mock…` implementation, chosen by `useMockProvider`. Tests override providers instead of mocking HTTP.

### Rules the code follows (from the API contract)

- **Money and quantities are never computed for authority on the device.** Amounts arrive as strings and are shown as `Money` (integer paise). Totals come from the server (e.g. `POST /sales/quote`).
- **Every money/stock write sends an `Idempotency-Key`** (`ApiClient.newIdempotencyKey()`), created once per user action and reused on retry.
- **Token mode:** `X-Client-Type: mobile` → tokens in the response body. The refresh token lives only in Keychain/Keystore (`flutter_secure_storage`). One automatic refresh on `TOKEN_EXPIRED`; if the refresh token is rejected, the user is signed out.
- **Permissions are data:** menus and tabs come from `CurrentUser.permissions` (server-computed) checked against `Perm.*` constants. **Never edit `permissions.g.dart` by hand.** Change `docs/rbac/permissions.yaml`, then run `python3 docs/rbac/tools/gen_matrix.py` from the repo root.

### Adding a screen

1. Find the page in `docs/wireframes/WIREFRAMES.md` §2 (route, permission, API).
2. Add `features/<module>/<module>_repository.dart` with an interface plus Api and Mock implementations, and a provider.
3. Add the screen and map its `Dest` in `core/routing/app_router.dart` → `screenFor`.
4. Add a widget test that signs in as the relevant demo role.
