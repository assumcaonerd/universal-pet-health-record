import 'dart:convert';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'offline_store.dart';

class SessionStore {
  SessionStore([FlutterSecureStorage? storage])
      : _storage = storage ?? const FlutterSecureStorage();
  final FlutterSecureStorage _storage;
  static const _key = 'account_session_v2';
  Map<String, dynamic>? _session;
  int generation = 0;
  Future<void> _writes = Future.value();
  Future<void> _enqueue(Future<void> Function() operation) {
    final result = _writes.then((_) => operation());
    _writes = result.catchError((Object _) {});
    return result;
  }

  Future<String?> get accessToken async => _session?['accessToken'] as String?;
  Future<String?> get refreshToken async =>
      _session?['refreshToken'] as String?;
  String? get userId => _session?['user']?['id'] as String?;
  String get name => _session?['user']?['name'] as String? ?? '';

  Future<bool> restore() async {
    final epoch = generation;
    await _writes;
    final raw = await _storage.read(key: _key);
    if (raw == null) return false;
    try {
      final data = jsonDecode(raw) as Map<String, dynamic>;
      if (epoch != generation || !valid(data)) return false;
      _session = data;
      OfflineStore.activate(userId!);
      return true;
    } on Object {
      return false;
    }
  }

  bool valid(Map<String, dynamic> data) {
    final user = data['user'];
    final until = DateTime.tryParse(data['refreshExpiresAt']?.toString() ?? '');
    return user is Map &&
        user['id'] is String &&
        (user['id'] as String).isNotEmpty &&
        data['accessToken'] is String &&
        data['refreshToken'] is String &&
        until != null &&
        until.isAfter(DateTime.now());
  }

  Future<void> accept(Map<String, dynamic> data, {bool rotate = false}) async {
    if (!valid(data) || (rotate && data['user']['id'] != userId)) {
      throw const FormatException();
    }
    if (!rotate) generation++;
    final epoch = generation;
    await _enqueue(() => _storage.write(key: _key, value: jsonEncode(data)));
    if (epoch != generation) return;
    _session = data;
    OfflineStore.activate(userId!);
  }

  Future<void> clear() async {
    generation++;
    _session = null;
    OfflineStore.deactivate();
    await _enqueue(() async {
      await Future.wait([
        for (final key in [_key, 'access_token', 'refresh_token', 'session_id'])
          _storage.delete(key: key)
      ]);
    });
  }
}
