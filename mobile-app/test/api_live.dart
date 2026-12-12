import 'dart:io';
import 'dart:math';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:universal_pet_health_record/core/api_client.dart';
import 'package:universal_pet_health_record/core/session_store.dart';
import 'package:universal_pet_health_record/services/auth_service.dart';
import 'package:universal_pet_health_record/services/professional_access.dart';
import 'package:uuid/uuid.dart';

// Run only against the disposable fixture created by backend/test/mobile-live.sh.
void main() {
  test('Flutter, HTTP e PostgreSQL confirmam abertura, gravações e retificação',
      () async {
    const base = 'http://127.0.0.1:3301/api';
    final env = Platform.environment;
    expect(env['NODE_ENV'], 'test');
    expect(env['UPHR_TEST_VET'], isNotEmpty);
    FlutterSecureStorage.setMockInitialValues({});
    final owner = ApiClient(baseUrl: base, sessionStore: SessionStore());
    final vet = ApiClient(baseUrl: base, sessionStore: SessionStore());
    addTearDown(owner.close);
    addTearDown(vet.close);
    String id() => const Uuid().v4();
    final email = '${id()}@example.org', password = 'T3!${id()}';
    final auth = AuthService(owner, owner.sessionStore);
    await auth.register(
        name: 'Teste de integração', email: email, password: password);
    final verification = await owner
        .post('/account/email-verification/request', {}, authenticated: true);
    await owner.post('/account/email-verification/confirm',
        {'token': verification['developmentToken']});
    final chip =
        '00${List.generate(13, (_) => Random.secure().nextInt(10)).join()}';
    final pet = await owner.post(
        '/pets', {'species': 'CAT', 'name': 'Sintético', 'microchip': chip},
        authenticated: true);
    final petId = pet['id'];
    final grant = await owner.post(
        '/access-grants/pets/$petId', {'level': 'WRITE', 'maxUses': 4},
        authenticated: true);
    await AuthService(vet, vet.sessionStore)
        .login(email: env['UPHR_TEST_VET']!, password: env['UPHR_TEST_PASS']!);
    final access =
        await ProfessionalAccess.open(vet, grant['token'] as String, chip);
    expect(access.pet.id, petId);
    expect(access.remaining, 4);
    final at = DateTime.now()
        .toUtc()
        .subtract(const Duration(hours: 1))
        .toIso8601String();
    final record = {
      'clientEventId': id(),
      'type': 'Consulta',
      'weightKg': 4.5,
      'occurredAt': at
    };
    expect(await access.save('medical-records', record), isTrue);
    expect(await access.save('medical-records', record), isFalse);
    await access.check();
    expect(access.remaining, 3);
    final first = access.records.single;
    await access.save(
        'medical-records',
        {
          'clientEventId': id(),
          'weightKg': 4.25,
          'reason': 'Transcrição',
          'expectedVersion': 1
        },
        amend: first);
    expect(access.records.single.currentVersion, 2);
    await access.save('vaccinations', {
      'clientEventId': id(),
      'vaccineName': 'Teste',
      'dateAdministered': at
    });
    await access.save('prescriptions', {
      'clientEventId': id(),
      'medication': 'Exemplo sintético',
      'frequency': 'Teste',
      'dosage': 'Teste',
      'administrationRoute': 'Via de teste',
      'medicalRecordId': first.id
    });
    expect(access.canWrite, isFalse);
    await auth.login(email: email, password: password);
    final confirmed =
        (await owner.getList('/pets/$petId/medical-records')).single;
    expect(confirmed['weightKg'], 4.25);
    expect(confirmed['versions'], hasLength(2));
    expect(
        (await owner.getList('/pets/$petId/prescriptions'))
            .single['administrationRoute'],
        'Via de teste');
    expect((await owner.getList('/pets/$petId/vaccinations')), hasLength(1));
  }, timeout: const Timeout(Duration(minutes: 1)));
}
