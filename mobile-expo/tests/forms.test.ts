import { clinicalFields, examFields, grantFields, iso, petFields } from '../src/core/forms';
import { canWrite, validChip } from '../src/core/model';
const chip = '000000000000123';
test('microchip permanece string e mantém os zeros', () => {
  expect(petFields({ species: 'DOG', microchip: chip, name: 'Teste' }).microchip).toBe(chip);
  expect(validChip(chip)).toBe(true);
});
test.each(['00000000000012', '0000000000001234', '1e10', '00000000000012a', '00000 000000123'])(
  'chip inválido %s',
  (v) => expect(validChip(v)).toBe(false),
);
test('não inventa valores de sinais vitais e preserva o zero fornecido', () => {
  expect(examFields({ temperatureC: '38,1', heartRateBpm: '0', weightKg: '' })).toEqual({
    temperatureC: 38.1,
    heartRateBpm: 0,
  });
  expect(() => examFields({ weightKg: '0' })).toThrow();
  expect(() => examFields({ heartRateBpm: '10.5' })).toThrow();
});
test('datas inválidas, vacina com retorno anterior e intervalo sem início', () => {
  expect(() => iso('31/04/2026')).toThrow();
  expect(iso('29/02/2024', false, true)).toBe('2024-02-29T00:00:00.000Z');
  expect(() =>
    clinicalFields('vaccine', {
      vaccineName: 'Teste',
      dateAdministered: '03/01/2026',
      nextDueDate: '02/01/2026',
    }),
  ).toThrow();
  expect(() => clinicalFields('rx', { intervalMinutes: '60' })).toThrow('início');
});
test('permissões limitadas e escopo somente leitura', () => {
  expect(() => grantFields({ level: 'WRITE', minutes: '61', uses: '20' })).toThrow();
  expect(() => grantFields({ level: 'READ', minutes: '60', uses: '0' })).toThrow();
  const g = { id: 'abc', level: 'WRITE' as const, uses: 0, maxUses: 1, expiresAt: '2099-01-01' };
  expect(canWrite(g)).toBe(true);
  expect(canWrite({ ...g, level: 'READ' })).toBe(false);
  expect(canWrite({ ...g, uses: 1 })).toBe(false);
  expect(canWrite({ ...g, expiresAt: '2020-01-01' })).toBe(false);
});
