import { Api } from './api';
export const species = {
  DOG: 'Cachorro',
  CAT: 'Gato',
  BIRD: 'Ave',
  RABBIT: 'Coelho',
  OTHER: 'Outro',
};
export const severity = {
  MILD: 'Leve',
  MODERATE: 'Moderada',
  SEVERE: 'Grave',
  LIFE_THREATENING: 'Risco de vida',
};
export const exam = {
  chiefComplaint: 'Queixa principal',
  anamnesis: 'Anamnese',
  weightKg: 'Peso (kg)',
  temperatureC: 'Temperatura (°C)',
  heartRateBpm: 'Frequência cardíaca (bpm)',
  respiratoryRatePerMin: 'Respirações por minuto',
  physicalExam: 'Exame físico',
  suspectedDiagnosis: 'Hipótese diagnóstica',
  diagnosis: 'Diagnóstico',
  clinicalPlan: 'Plano clínico',
  treatment: 'Tratamento',
  notes: 'Observações',
};
export type Pet = {
  id: string;
  name: string;
  species: keyof typeof species;
  breed?: string;
  birthDate?: string;
  sex?: string;
  coat?: string;
  microchip?: string;
  chronicConditions?: string;
};
type Author = { veterinarianId: string; veterinarian?: { name: string } };
type Exam = Partial<Record<keyof typeof exam, string | number>>;
export type Version = Exam & { id: string; version: number; reason?: string; createdAt: string };
export type Visit = Exam &
  Author & {
    id: string;
    occurredAt: string;
    type: string;
    followUpAt?: string;
    currentVersion: number;
    versions: Version[];
  };
export type Vaccine = Author & {
  id: string;
  vaccineName: string;
  dateAdministered: string;
  nextDueDate?: string;
  manufacturer?: string;
  batchNumber?: string;
};
export type Rx = Author & {
  id: string;
  medication: string;
  dosage: string;
  frequency: string;
  administrationRoute?: string;
  instructions?: string;
  startsAt?: string;
  endsAt?: string;
  duration?: string;
  intervalMinutes?: number;
  prescribedAt: string;
};
export type DoseLog = {
  taken: number;
  skipped: number;
  events: { scheduledAt: string; status: 'TAKEN' | 'SKIPPED' }[];
};
export type Allergy = {
  id: string;
  allergen: string;
  severity: keyof typeof severity;
  reaction?: string;
  active: boolean;
};
export type Attachment = {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  isPetPhoto: boolean;
  sha256?: string;
};
export type Chart = Pet & {
  medicalRecords: Visit[];
  vaccinations: Vaccine[];
  prescriptions: Rx[];
  allergies: Allergy[];
  attachments: Attachment[];
};
export type Grant = {
  id: string;
  level: 'READ' | 'WRITE';
  uses: number;
  maxUses: number;
  expiresAt: string;
  openedAt?: string;
};
export type Access = { grant: Grant; pet: Chart; token: string };
export type Summary = { emailVerified: boolean; mfaEnabled: boolean };
export type Profile = { verificationStatus: 'VERIFIED' | 'REJECTED' | 'PENDING' } | null;
export async function chartFor(api: Api, id: string): Promise<Chart> {
  const p = '/pets/' + id;
  const [pet, medicalRecords, vaccinations, prescriptions, allergies, attachments] =
    await Promise.all([
      api.call<Pet>(p),
      api.call<Visit[]>(p + '/medical-records'),
      api.call<Vaccine[]>(p + '/vaccinations'),
      api.call<Rx[]>(p + '/prescriptions'),
      api.call<Allergy[]>(p + '/allergies'),
      api.call<Attachment[]>(p + '/attachments'),
    ]);
  return { ...pet, medicalRecords, vaccinations, prescriptions, allergies, attachments };
}
export function openGrant(api: Api, code: string, microchip: string) {
  const accessToken = code.trim();
  if (!/^[\w-]{43}$/.test(accessToken)) throw new Error('Use o código de 43 caracteres do tutor.');
  if (!validChip(microchip))
    throw new Error('Informe os 15 dígitos do microchip, incluindo os zeros iniciais.');
  return api
    .post<Omit<Access, 'token'>>('/access-grants/resolve', { accessToken, microchip })
    .then((r) => {
      if (
        r.pet.microchip !== microchip ||
        !['READ', 'WRITE'].includes(r.grant.level) ||
        !(Date.parse(r.grant.expiresAt) > Date.now())
      )
        throw new Error('Não foi possível conferir a autorização.');
      return { pet: r.pet, grant: r.grant, token: accessToken };
    });
}
export function canWrite(g: Grant) {
  return g.level === 'WRITE' && g.uses < g.maxUses && Date.parse(g.expiresAt) > Date.now();
}
export function validChip(chip: string) {
  return typeof chip === 'string' && /^[0-9]{15}$/.test(chip);
}
export function date(dt?: string, clock = false) {
  if (!dt) return '';
  const d = new Date(dt);
  return (
    d.toLocaleDateString('pt-BR') +
    (clock ? ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '')
  );
}
export function birthday(value?: string) {
  return value?.slice(0, 10).split('-').reverse().join('/') ?? '';
}
export function localTime(d = new Date()) {
  return (
    [d.getDate(), d.getMonth() + 1, d.getFullYear()]
      .map((n) => String(n).padStart(2, '0'))
      .join('/') +
    ' ' +
    [d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':')
  );
}
export function findings(row: Exam) {
  return (Object.keys(exam) as (keyof Exam)[])
    .filter((k) => row[k] != null && row[k] !== '')
    .map((k) => exam[k] + ': ' + row[k]);
}
export function prescription(r: Rx) {
  return [
    r.dosage,
    r.frequency,
    r.administrationRoute,
    r.duration,
    r.intervalMinutes ? 'Intervalo de ' + r.intervalMinutes + ' min' : '',
    r.startsAt ? 'Início em ' + date(r.startsAt, true) : '',
    r.endsAt ? 'Fim em ' + date(r.endsAt, true) : '',
    r.instructions,
  ]
    .filter(Boolean)
    .join(' · ');
}
