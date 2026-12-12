import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request = require('supertest');
import { randomUUID, randomInt } from 'crypto';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';
import { StorageService } from '../src/storage/storage.service';

jest.setTimeout(30000);
describe('Clinical HTTP + PostgreSQL', () => {
  let app: INestApplication, db: PrismaService, owner: any, vet: any, other: any, pet: string;
  const chip = '000' + randomInt(100000000000, 999999999999).toString();
  const visit = {
    type: 'Consulta',
    occurredAt: '2026-11-04T15:30:00Z',
    weightKg: 8.25,
    temperatureC: 38.1,
    heartRateBpm: 90,
    respiratoryRatePerMin: 21,
    chiefComplaint: 'Observação',
    anamnesis: 'História',
    physicalExam: 'Exame',
    suspectedDiagnosis: 'Hipótese',
    clinicalPlan: 'Conduta',
  };
  const vaccine = { vaccineName: 'Teste', dateAdministered: visit.occurredAt };
  const http = () => request(app.getHttpServer());
  const post = (path: string, user: any, body: object) =>
    http()
      .post('/api/' + path)
      .auth(user.accessToken, { type: 'bearer' })
      .send(body);
  const get = (path: string, user: any) =>
    http()
      .get('/api/' + path)
      .auth(user.accessToken, { type: 'bearer' });
  const grant = async (level = 'WRITE', maxUses = 1) =>
    (await post('access-grants/pets/' + pet, owner, { level, maxUses }).expect(201)).body;
  const open = (g: any, who = vet, microchip = chip) =>
    post('access-grants/resolve', who, { accessToken: g.token, microchip });
  const save = (g: any, data: object = visit, path = 'medical-records', id = pet) =>
    post('pets/' + id + '/' + path, vet, { clientEventId: randomUUID(), ...data, accessToken: g.token });
  const uses = async (g: any) => (await db.accessGrant.findUniqueOrThrow({ where: { id: g.grant.id } })).uses;
  async function register(name: string) {
    const res = await http()
      .post('/api/auth/register')
      .send({ email: randomUUID() + '@example.org', name, password: 'Synthetic!' + randomUUID() + 'A9' })
      .expect(201);
    await db.user.update({ where: { id: res.body.user.id }, data: { emailVerifiedAt: new Date() } });
    return res.body;
  }
  beforeAll(async () => {
    const url = new URL(process.env.DATABASE_URL!);
    if (
      process.env.NODE_ENV !== 'test' ||
      url.pathname !== '/uph_test' ||
      !['localhost', '127.0.0.1'].includes(url.hostname) ||
      url.search
    )
      throw Error('Local uph_test required');
    const ref = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = ref.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true, forbidNonWhitelisted: true }));
    await app.init();
    db = app.get(PrismaService);
    owner = await register('Responsável');
    vet = await register('Profissional');
    other = await register('Pendente');
    await db.professionalProfile.create({
      data: {
        userId: vet.user.id,
        licenseNumber: randomUUID(),
        licenseState: 'ES',
        verificationStatus: 'VERIFIED',
      },
    });
    pet = (await post('pets', owner, { name: 'Sintético', species: 'CAT', microchip: chip }).expect(201)).body
      .id;
  });
  afterAll(async () => {
    await app?.close();
  });
  it('preserva zeros do chip e restringe o cadastro ao dono', async () => {
    expect((await get('pets/' + pet, owner).expect(200)).body.microchip).toBe(chip);
    await post('pets', owner, { name: 'Teste', species: 'CAT', microchip: '12' }).expect(400);
    await get('pets/' + pet, other).expect(403);
    await get('pets/' + pet + '/medical-records', vet).expect(403);
  });
  it('rejeita profissional sem verificação e chip divergente sem gastar', async () => {
    const g = await grant();
    await open(g, other).expect(403);
    await open(g, vet, '000000000000000').expect(403);
    await open(g, vet, '0').expect(400);
    await save(g, visit, 'medical-records', randomUUID()).expect(403);
    expect(await uses(g)).toBe(0);
  });
  it('READ entrega uma única consulta sem proprietário ou hash e não escreve', async () => {
    const g = await grant('READ');
    const { body } = await open(g).expect(201);
    expect(body.pet.primaryOwnerId).toBeUndefined();
    expect(body.grant.tokenHash).toBeUndefined();
    await open(g).expect(403);
    await save(g).expect(403);
    expect(await uses(g)).toBe(1);
  });
  it('mantém a consulta READ já aberta revogável depois do último uso', async () => {
    const g = await grant('READ');
    await open(g).expect(201);
    const list = await get('access-grants/pets/' + pet, owner).expect(200);
    expect(list.body.map((x: any) => x.id)).toContain(g.grant.id);
    await http().delete('/api/access-grants/' + g.grant.id)
      .auth(owner.accessToken, { type: 'bearer' }).expect(200);
    await post('access-grants/status', vet, { accessToken: g.token }).expect(403);
  });
  it('atualiza fontes de lembretes apenas do dono, sem observações clínicas', async () => {
    const g = await grant();
    const nextDueDate = new Date(Date.now() + 86400000).toISOString();
    await save(g, { ...vaccine, nextDueDate }, 'vaccinations').expect(201);
    const list = await get('pets/reminder-sources', owner).expect(200);
    expect(list.body[0].vaccinations[0].nextDueDate).toBe(nextDueDate);
    expect(list.body[0].primaryOwnerId).toBeUndefined();
    expect((await get('pets/reminder-sources', vet).expect(200)).body).toEqual([]);
  });
  it('WRITE unitário abre uma vez e permite uma única gravação idempotente', async () => {
    const g = await grant();
    await open(g).expect(201);
    await open(g).expect(403);
    expect(await uses(g)).toBe(0);
    const data = { ...visit, clientEventId: randomUUID() };
    const r = await save(g, data).expect(201);
    expect(r.body.versions[0]).toMatchObject({ weightKg: 8.25, chiefComplaint: visit.chiefComplaint });
    expect((await save(g, data).expect(201)).body).toEqual({ id: r.body.id, duplicate: true });
    await save(g, { ...data, type: 'Outro' }).expect(409);
    await save(g).expect(403);
    expect(await uses(g)).toBe(1);
  });
  it('concorre em PostgreSQL sem exceder o limite', async () => {
    const g = await grant();
    const replies = await Promise.all([save(g, vaccine, 'vaccinations'), save(g, vaccine, 'vaccinations')]);
    expect(replies.map((r) => r.status).sort()).toEqual([201, 403]);
    expect(await uses(g)).toBe(1);
  });
  it('reenvios simultâneos com o mesmo UUID gravam apenas uma vez', async () => {
    const g = await grant(),
      data = { ...visit, clientEventId: randomUUID() };
    const replies = await Promise.all([save(g, data).expect(201), save(g, data).expect(201)]);
    expect(replies[0].body.id).toBe(replies[1].body.id);
    expect(await uses(g)).toBe(1);
  });
  it('reverte autorização, versão e gravação se a operação falhar', async () => {
    const g = await grant();
    const before = await db.medicalRecord.count({ where: { petId: pet } });
    const { clinicalWrite } = await import('../src/access-grants/clinical-access');
    await expect(
      clinicalWrite(
        db,
        vet.user.id,
        pet,
        'Probe',
        { accessToken: g.token, clientEventId: randomUUID() },
        async (tx) => {
          await tx.medicalRecord.create({
            data: { petId: pet, type: 'Teste', occurredAt: new Date(), veterinarianId: vet.user.id },
          });
          throw Error('rollback');
        },
      ),
    ).rejects.toThrow('rollback');
    expect(await db.medicalRecord.count({ where: { petId: pet } })).toBe(before);
    expect(await uses(g)).toBe(0);
    await save(g).expect(201);
  });
  it('rejeita autorização expirada ou revogada e lista apenas as ativas', async () => {
    const g = await grant(),
      expired = await grant();
    await db.accessGrant.update({ where: { id: expired.grant.id }, data: { expiresAt: new Date(0) } });
    await open(expired).expect(403);
    await save(expired).expect(403);
    await open(g).expect(201);
    await http()
      .delete('/api/access-grants/' + g.grant.id)
      .auth(owner.accessToken, { type: 'bearer' })
      .expect(200);
    await post('access-grants/status', vet, { accessToken: g.token }).expect(403);
    await save(g).expect(403);
    const { body } = await get('access-grants/pets/' + pet, owner).expect(200);
    expect(body.map((x: any) => x.id)).not.toContain(g.grant.id);
  });
  it('preserva versões e rejeita emenda sem versão atual', async () => {
    const g = await grant('WRITE', 3),
      r = await save(g).expect(201);
    const amend = () =>
      http()
        .patch('/api/medical-records/' + r.body.id + '/amend')
        .auth(vet.accessToken, { type: 'bearer' })
        .send({ accessToken: g.token, expectedVersion: 1, reason: 'Correção de transcrição', weightKg: 8.5 });
    await amend().expect(200);
    await amend().expect(409);
    const rows = await db.medicalRecordVersion.findMany({
      where: { medicalRecordId: r.body.id },
      orderBy: { version: 'asc' },
    });
    expect(rows.map((x) => x.weightKg)).toEqual([8.25, 8.5]);
    expect(await uses(g)).toBe(2);
  });
  it('valida datas, intervalo, vínculo com clínica e atendimento relacionado', async () => {
    const g = await grant();
    await save(g, { ...vaccine, nextDueDate: '2026-01-01' }, 'vaccinations').expect(400);
    await save(g, { ...visit, organizationId: randomUUID() }).expect(403);
    const rx = { medication: 'Teste', dosage: 'sintético', frequency: 'teste' };
    await save(g, { ...rx, intervalMinutes: 60 }, 'prescriptions').expect(400);
    await save(g, { ...rx, medicalRecordId: randomUUID() }, 'prescriptions').expect(404);
    expect(await uses(g)).toBe(0);
  });
  it('integra prescrição com via e adesão e permite alergia do dono', async () => {
    const g = await grant();
    const rx = await save(
      g,
      {
        medication: 'Sintético',
        dosage: 'teste',
        frequency: 'teste',
        administrationRoute: 'Oral',
        startsAt: visit.occurredAt,
        intervalMinutes: 120,
      },
      'prescriptions',
    ).expect(201);
    expect(rx.body.administrationRoute).toBe('Oral');
    const path = 'pets/' + pet + '/prescriptions/' + rx.body.id + '/adherence';
    await post(path, owner, { status: 'TAKEN', scheduledAt: visit.occurredAt }).expect(201);
    expect((await get(path, owner)).body.taken).toBe(1);
    await post('pets/' + pet + '/allergies', owner, { allergen: 'Sintético' }).expect(201);
    expect((await get('pets/' + pet + '/allergies', owner)).body).toHaveLength(1);
  });
  it('registra anexo com armazenamento controlado e rejeita chave alheia', async () => {
    const storage = jest
      .spyOn(app.get(StorageService), 'verifyObject')
      .mockResolvedValue({ exists: true, hashMatches: true, sizeMatches: true, contentType: 'image/jpeg' });
    const data = {
      fileName: 'foto.jpg',
      storageKey: 'pets/' + pet + '/clinical/' + randomUUID(),
      mimeType: 'image/jpeg',
      sha256: 'e'.repeat(64),
      sizeBytes: 240,
      isPetPhoto: true,
    };
    await post('pets/' + pet + '/attachments/register', owner, {
      ...data,
      storageKey: 'pets/outro/clinical/1',
    }).expect(400);
    await post('pets/' + pet + '/attachments/register', owner, data).expect(201);
    await get('pets/' + pet + '/attachments', other).expect(403);
    storage.mockRestore();
  });
  it('isola duplicatas entre contas', async () => {
    const item = {
      clientEventId: randomUUID(),
      deviceId: 'device',
      entityType: 'ReminderState',
      entityId: randomUUID(),
      operation: 'SET',
      payload: { test: true },
    };
    await post('sync/push', owner, item).expect(201);
    await post('sync/push', other, item).expect(403);
  });
  it('renova uma única vez e bloqueia o JWT após logout', async () => {
    const auth = await register('Sessão');
    const result = await post('auth/refresh', auth, { refreshToken: auth.refreshToken }).expect(201);
    await post('auth/refresh', auth, { refreshToken: auth.refreshToken }).expect(401);
    await post('auth/logout', result.body, { refreshToken: result.body.refreshToken }).expect(201);
    await get('pets', result.body).expect(401);
  });
});
