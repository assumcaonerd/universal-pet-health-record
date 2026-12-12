import { Api } from './api';
import { Access, canWrite, Visit, Grant, Version, Vaccine, Rx } from './model';
import { Action } from './forms';
export type WriteOrder = { action: Action; data: object; amend?: Visit; id: string };
type Receipt = { id: string; duplicate?: boolean };
export async function revalidate(api: Api, access: Access) {
  if (!(Date.parse(access.grant.expiresAt) > Date.now())) throw new Error('A autorização expirou.');
  const r = await api.post<Omit<Grant, 'id'> & { petId: string }>('/access-grants/status', {
    accessToken: access.token,
  });
  if (
    r.petId !== access.pet.id ||
    r.level !== access.grant.level ||
    !(Date.parse(r.expiresAt) > Date.now()) ||
    (r.level === 'WRITE' && r.uses >= r.maxUses)
  )
    throw new Error('A autorização foi encerrada.');
  return { ...access.grant, uses: r.uses, maxUses: r.maxUses, expiresAt: r.expiresAt };
}
export async function writeClinical(api: Api, a: Access, order: WriteOrder, userId: string) {
  const { pet, grant, token } = a;
  if (!canWrite(grant)) throw new Error('A autorização não permite esta gravação.');
  const { action, data, id, amend } = order;
  const body = { ...data, accessToken: token, clientEventId: id };
  const next = { ...pet };
  let result: Receipt;
  if (action === 'amend') {
    if (!amend || !pet.medicalRecords.some((v) => v.id === amend.id && v.veterinarianId === userId))
      throw new Error('Só o autor pode emendar um atendimento.');
    const ver = await api.call<Version & Receipt>(
      '/medical-records/' + amend.id + '/amend',
      'PATCH',
      body,
    );
    result = ver;
    if (!ver.duplicate) {
      const { id: versionId, version, reason, createdAt, ...fields } = ver;
      next.medicalRecords = pet.medicalRecords.map((row) =>
        row.id === amend.id
          ? { ...row, ...fields, currentVersion: version, versions: [...row.versions, ver] }
          : row,
      );
    }
  } else {
    const base = '/pets/' + pet.id;
    if (action === 'visit') {
      const visit = await api.post<Visit & Receipt>(base + '/medical-records', body);
      result = visit;
      if (!visit.duplicate) next.medicalRecords = [visit, ...pet.medicalRecords];
    } else if (action === 'vaccine') {
      const v = await api.post<Vaccine & Receipt>(base + '/vaccinations', body);
      result = v;
      if (!v.duplicate) next.vaccinations = [v, ...pet.vaccinations];
    } else {
      const r = await api.post<Rx & Receipt>(base + '/prescriptions', body);
      result = r;
      if (!r.duplicate) next.prescriptions = [r, ...pet.prescriptions];
    }
  }
  if (!result?.id) throw new Error('Sem recibo. Confira a operação antes de reenviar.');
  return {
    duplicate: !!result.duplicate,
    access: { ...a, pet: next, grant: { ...grant, uses: grant.uses + 1 } },
  };
}
