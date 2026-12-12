import { Chart, date, birthday, severity, species, findings, prescription } from './model';
function esc(value: unknown) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
const lines = (...parts: unknown[]) =>
  parts
    .filter((x) => x != null && x !== '')
    .map((x) => '<div>' + esc(x) + '</div>')
    .join('');
const list = (title: string, rows: string[]) =>
  '<h2>' +
  esc(title) +
  '</h2>' +
  (rows.length
    ? rows.map((row) => '<article>' + row + '</article>').join('')
    : '<p>Sem registros.</p>');
export function report(p: Chart) {
  return (
    '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8"><style>' +
    '@page{margin:36pt}body{font:11pt -apple-system,sans-serif;color:#163546;line-height:1.5}h2{font-size:14pt;color:#006e63;border-bottom:1px solid #aacbc4;break-after:avoid}article{border-bottom:1px solid #ddebee;padding:8pt 0;break-inside:avoid}article div:first-child{font-weight:bold}div{overflow-wrap:anywhere;white-space:pre-wrap}small{color:#475868}</style></head><body>' +
    '<small>UPHR PREVIEW · HOMOLOGAÇÃO · DADOS FICTÍCIOS</small><h1>' +
    esc(p.name) +
    '</h1>' +
    lines(
      [species[p.species], p.breed, p.sex, p.coat].filter(Boolean).join(' · '),
      p.birthDate && 'Nascimento: ' + birthday(p.birthDate),
      p.microchip && 'Microchip: ' + p.microchip,
      p.chronicConditions && 'Condições crônicas: ' + p.chronicConditions,
    ) +
    list(
      'Alergias',
      p.allergies.map((a) =>
        lines(
          a.allergen + ' · ' + severity[a.severity],
          a.active ? 'Ativa' : 'Inativa',
          a.reaction,
        ),
      ),
    ) +
    list(
      'Histórico clínico',
      p.medicalRecords.map((r) =>
        lines(
          date(r.occurredAt, true) + ' · ' + r.type,
          r.veterinarian?.name,
          ...findings(r),
          r.followUpAt && 'Retorno: ' + date(r.followUpAt, true),
          ...r.versions
            .filter((v) => v.reason)
            .map((v) => 'Emenda ' + v.version + ' · ' + v.reason),
        ),
      ),
    ) +
    list(
      'Vacinas',
      p.vaccinations.map((v) =>
        lines(
          v.vaccineName,
          date(v.dateAdministered),
          v.manufacturer,
          v.batchNumber,
          v.nextDueDate && 'Próxima dose: ' + date(v.nextDueDate),
          v.veterinarian?.name,
        ),
      ),
    ) +
    list(
      'Prescrições',
      p.prescriptions.map((rx) =>
        lines(rx.medication, prescription(rx), date(rx.prescribedAt), rx.veterinarian?.name),
      ),
    ) +
    list(
      'Anexos cadastrados',
      p.attachments.map((a) => lines(a.fileName, a.mimeType)),
    ) +
    '<p><small>Resumo para testes, gerado em ' +
    esc(date(new Date().toISOString(), true)) +
    '. Sem validade clínica.</small></p></body></html>'
  );
}
