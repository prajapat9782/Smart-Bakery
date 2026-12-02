import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';
import 'package:smart_bakery/app.dart';
import 'package:smart_bakery/core/auth/auth_repository.dart';
import 'package:smart_bakery/core/providers.dart';

Future<void> pumpApp(WidgetTester tester) async {
  tester.view.physicalSize = const Size(390 * 3, 844 * 3);
  tester.view.devicePixelRatio = 3;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(ProviderScope(
    overrides: [
      useMockProvider.overrideWithValue(true),
      authRepositoryProvider.overrideWithValue(MockAuthRepository(latency: Duration.zero)),
    ],
    child: const SmartBakeryApp(),
  ));
  await tester.pumpAndSettle();
}

Future<void> signInAs(WidgetTester tester, String login) async {
  await tester.tap(find.byKey(Key('demo.$login')));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('starts on the login screen with demo users', (tester) async {
    await pumpApp(tester);
    expect(find.text('Sign in'), findsOneWidget);
    expect(find.byKey(const Key('demo.owner@demo')), findsOneWidget);
  });

  testWidgets('wrong password shows the API error', (tester) async {
    await pumpApp(tester);
    await tester.enterText(find.byKey(const Key('login.id')), 'owner@demo');
    await tester.enterText(find.byKey(const Key('login.password')), 'nope');
    await tester.tap(find.byKey(const Key('login.submit')));
    await tester.pumpAndSettle();
    expect(find.text('Wrong login or password'), findsOneWidget);
  });

  testWidgets('owner lands on Home with KPIs and owner tabs', (tester) async {
    await pumpApp(tester);
    await signInAs(tester, 'owner@demo');

    expect(find.text('Hello, Rakesh'), findsOneWidget);
    expect(find.text('₹48,250'), findsOneWidget);
    expect(find.text('GROSS PROFIT'), findsOneWidget);
    for (final tab in ['home', 'approvals', 'stock', 'ai', 'more']) {
      expect(find.byKey(Key('tab.$tab')), findsOneWidget);
    }
  });

  testWidgets('manager does not see profit KPIs (dashboard.financials)', (tester) async {
    await pumpApp(tester);
    await signInAs(tester, 'manager@demo');
    expect(find.text('GROSS PROFIT'), findsNothing);
    expect(find.text('AVG ORDER VALUE'), findsOneWidget);
  });

  testWidgets('cashier lands on Sell and has no finance in More', (tester) async {
    await pumpApp(tester);
    await signInAs(tester, 'cashier@demo');

    expect(find.byKey(const Key('tab.sell')), findsOneWidget);
    expect(find.byKey(const Key('tab.home')), findsNothing);
    await tester.tap(find.byKey(const Key('tab.more')));
    await tester.pumpAndSettle();
    expect(find.byKey(const Key('more.sales')), findsOneWidget);
    expect(find.byKey(const Key('more.finance')), findsNothing);
    expect(find.byKey(const Key('more.settings')), findsNothing);
  });

  testWidgets('owner approves a purchase order from the inbox', (tester) async {
    await pumpApp(tester);
    await signInAs(tester, 'owner@demo');
    await tester.tap(find.byKey(const Key('tab.approvals')));
    await tester.pumpAndSettle();

    expect(find.byKey(const Key('approval.po-43')), findsOneWidget);
    await tester.tap(find.byKey(const Key('approval.po-43')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const Key('approval.approve')));
    await tester.pumpAndSettle();

    expect(find.text('Approved'), findsOneWidget);
    expect(find.byKey(const Key('approval.po-43')), findsNothing);
  });

  testWidgets('stock filter chips switch the list', (tester) async {
    await pumpApp(tester);
    await signInAs(tester, 'owner@demo');
    await tester.tap(find.byKey(const Key('tab.stock')));
    await tester.pumpAndSettle();

    expect(find.text('Fresh cream'), findsOneWidget);
    expect(find.text('Maida'), findsNothing); // default filter = Low
    await tester.tap(find.widgetWithText(ChoiceChip, 'All'));
    await tester.pumpAndSettle();
    expect(find.text('Maida'), findsOneWidget);
  });

  testWidgets('sign out returns to login', (tester) async {
    await pumpApp(tester);
    await signInAs(tester, 'baker@demo');
    expect(find.byKey(const Key('tab.production')), findsOneWidget);
    await tester.tap(find.byKey(const Key('tab.more')));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.byKey(const Key('more.signOut')), 200);
    await tester.tap(find.byKey(const Key('more.signOut')));
    await tester.pumpAndSettle();
    expect(find.text('Sign in'), findsOneWidget);
  });
}
