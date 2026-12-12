import 'package:flutter/foundation.dart';
import 'package:url_launcher/url_launcher.dart';
import '../core/api_client.dart';
import '../core/api_config.dart';
import '../models/pet.dart';
import '../models/clinical_models.dart';

abstract interface class MicrochipReader {
  Future<String> readIdentifier();
}

bool validChip(String input) => RegExp(r'^[0-9]{15}$').hasMatch(input);
bool validGrant(String input) => RegExp(r'^[A-Za-z0-9_-]{43}$').hasMatch(input);
typedef Data = Map<String, dynamic>;

class ProfessionalAccess {
  ProfessionalAccess._(this.api, this._token, this.data, this.organizations,
      this.expiresAt, this.level, this.remaining);
  final ApiClient api;
  final String _token;
  final Data data;
  final List<Data> organizations;
  final DateTime expiresAt;
  final String level;
  int remaining;
  final ended = ValueNotifier<bool>(false);
  late final Pet pet = Pet.fromJson(data);
  bool get canWrite =>
      !ended.value &&
      level == 'WRITE' &&
      remaining > 0 &&
      expiresAt.isAfter(DateTime.now());
  List<Data> rows(String key) => List<Data>.from(data[key] as List);
  List<MedicalRecord> get records =>
      rows('medicalRecords').map(MedicalRecord.fromJson).toList();

  static Future<ProfessionalAccess> open(
      ApiClient api, String token, String chip) async {
    if (!validGrant(token) || chip.isNotEmpty && !validChip(chip)) {
      throw ApiException(400, 'Código ou microchip inválido.');
    }
    final json = await api.post('/access-grants/resolve',
        {'accessToken': token, if (chip.isNotEmpty) 'microchip': chip},
        authenticated: true);
    final grant = json['grant'] as Data;
    return ProfessionalAccess._(
        api,
        token,
        json['pet'] as Data,
        List<Data>.from(json['organizations'] as List),
        DateTime.parse(grant['expiresAt'] as String),
        grant['level'] as String,
        (grant['maxUses'] as int) - (grant['uses'] as int));
  }

  Future<void> check() async {
    if (!expiresAt.isAfter(DateTime.now())) throw ApiException(403);
    final status = await api.post(
        '/access-grants/status', {'accessToken': _token},
        authenticated: true);
    if (status['petId'] != pet.id || status['level'] != level) {
      throw ApiException(403);
    }
    remaining = (status['maxUses'] as int) - (status['uses'] as int);
  }

  Future<void> download(String id) async {
    final response = await api.post(
        '/access-grants/attachments/$id', {'accessToken': _token},
        authenticated: true);
    final uri = Uri.parse(response['downloadUrl'] as String);
    if (!ApiConfig.allowed(uri) ||
        !await launchUrl(uri, mode: LaunchMode.externalApplication)) {
      throw ApiException(0, 'Falha ao abrir o exame.');
    }
  }

  Future<bool> save(String kind, Data fields, {MedicalRecord? amend}) async {
    if (!canWrite) throw ApiException(403);
    final payload = {...fields, 'accessToken': _token};
    final result = amend == null
        ? await api.post('/pets/${pet.id}/$kind', payload, authenticated: true)
        : await api.patch('/medical-records/${amend.id}/amend', payload);
    if (result['id'] is! String) {
      throw ApiException(-1, 'Confirmação incompleta. Confira o histórico.');
    }
    if (result['duplicate'] == true) return false;
    remaining--;
    if (amend != null) {
      final row = rows('medicalRecords').firstWhere((e) => e['id'] == amend.id);
      row.addAll(examValues(result));
      row['currentVersion'] = result['version'];
      (row['versions'] as List).add(result);
    } else {
      (data[kind == 'medical-records' ? 'medicalRecords' : kind] as List)
          .insert(0, result);
    }
    return true;
  }
}
