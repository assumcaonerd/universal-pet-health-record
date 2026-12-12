import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:universal_pet_health_record/core/api_client.dart';
import 'package:universal_pet_health_record/core/api_config.dart';
import 'package:universal_pet_health_record/core/offline_store.dart';
import 'package:universal_pet_health_record/core/session_store.dart';
import 'package:universal_pet_health_record/models/clinical_models.dart';
import 'package:universal_pet_health_record/models/care_reminder.dart';
import 'package:universal_pet_health_record/models/pet.dart';
import 'package:universal_pet_health_record/screens/clinical_form.dart';
import 'package:universal_pet_health_record/screens/prescription_form_screen.dart';
import 'package:universal_pet_health_record/services/notification_service.dart';
import 'package:universal_pet_health_record/services/offline_sync_service.dart';
import 'package:universal_pet_health_record/services/pdf_export_service.dart';
import 'package:universal_pet_health_record/services/professional_access.dart';
import 'package:universal_pet_health_record/services/reminder_service.dart';

Data session(String id, {String jwt = 'old'}) => {
      'user': {'id': id, 'name': 'Teste'},
      'accessToken': jwt,
      'refreshToken': 'rotate',
      'refreshExpiresAt':
          DateTime.now().add(const Duration(days: 1)).toIso8601String()
    };
const pet = Pet(
    id: 'p',
    name: 'Cão Teste',
    species: 'DOG',
    microchip: '000012345678912',
    breed: 'Raça sintética');
final date = DateTime.utc(2026, 10, 1, 15);
ClinicalSnapshot snapshot(
        {List<MedicalRecord> records = const [],
        List<Prescription> rx = const []}) =>
    ClinicalSnapshot(
        petId: 'p',
        savedAt: date,
        vaccinations: [
          {
            'nextDueDate': date.add(const Duration(days: 3)).toIso8601String(),
            'vaccineName': 'Imunização'
          }
        ],
        prescriptions: rx,
        allergies: [
          Allergy(
              id: 'a',
              allergen: 'Exemplo sintético',
              severity: 'SEVERE',
              active: true,
              createdAt: date)
        ],
        records: records);

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late SessionStore store;
  setUp(() async {
    FlutterSecureStorage.setMockInitialValues({});
    store = SessionStore();
    await store.accept(session('a'));
  });
  ApiClient client(Future<http.Response> Function(http.Request) f,
          {Future<void> Function()? expired,
          Duration timeout = const Duration(seconds: 2)}) =>
      ApiClient(
          baseUrl: 'https://example.org/api/',
          sessionStore: store,
          client: MockClient(f),
          onExpired: expired,
          timeout: timeout);
  test('normaliza o prefixo e exige HTTPS externo em produção', () {
    expect(ApiConfig.normalize('https://example.org/sub/api/api/'),
        'https://example.org/sub/api');
    for (final address in [
      'http://10.0.2.2:3000/api',
      'https://localhost',
      'https://127.0.0.1',
      'https://user:pass@example.org',
      'http://example.org',
      'https://example.org?secret=1'
    ]) {
      expect(() => ApiConfig.normalize(address, debug: false),
          throwsFormatException);
    }
    expect(ApiConfig.normalize('http://10.0.2.2:3000'),
        'http://10.0.2.2:3000/api');
  });
  test('dois 401 compartilham uma renovação e repetem apenas uma vez',
      () async {
    var refresh = 0, requests = 0;
    final api = client((r) async {
      if (r.url.path == '/api/auth/refresh') {
        refresh++;
        await Future<void>.delayed(const Duration(milliseconds: 15));
        expect(r.headers['Authorization'], isNull);
        return http.Response(jsonEncode(session('a', jwt: 'new')), 201);
      }
      requests++;
      return r.headers['Authorization'] == 'Bearer new'
          ? http.Response('[]', 200)
          : http.Response('', 401);
    });
    await Future.wait([api.getList('/pets'), api.getList('/pets')]);
    expect(refresh, 1);
    expect(requests, 4);
  });
  test('renovação recusada encerra a sessão sem loop', () async {
    var count = 0;
    final api = client((_) async {
      count++;
      return http.Response('secret', 401);
    }, expired: store.clear);
    await expectLater(api.getList('/pets'), throwsA(isA<ApiException>()));
    expect(count, 2);
    expect(await store.accessToken, isNull);
  });
  test('logout durante renovação não restaura credenciais', () async {
    final ready = Completer<void>(), answer = Completer<http.Response>();
    final api = client((r) async {
      if (r.url.path.endsWith('refresh')) {
        ready.complete();
        return answer.future;
      }
      return http.Response('', 401);
    });
    final future =
        expectLater(api.getList('/pets'), throwsA(isA<ApiException>()));
    await ready.future;
    await store.clear();
    answer.complete(http.Response(jsonEncode(session('a', jwt: 'new')), 200));
    await future;
    expect(await SessionStore().restore(), isFalse);
  });
  test('erros HTTP, JSON inválido e timeout não propagam dados privados',
      () async {
    for (final code in [400, 401, 403, 404, 409, 422, 429, 500, 200]) {
      final api = client((_) async => http.Response('segredo', code));
      await expectLater(
          api.getList('/pets'),
          throwsA(isA<ApiException>().having(
              (e) => e.message, 'message', isNot(contains('segredo')))));
    }
    final api = client((_) => Completer<http.Response>().future,
        timeout: const Duration(milliseconds: 10));
    await expectLater(
        api.getList('/pets'),
        throwsA(
            isA<ApiException>().having((e) => e.transient, 'rede', isTrue)));
  });
  test('chip, QR opaco e token JWT são distintos', () {
    expect(validChip('000012345678912'), isTrue);
    expect(validChip('00001234567891X'), isFalse);
    expect(validGrant('a' * 43), isTrue);
    expect(validGrant('https://example.org/q'), isFalse);
    expect(validGrant('a.b.c'), isFalse);
  });
  test('cache, fila e rascunhos são restritos à conta original', () async {
    final a = OfflineStore();
    await a.savePets([pet]);
    await a.saveClinicalSnapshot(snapshot());
    await a.putDraft('p', 'record', {'note': 'rascunho'});
    await OfflineSyncService(client((_) async => http.Response('', 503)), a)
        .queuePetUpdate(pet, {'name': 'Editado'});
    await store.clear();
    expect(a.active, isFalse);
    await store.accept(session('b'));
    final b = OfflineStore();
    expect(await b.queue(), isEmpty);
    expect(await b.loadPets(), isEmpty);
    expect(await b.draft('p', 'record'), isNull);
    expect(await b.loadClinicalSnapshot('p'), isNull);
    await expectLater(a.loadPets(), throwsStateError);
    await store.clear();
    await store.accept(session('a'));
    expect((await OfflineStore().draft('p', 'record'))!['note'], 'rascunho');
  });
  test(
      'queda e recuperação preservam a mesma operação e removem apenas depois da confirmação',
      () async {
    final offline = OfflineStore();
    var available = false;
    final keys = <String>[];
    final api = client((req) async {
      keys.add(jsonDecode(req.body)['clientEventId'] as String);
      if (!available) throw const SocketException('offline');
      return http.Response('{"accepted":true}', 201);
    });
    final sync = OfflineSyncService(api, offline);
    await sync.queuePetUpdate(pet, {'name': 'Alterado'});
    expect((await sync.flush()).remaining, 1);
    available = true;
    expect((await sync.flush()).remaining, 0);
    expect(keys.first, keys.last);
  });
  test('sem valores humanos automáticos, números, limites e datas coerentes',
      () {
    expect(validateClinicalField('weightKg', '1,25'), isNull);
    expect(validateClinicalField('temperatureC', 'NaN'), isNotNull);
    expect(validateClinicalField('heartRateBpm', '10.1'), isNotNull);
    expect(validateClinicalField('intervalMinutes', '14'), isNotNull);
    expect(validateClinicalField('medication', '  '), isNotNull);
    expect(
        validateClinicalDates('vaccinations',
            {'dateAdministered': '2026-01-02', 'nextDueDate': '2025-01-01'}),
        isNotNull);
    expect(validateClinicalDates('prescriptions', {'intervalMinutes': 120}),
        isNotNull);
  });
  test('o lembrete da dose não é antecipado e não extrapola o término',
      () async {
    Prescription rx(String id, DateTime? end) => Prescription(
        id: id,
        medication: 'Sintético',
        dosage: 'teste',
        frequency: 'teste',
        startsAt: date.subtract(const Duration(days: 365)),
        endsAt: end,
        intervalMinutes: 60,
        prescribedAt: date);
    final offline = OfflineStore();
    await offline.saveClinicalSnapshot(snapshot(rx: [
      rx('periodic', date.add(const Duration(hours: 2))),
      rx('unknown', null)
    ]));
    final list = await ReminderService(offline).upcoming([pet], now: date);
    final meds = list
        .where((r) =>
            r.kind == CareReminderKind.medication && r.dueAt.isAfter(date))
        .toList();
    expect(meds.length, 2);
    expect(meds.first.sourceId, 'periodic');
    expect(alertTime(meds.first, const NotificationPreferences(), date, null),
        meds.first.dueAt);
    expect(alertTime(list.last, const NotificationPreferences(), date, null),
        date.add(const Duration(days: 2)));
  });
  test('atualiza e cancela lembretes sem substituir o histórico offline',
      () async {
    final cache = OfflineStore();
    await cache.saveClinicalSnapshot(snapshot());
    final before = await ReminderService(cache).upcoming([pet], now: date);
    expect(before, hasLength(1));
    await cache.saveSchedules([
      {'id': 'p', 'vaccinations': [], 'prescriptions': [], 'medicalRecords': []}
    ]);
    expect(await ReminderService(cache).upcoming([pet], now: date), isEmpty);
    expect((await cache.loadClinicalSnapshot('p'))!.vaccinations, hasLength(1));
  });
  test('logout concorrente com rotação não restaura a conta', () async {
    final pending = store.accept(session('a', jwt: 'renewed'), rotate: true);
    await Future.wait([pending, store.clear()]);
    expect(store.userId, isNull);
    expect(await SessionStore().restore(), isFalse);
    await store.accept(session('b'));
    final restored = SessionStore();
    expect(await restored.restore(), isTrue);
    expect(restored.userId, 'b');
  });
  test('PDF local A4 multipágina preserva texto clínico e exclui credenciais',
      () async {
    final row = MedicalRecord.fromJson({
      'id': 'r',
      'type': 'Atendimento',
      'diagnosis': 'Avaliação clínica',
      'weightKg': 2.4,
      'anamnesis': 'Órgãos e funções. ' * 389,
      'occurredAt': date.toIso8601String(),
      'notes': 'https://private.example.com/a'
    });
    final copy = snapshot(records: [row, row, row]);
    final bytes =
        await PdfExportService().generate(pet, copy, offline: true, at: date);
    expect(ascii.decode(bytes.take(4).toList()), '%PDF');
    expect(RegExp(r'/Type\s*/Page\b').allMatches(latin1.decode(bytes)).length,
        greaterThan(1));
    expect(PdfExportService.clean('https://private.example.com/a'),
        isNot(contains('example')));
    if (Platform.environment['UPHR_TEST_PDF'] != null) {
      await File(Platform.environment['UPHR_TEST_PDF']!).writeAsBytes(bytes);
    }
  });
  testWidgets(
      'formulário de prescrição em tela estreita não cria dose automaticamente',
      (tester) async {
    tester.view.physicalSize = const Size(360, 720);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final token = 'a' * 43;
    final grant = {
      'maxUses': 1,
      'uses': 0,
      'level': 'WRITE',
      'expiresAt':
          DateTime.now().add(const Duration(minutes: 5)).toIso8601String()
    };
    final api = client((r) async {
      expect(r.headers['Authorization'], 'Bearer old');
      expect(jsonDecode(r.body)['accessToken'], token);
      return http.Response(
          jsonEncode(r.url.path.endsWith('resolve')
              ? {
                  'pet': {...pet.toJson(), 'medicalRecords': []},
                  'grant': grant,
                  'organizations': []
                }
              : {...grant, 'petId': 'p'}),
          201,
          headers: {'content-type': 'application/json; charset=utf-8'});
    });
    final access = await ProfessionalAccess.open(api, token, '');
    await tester
        .pumpWidget(MaterialApp(home: PrescriptionFormScreen(access: access)));
    await tester.pumpAndSettle();
    expect(find.text('Nova prescrição'), findsOneWidget);
    expect(find.byType(TextFormField), findsWidgets);
    for (final input
        in tester.widgetList<EditableText>(find.byType(EditableText))) {
      expect(input.controller.text, isEmpty);
    }
    access.ended.value = true;
    await tester.pumpAndSettle();
    expect(find.byType(TextFormField), findsNothing);
    expect(find.textContaining('Acesso encerrado'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}
