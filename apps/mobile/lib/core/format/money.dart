import 'package:intl/intl.dart';

/// Money as integer paise. The API sends amounts as decimal strings
/// ("1250.00") so that no value ever passes through a floating-point double.
/// The app only displays money; authoritative totals come from the server
/// (e.g. POST /sales/quote).
final class Money implements Comparable<Money> {
  const Money.paise(this.paise);

  static const zero = Money.paise(0);

  /// Parses an API decimal string such as "1250.00", "-3.5" or "42".
  factory Money.parse(String value) {
    final match = RegExp(r'^(-)?(\d+)(?:\.(\d{1,2}))?$').firstMatch(value.trim());
    if (match == null) {
      throw FormatException('Not a money amount', value);
    }
    final rupees = int.parse(match.group(2)!);
    final fraction = (match.group(3) ?? '').padRight(2, '0');
    final total = rupees * 100 + int.parse(fraction);
    return Money.paise(match.group(1) == null ? total : -total);
  }

  /// Parses a nullable API value; null stays null.
  static Money? tryParse(Object? value) => value is String ? Money.parse(value) : null;

  final int paise;

  bool get isNegative => paise < 0;

  Money operator +(Money other) => Money.paise(paise + other.paise);
  Money operator -(Money other) => Money.paise(paise - other.paise);

  /// Decimal string for request bodies, e.g. "1250.00".
  String toApi() {
    final sign = paise < 0 ? '-' : '';
    final abs = paise.abs();
    return '$sign${abs ~/ 100}.${(abs % 100).toString().padLeft(2, '0')}';
  }

  static final _full = NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 2);
  static final _whole = NumberFormat.currency(locale: 'en_IN', symbol: '₹', decimalDigits: 0);

  /// "₹1,25,000.50" (Indian digit grouping).
  String format({bool showPaise = true}) {
    final rupees = paise / 100;
    return showPaise ? _full.format(rupees) : _whole.format(rupees);
  }

  @override
  int compareTo(Money other) => paise.compareTo(other.paise);

  @override
  bool operator ==(Object other) => other is Money && other.paise == paise;

  @override
  int get hashCode => paise.hashCode;

  @override
  String toString() => toApi();
}
