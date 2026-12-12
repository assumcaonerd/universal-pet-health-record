import 'dart:async';
import '../core/api_client.dart';
import '../core/session_store.dart';

class AuthService {
  AuthService(this.api, this.sessionStore);

  final ApiClient api;
  final SessionStore sessionStore;

  Future<void> login({
    required String email,
    required String password,
    String? mfaCode,
    String? recoveryCode,
  }) async {
    final result = await api.post('/auth/login', {
      'email': email,
      'password': password,
      if (mfaCode != null && mfaCode.isNotEmpty) 'mfaCode': mfaCode,
      if (recoveryCode != null && recoveryCode.isNotEmpty)
        'recoveryCode': recoveryCode,
    });
    await sessionStore.accept(result);
  }

  Future<void> register(
      {required String name,
      required String email,
      required String password}) async {
    final result = await api.post('/auth/register', {
      'name': name,
      'email': email,
      'password': password,
    });
    await sessionStore.accept(result);
  }

  Future<void> logout() async {
    final refresh = await sessionStore.refreshToken;
    await sessionStore.clear();
    if (refresh != null) unawaited(_revoke(refresh));
  }

  Future<void> _revoke(String refresh) async {
    try {
      await api.post('/auth/logout', {'refreshToken': refresh});
    } catch (_) {
      // The local session is already closed, even when offline.
    }
  }
}
