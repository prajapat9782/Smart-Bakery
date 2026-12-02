import 'package:flutter_test/flutter_test.dart';
import 'package:smart_bakery/core/format/money.dart';

void main() {
  group('Money', () {
    test('parses API decimal strings exactly (no floating point)', () {
      expect(Money.parse('1250.00').paise, 125000);
      expect(Money.parse('0.10').paise, 10);
      expect(Money.parse('3.5').paise, 350);
      expect(Money.parse('42').paise, 4200);
      expect(Money.parse('-63.40').paise, -6340);
    });

    test('round-trips to the API format', () {
      for (final v in ['1250.00', '0.05', '-63.40', '1348.00']) {
        expect(Money.parse(v).toApi(), v);
      }
      expect(Money.parse('3.5').toApi(), '3.50');
    });

    test('adds without drift', () {
      final total = ['0.10', '0.20', '0.70'].map(Money.parse).fold(Money.zero, (a, b) => a + b);
      expect(total, Money.parse('1.00'));
    });

    test('formats with Indian digit grouping', () {
      expect(Money.parse('1297400.00').format(showPaise: false), '₹12,97,400');
      expect(Money.parse('1348.5').format(), '₹1,348.50');
    });

    test('rejects malformed amounts', () {
      expect(() => Money.parse('12.345'), throwsFormatException);
      expect(() => Money.parse('1,000'), throwsFormatException);
      expect(Money.tryParse(null), isNull);
    });
  });
}
