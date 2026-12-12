import { exam, species, validChip, Visit } from './model';
export type Inputs = Record<string, string>;
export type Action = 'visit' | 'amend' | 'vaccine' | 'rx';
export function text(value: string | undefined, field: string, max: number, required = false) {
  const v = value?.trim() ?? '';
  if (!v && required) throw new Error('Preencha o campo ' + field + '.');
  if (v.length > max) throw new Error(field + ' admite até ' + max + ' caracteres.');
  return v || undefined;
}
export function integer(value: string, label: string, min: number, max: number) {
  if (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max)
    throw new Error(label + ' deve ser um número inteiro entre ' + min + ' e ' + max + '.');
  return Number(value);
}
export function iso(raw: string, clock = false, birth = false) {
  const pattern = clock
    ? /^(\d{2})\/(\d{2})\/(\d{4}) (\d{2}):(\d{2})$/
    : /^(\d{2})\/(\d{2})\/(\d{4})$/;
  const m = pattern.exec(raw.trim());
  const bad = new Error(
    clock
      ? 'Use uma data e hora válidas em DD/MM/AAAA HH:MM.'
      : 'Use uma data válida em DD/MM/AAAA.',
  );
  if (!m) throw bad;
  const [, day, month, year, hour = 12, min = 0] = m.map(Number);
  const d = new Date(year, month - 1, day, hour, min);
  if (
    d.getDate() !== day ||
    d.getMonth() !== month - 1 ||
    d.getFullYear() !== year ||
    d.getHours() !== hour ||
    d.getMinutes() !== min
  )
    throw bad;
  if (birth) {
    if (d.setHours(0, 0, 0, 0) > Date.now())
      throw new Error('O nascimento não pode estar no futuro.');
    return m[3] + '-' + m[2] + '-' + m[1] + 'T00:00:00.000Z';
  }
  return d.toISOString();
}
export function petFields(v: Inputs, editing = false) {
  if (!Object.hasOwn(species, v.species)) throw new Error('Escolha uma espécie.');
  const chip = v.microchip?.trim();
  if (chip && !validChip(chip)) throw new Error('O microchip deve ter exatamente 15 dígitos.');
  const empty = editing ? null : undefined;
  return {
    name: text(v.name, 'Nome', 200, true),
    species: v.species,
    breed: text(v.breed, 'Raça', 200) ?? empty,
    sex: text(v.sex, 'Sexo', 40) ?? empty,
    coat: text(v.coat, 'Pelagem', 120) ?? empty,
    chronicConditions: text(v.chronicConditions, 'Condições crônicas', 2000) ?? empty,
    microchip: chip || empty,
    birthDate: v.birthDate ? iso(v.birthDate, false, true) : undefined,
  };
}
export function grantFields(v: Inputs) {
  if (v.level !== 'READ' && v.level !== 'WRITE') throw new Error('Escolha a permissão.');
  return {
    level: v.level,
    expiresInMinutes: integer(v.minutes, 'Validade', 1, 60),
    maxUses: integer(v.uses, 'Limite de usos', 1, 20),
  };
}
export function examFields(v: Inputs) {
  const data: Record<string, string | number> = {};
  for (const key of Object.keys(exam) as (keyof typeof exam)[]) {
    const s = v[key]?.trim();
    if (!s) continue;
    if (key === 'weightKg' || key === 'temperatureC') {
      const n = Number(s.replace(',', '.'));
      if (!/^-?\d+([,.]\d+)?$/.test(s) || !Number.isFinite(n) || (key === 'weightKg' && n <= 0))
        throw new Error('Valor inválido para ' + exam[key] + '.');
      data[key] = n;
    } else if (key === 'heartRateBpm' || key === 'respiratoryRatePerMin')
      data[key] = integer(s, exam[key], 0, 2147483647);
    else
      data[key] = text(
        s,
        exam[key],
        key === 'chiefComplaint'
          ? 2000
          : ['notes', 'anamnesis', 'physicalExam'].includes(key)
            ? 8000
            : 4000,
        true,
      )!;
  }
  return data;
}
export function clinicalFields(action: Action, v: Inputs, record?: Visit): object {
  if (action === 'visit') {
    const occurredAt = iso(v.occurredAt ?? '', true),
      followUpAt = v.followUpAt ? iso(v.followUpAt, true) : undefined;
    if (followUpAt && followUpAt <= occurredAt)
      throw new Error('O retorno deve ocorrer após o atendimento.');
    return { ...examFields(v), type: text(v.type, 'Tipo', 80, true), occurredAt, followUpAt };
  }
  if (action === 'amend') {
    const fields = examFields(v);
    if (!record || !Object.keys(fields).length) throw new Error('Indique ao menos uma alteração.');
    return {
      ...fields,
      reason: text(v.reason, 'Motivo', 500, true),
      expectedVersion: record.currentVersion,
    };
  }
  if (action === 'vaccine') {
    const dateAdministered = iso(v.dateAdministered ?? ''),
      nextDueDate = v.nextDueDate ? iso(v.nextDueDate) : undefined;
    if (nextDueDate && nextDueDate <= dateAdministered)
      throw new Error('A próxima dose deve ser posterior à aplicação.');
    return {
      vaccineName: text(v.vaccineName, 'Vacina', 160, true),
      dateAdministered,
      nextDueDate,
      manufacturer: text(v.manufacturer, 'Fabricante', 160),
      batchNumber: text(v.batchNumber, 'Lote', 120),
    };
  }
  const startsAt = v.startsAt ? iso(v.startsAt, true) : undefined,
    endsAt = v.endsAt ? iso(v.endsAt, true) : undefined;
  if (startsAt && endsAt && endsAt < startsAt)
    throw new Error('O término não pode anteceder o início.');
  if (v.intervalMinutes && !startsAt) throw new Error('Informe o início ao definir o intervalo.');
  return {
    medication: text(v.medication, 'Medicamento', 200, true),
    dosage: text(v.dosage, 'Dose', 200, true),
    frequency: text(v.frequency, 'Frequência', 200, true),
    administrationRoute: text(v.administrationRoute, 'Via', 120),
    duration: text(v.duration, 'Duração', 200),
    instructions: text(v.instructions, 'Instruções', 2000),
    startsAt,
    endsAt,
    intervalMinutes: v.intervalMinutes
      ? integer(v.intervalMinutes, 'Intervalo', 15, 43200)
      : undefined,
    medicalRecordId: v.medicalRecordId || undefined,
  };
}
