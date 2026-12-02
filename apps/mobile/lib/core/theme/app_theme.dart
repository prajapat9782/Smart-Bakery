import 'package:material_ui/material_ui.dart';

/// Design tokens shared with the web app (docs/wireframes/WIREFRAMES.md §5).
abstract final class AppColors {
  static const navy = Color(0xFF1E2A44);
  static const indigo = Color(0xFF4F46E5);
  static const success = Color(0xFF16A34A);
  static const warning = Color(0xFFEA8A0C);
  static const critical = Color(0xFFDC2626);
  static const surface = Color(0xFFFFFFFF);
  static const surfaceAlt = Color(0xFFF6F7F9);
  static const line = Color(0xFFD6D9E0);
  static const ink = Color(0xFF1F2933);
  static const muted = Color(0xFF6B7280);
}

/// Status tone used by badges and list accents.
enum Tone { neutral, ok, warn, critical, info }

extension ToneColors on Tone {
  Color get foreground => switch (this) {
        Tone.neutral => AppColors.ink,
        Tone.ok => const Color(0xFF166534),
        Tone.warn => const Color(0xFF9A3412),
        Tone.critical => const Color(0xFF991B1B),
        Tone.info => const Color(0xFF3730A3),
      };

  Color get background => switch (this) {
        Tone.neutral => const Color(0xFFEEF0F4),
        Tone.ok => const Color(0xFFDCFCE7),
        Tone.warn => const Color(0xFFFFEDD5),
        Tone.critical => const Color(0xFFFEE2E2),
        Tone.info => const Color(0xFFE0E7FF),
      };

  Color get accent => switch (this) {
        Tone.neutral => AppColors.line,
        Tone.ok => AppColors.success,
        Tone.warn => AppColors.warning,
        Tone.critical => AppColors.critical,
        Tone.info => AppColors.indigo,
      };
}

abstract final class AppTheme {
  static ThemeData light() {
    final scheme = ColorScheme.fromSeed(
      seedColor: AppColors.indigo,
      primary: AppColors.indigo,
      error: AppColors.critical,
      surface: AppColors.surface,
    );
    const radius8 = BorderRadius.all(Radius.circular(8));
    const radius6 = BorderRadius.all(Radius.circular(6));
    return ThemeData(
      colorScheme: scheme,
      scaffoldBackgroundColor: AppColors.surfaceAlt,
      appBarTheme: const AppBarTheme(
        backgroundColor: AppColors.surface,
        foregroundColor: AppColors.ink,
        elevation: 0,
        scrolledUnderElevation: 1,
        centerTitle: false,
      ),
      cardTheme: const CardThemeData(
        color: AppColors.surface,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: radius8,
          side: BorderSide(color: AppColors.line),
        ),
      ),
      inputDecorationTheme: const InputDecorationTheme(
        filled: true,
        fillColor: AppColors.surface,
        border: OutlineInputBorder(borderRadius: radius6),
        enabledBorder: OutlineInputBorder(
          borderRadius: radius6,
          borderSide: BorderSide(color: AppColors.line),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size(64, 48),
          shape: const RoundedRectangleBorder(borderRadius: radius6),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          minimumSize: const Size(64, 44),
          shape: const RoundedRectangleBorder(borderRadius: radius6),
        ),
      ),
      navigationBarTheme: const NavigationBarThemeData(
        backgroundColor: AppColors.surface,
        indicatorColor: Color(0xFFE0E7FF),
      ),
      dividerTheme: const DividerThemeData(color: AppColors.line, space: 1),
    );
  }
}
