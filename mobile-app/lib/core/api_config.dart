import 'dart:io';
import 'package:flutter/foundation.dart';

class ApiConfig {
  static String get baseUrl {
    const defined = String.fromEnvironment('API_BASE_URL');
    return normalize(defined.isNotEmpty
        ? defined
        : Platform.isIOS
            ? 'http://localhost:3000/api'
            : 'http://10.0.2.2:3000/api');
  }

  static String normalize(String value, {bool debug = kDebugMode}) {
    final uri = Uri.tryParse(value.trim());
    final host = uri?.host.replaceFirst(RegExp(r'\.+$'), '') ?? '';
    if (uri == null ||
        host.isEmpty ||
        (!debug &&
            (host.startsWith('127.') ||
                host.endsWith('.localhost') ||
                const {'localhost', '10.0.2.2', '::1', '0.0.0.0'}
                    .contains(host))) ||
        !allowed(uri, debug: debug) ||
        uri.hasQuery ||
        uri.hasFragment) {
      throw const FormatException(
          'Configure API_BASE_URL com um servidor HTTPS válido.');
    }
    final parts = uri.pathSegments.where((p) => p.isNotEmpty).toList();
    while (parts.isNotEmpty && parts.last == 'api') {
      parts.removeLast();
    }
    return uri.replace(pathSegments: [...parts, 'api']).toString();
  }

  static bool allowed(Uri uri, {bool debug = kDebugMode}) =>
      uri.hasAuthority &&
      uri.host.isNotEmpty &&
      uri.userInfo.isEmpty &&
      (uri.scheme == 'https' ||
          (debug &&
              uri.scheme == 'http' &&
              const {'10.0.2.2', '127.0.0.1', 'localhost'}.contains(uri.host)));
}
