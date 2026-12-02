import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:material_ui/material_ui.dart';

import '../../core/auth/auth_repository.dart';
import '../../core/network/api_exception.dart';
import '../../core/providers.dart';
import '../../core/theme/app_theme.dart';

/// M01 · Login. In demo mode, chips sign in as each system role.
class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _form = GlobalKey<FormState>();
  final _login = TextEditingController();
  final _password = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _login.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    final error = await ref.read(authControllerProvider.notifier).login(_login.text.trim(), _password.text);
    if (!mounted) return;
    setState(() {
      _busy = false;
      _error = switch (error) {
        null => null,
        ApiException(errorCode: 'ACCOUNT_LOCKED') => 'Too many attempts. Try again in 15 minutes.',
        final ApiException e => e.userMessage,
        _ => 'Could not sign in. Please try again.',
      };
    });
  }

  void _useDemo(String login) {
    _login.text = login;
    _password.text = MockAuthRepository.password;
    _submit();
  }

  @override
  Widget build(BuildContext context) {
    final demo = ref.watch(useMockProvider);
    return Scaffold(
      backgroundColor: AppColors.surface,
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Form(
                key: _form,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(children: [
                      Container(
                        width: 36,
                        height: 36,
                        decoration: BoxDecoration(color: AppColors.indigo, borderRadius: BorderRadius.circular(8)),
                        child: const Icon(Icons.bakery_dining, color: Colors.white, size: 22),
                      ),
                      const SizedBox(width: 10),
                      const Flexible(
                        child: Text('Smart Bakery AI',
                            overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
                      ),
                    ]),
                    const SizedBox(height: 28),
                    TextFormField(
                      key: const Key('login.id'),
                      controller: _login,
                      decoration: const InputDecoration(labelText: 'Email or phone'),
                      keyboardType: TextInputType.emailAddress,
                      autofillHints: const [AutofillHints.username],
                      textInputAction: TextInputAction.next,
                      validator: (v) => (v == null || v.trim().isEmpty) ? 'Enter your email or phone' : null,
                    ),
                    const SizedBox(height: 12),
                    TextFormField(
                      key: const Key('login.password'),
                      controller: _password,
                      decoration: const InputDecoration(labelText: 'Password'),
                      obscureText: true,
                      autofillHints: const [AutofillHints.password],
                      onFieldSubmitted: (_) => _submit(),
                      validator: (v) => (v == null || v.isEmpty) ? 'Enter your password' : null,
                    ),
                    if (_error != null) ...[
                      const SizedBox(height: 12),
                      Text(_error!, style: const TextStyle(color: AppColors.critical)),
                    ],
                    const SizedBox(height: 20),
                    FilledButton(
                      key: const Key('login.submit'),
                      onPressed: _busy ? null : _submit,
                      child: _busy
                          ? const SizedBox(width: 20, height: 20, child: CircularProgressIndicator(strokeWidth: 2))
                          : const Text('Sign in'),
                    ),
                    if (demo) ...[
                      const SizedBox(height: 28),
                      const Text('Demo mode: sign in as', style: TextStyle(color: AppColors.muted)),
                      const SizedBox(height: 8),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          for (final MapEntry(key: login, value: (name, _)) in MockAuthRepository.demoUsers.entries)
                            ActionChip(
                              key: Key('demo.$login'),
                              label: Text(name),
                              onPressed: _busy ? null : () => _useDemo(login),
                            ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      const Text(
                        'Each demo user gets that role\'s default permissions from docs/rbac/permissions.yaml.',
                        style: TextStyle(fontSize: 12, color: AppColors.muted),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
