import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:http/http.dart' as http;
import 'api_config.dart';
import 'session_store.dart';

class ApiClient {
  ApiClient(
      {required String baseUrl,
      required this.sessionStore,
      http.Client? client,
      this.onExpired,
      this.timeout = const Duration(seconds: 18)})
      : baseUrl = ApiConfig.normalize(baseUrl),
        _client = client ?? http.Client();

  final String baseUrl;
  final SessionStore sessionStore;
  final http.Client _client;
  final Duration timeout;
  final Future<void> Function()? onExpired;
  Future<void>? _refreshing;
  void close() => _client.close();

  Future<Map<String, dynamic>> post(String path, Map<String, dynamic> body,
          {bool authenticated = false}) =>
      _send('POST', path, body: body, auth: authenticated);
  Future<Map<String, dynamic>> patch(String path, Map<String, dynamic> body) =>
      _send('PATCH', path, body: body);
  Future<Map<String, dynamic>> delete(String path) => _send('DELETE', path);
  Future<List<dynamic>> getList(String path) => _send('GET', path);
  Future<Map<String, dynamic>> getObject(String path) => _send('GET', path);
  Future<Map<String, dynamic>?> optionalObject(String path) =>
      _send('GET', path);

  Future<http.Response> _request(String method, String path,
      Map<String, dynamic>? body, String? token) async {
    final request = http.Request(method, Uri.parse('$baseUrl$path'))
      ..followRedirects = false;
    request.headers['Content-Type'] = 'application/json';
    if (token != null) request.headers['Authorization'] = 'Bearer $token';
    if (body != null) request.bodyBytes = utf8.encode(jsonEncode(body));
    return http.Response.fromStream(await _client.send(request));
  }

  Future<void> _refresh(int generation) async {
    final refresh = await sessionStore.refreshToken;
    if (refresh == null) throw ApiException(401);
    final data = await post('/auth/refresh', {'refreshToken': refresh});
    if (sessionStore.generation != generation) throw ApiException(401);
    await sessionStore.accept(data, rotate: true);
  }

  Future<T> _send<T>(String method, String path,
      {Map<String, dynamic>? body, bool auth = true}) async {
    final generation = sessionStore.generation;
    try {
      final token = auth ? await sessionStore.accessToken : null;
      if (auth && token == null) throw ApiException(401);
      var response = await _request(method, path, body, token).timeout(timeout);
      if (auth &&
          response.statusCode == 401 &&
          generation == sessionStore.generation) {
        if (token == await sessionStore.accessToken) {
          await (_refreshing ??=
              _refresh(generation).whenComplete(() => _refreshing = null));
        }
        if (generation != sessionStore.generation) throw ApiException(401);
        response =
            await _request(method, path, body, await sessionStore.accessToken)
                .timeout(timeout);
      }
      if (auth && generation != sessionStore.generation) {
        throw ApiException(401);
      }
      final code = response.statusCode;
      if (code < 200 || code >= 300) {
        if (code == 401 && path == '/auth/login') {
          throw ApiException(401,
              'Confira o e-mail, a senha e o código de autenticação, se habilitado.');
        }
        throw ApiException(code);
      }
      final dynamic result = response.bodyBytes.isEmpty
          ? (null is T ? null : <String, dynamic>{})
          : jsonDecode(utf8.decode(response.bodyBytes));
      if (result is! T) throw const FormatException();
      return result;
    } on ApiException catch (e) {
      if (auth && e.statusCode == 401 && generation == sessionStore.generation) {
        await onExpired?.call();
      }
      rethrow;
    } on TimeoutException {
      throw ApiException(0,
          'O servidor demorou a responder. Confira a conexão e tente novamente.');
    } on HandshakeException {
      throw ApiException(
          -1, 'Falha na conexão segura. Confira o endereço do servidor.');
    } on http.ClientException {
      throw ApiException(0);
    } on IOException {
      throw ApiException(0);
    } on FormatException {
      throw ApiException(-1, 'Resposta inválida do servidor.');
    }
  }
}

class ApiException implements Exception {
  ApiException(this.statusCode, [String? detail])
      : message = detail ??
            (switch (statusCode) {
              0 => 'Sem conexão com o servidor.',
              400 || 422 => 'Confira os dados e as datas informadas.',
              401 => 'Sessão expirada. Entre novamente.',
              403 =>
                'Acesso negado. Verifique o perfil, a validade e os usos da autorização.',
              404 => 'Registro indisponível para esta conta.',
              409 =>
                'Conflito com um registro existente. Confira os dados antes de reenviar.',
              429 => 'Muitas solicitações. Aguarde um minuto.',
              >= 500 => 'Servidor indisponível. Tente novamente mais tarde.',
              _ => 'Não foi possível concluir a operação.',
            });
  final int statusCode;
  final String message;
  bool get transient => statusCode == 0 || statusCode >= 500;
  @override
  String toString() => message;
}
