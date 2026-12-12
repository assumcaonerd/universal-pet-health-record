import { Api } from '../src/core/api';
import { Chart, Access, openGrant } from '../src/core/model';
import { report } from '../src/core/export';
import { revalidate, writeClinical, WriteOrder } from '../src/core/professional';
const chip = '000222222222222';
const chart: Chart = {
  name: '<script>alert(1)</script>',
  id: 'patient',
  species: 'DOG',
  microchip: chip,
  medicalRecords: [],
  prescriptions: [],
  allergies: [{ id: 'a', active: true, allergen: 'A & B', severity: 'LIFE_THREATENING' }],
  vaccinations: [],
  attachments: [],
};
const scope: Access = {
  token: 'V'.repeat(43),
  grant: { id: 'grant', level: 'WRITE', expiresAt: '2099-01-01', uses: 0, maxUses: 2 },
  pet: chart,
};
test('conferência envia código e microchip somente no corpo', async () => {
  const post = jest.fn().mockResolvedValue({ pet: chart, grant: scope.grant });
  const api = { post } as unknown as Api;
  expect(await openGrant(api, scope.token, chip)).toEqual(scope);
  expect(post).toHaveBeenCalledWith('/access-grants/resolve', {
    microchip: chip,
    accessToken: scope.token,
  });
  expect(() => openGrant(api, 'https://example.org/' + scope.token, chip)).toThrow();
  expect(() => openGrant(api, scope.token, '123')).toThrow();
  expect(post).toHaveBeenCalledTimes(1);
});
test('revalidação rejeita mudança de paciente ou escopo', async () => {
  const post = jest
    .fn()
    .mockResolvedValueOnce({ ...scope.grant, petId: 'other' })
    .mockResolvedValueOnce({ ...scope.grant, petId: chart.id, level: 'READ' });
  for (let i = 0; i < 2; i++)
    await expect(revalidate({ post } as unknown as Api, scope)).rejects.toThrow();
  expect(post).toHaveBeenCalledWith('/access-grants/status', { accessToken: scope.token });
});
test('READ e licença esgotada bloqueiam gravação antes da rede', async () => {
  const post = jest.fn();
  for (const grant of [
    { ...scope.grant, level: 'READ' as const },
    { ...scope.grant, uses: 2 },
  ]) {
    await expect(
      writeClinical(
        { post } as unknown as Api,
        { ...scope, grant },
        { action: 'vaccine', id: 'event', data: {} },
        'vet',
      ),
    ).rejects.toThrow();
  }
  expect(post).not.toHaveBeenCalled();
});
test('repetição usa o mesmo UUID e não cria outra linha ao receber duplicate', async () => {
  const post = jest
    .fn()
    .mockRejectedValueOnce(new Error('sem rede'))
    .mockResolvedValueOnce({ id: 'v', duplicate: true });
  const api = { post } as unknown as Api;
  const op: WriteOrder = {
    id: '22c86238-7cd1-4e4d-a414-55f971c85c36',
    action: 'vaccine',
    data: { vaccineName: 'Teste' },
  };
  await expect(writeClinical(api, scope, op, 'vet')).rejects.toThrow();
  const res = await writeClinical(api, scope, op, 'vet');
  expect(res.duplicate).toBe(true);
  expect(res.access.pet.vaccinations).toHaveLength(0);
  expect(post.mock.calls[0]).toEqual(post.mock.calls[1]);
  expect(post.mock.calls[0]).toEqual([
    '/pets/patient/vaccinations',
    { vaccineName: 'Teste', accessToken: scope.token, clientEventId: op.id },
  ]);
});
test('PDF escapa HTML, preserva o chip e exclui campos privados', () => {
  const extra = { ...chart, primaryOwnerId: 'internal-ref', accessToken: scope.token };
  const html = report(extra);
  expect(html).not.toMatch(/<script>|internal-ref/);
  expect(html).not.toContain(scope.token);
  expect(html).toContain(chip);
  expect(html).toContain('Risco de vida');
  expect(html).toContain('A &amp; B');
});
