import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Text, View, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { randomUUID } from 'expo-crypto';
import { Screen, useAccount } from '../core/context';
import {
  Chart,
  Visit,
  DoseLog,
  Rx,
  chartFor,
  localTime,
  findings,
  prescription,
  birthday,
  date,
  species,
  severity,
  Access,
  canWrite,
} from '../core/model';
import { text, iso } from '../core/forms';
import { clearPreviews, exportPDF, upload, download } from '../core/files';
import {
  Badge,
  Button,
  Card,
  Choice,
  Info,
  Page,
  s,
  color,
  useInputs,
  useAction,
  message,
} from '../components/ui';

export function PetScreen({ route, navigation }: Screen<'Pet'>) {
  const { id } = route.params,
    { api } = useAccount();
  const [pet, set] = useState<Chart>(),
    [error, fail] = useState(''),
    [rev, bump] = useState(0);
  const { busy, run } = useAction();
  const reload = () => bump((x) => x + 1);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      fail('');
      chartFor(api, id)
        .then((p) => {
          if (active) set(p);
        })
        .catch((e) => {
          if (active) {
            fail(message(e));
            set(undefined);
          }
        });
      return () => {
        active = false;
      };
    }, [id, api, rev]),
  );
  async function share() {
    const profile = await api.call<{ emailVerified: boolean }>('/account/security');
    if (!profile.emailVerified) {
      Alert.alert('E-mail pendente', 'Confirme seu e-mail antes de gerar um código.', [
        { text: 'Voltar' },
        { text: 'Minha conta', onPress: () => navigation.navigate('Account') },
      ]);
      return;
    }
    if (navigation.isFocused()) navigation.navigate('Grants', { id });
  }
  return (
    <Page
      back
      title={pet?.name ?? 'Prontuário'}
      tag="PRONTUÁRIO"
      side={
        <Button
          kind="plain"
          label="Editar"
          icon="pencil-outline"
          onPress={() => navigation.navigate('Edit', { id })}
        />
      }
    >
      {error ? (
        <>
          <Info alert>{error}</Info>
          <Button label="Recarregar prontuário" onPress={reload} />
        </>
      ) : !pet ? (
        <ActivityIndicator />
      ) : (
        <>
          <View style={s.wrap}>
            <Button
              label="Compartilhar"
              icon="qr-code-outline"
              busy={busy}
              onPress={() => run(share)}
            />
            <Button
              label="Exportar PDF"
              icon="document-text-outline"
              kind="light"
              disabled={busy}
              onPress={() =>
                Alert.alert(
                  'Resumo do prontuário',
                  'O PDF contém dados do animal. Confira o destinatário antes de compartilhar.',
                  [
                    { text: 'Cancelar' },
                    {
                      text: 'Gerar PDF',
                      onPress: () => run(async () => exportPDF(await chartFor(api, id))),
                    },
                  ],
                )
              }
            />
          </View>
          <ChartContent pet={pet} reload={reload} />
          <Button kind="plain" label="Atualizar prontuário" icon="refresh" onPress={reload} />
        </>
      )}
    </Page>
  );
}

function Dose({ petId, rx }: { petId: string; rx: Rx }) {
  const { api } = useAccount();
  const [open, toggle] = useState(false),
    [log, save] = useState<DoseLog>();
  const { v, field, change } = useInputs({
    scheduledAt: localTime(rx.startsAt ? new Date(rx.startsAt) : new Date()),
    status: 'TAKEN',
  });
  const { busy, run } = useAction();
  const path = '/pets/' + petId + '/prescriptions/' + rx.id + '/adherence';
  const load = async () => save(await api.call<DoseLog>(path));
  const event = useRef({ key: '', id: '' });
  async function send() {
    const body = {
      scheduledAt: iso(v.scheduledAt, true),
      status: v.status,
      note: text(v.note, 'Observação', 1000),
    };
    const key = JSON.stringify(body);
    if (event.current.key !== key) event.current = { key, id: randomUUID() };
    await api.post(path, { ...body, clientEventId: event.current.id });
    await load();
    Alert.alert('Dose registrada', 'O histórico de adesão foi atualizado.');
  }
  return (
    <>
      <Button
        kind="light"
        label={open ? 'Fechar adesão' : 'Registrar ou consultar doses'}
        busy={busy}
        onPress={() =>
          run(async () => {
            if (!open) await load();
            toggle(!open);
          })
        }
      />
      {open && log && (
        <>
          <Text style={s.label}>
            {log.taken} administradas · {log.skipped} não administradas
          </Text>
          {log.events.map((row) => (
            <Text key={row.scheduledAt} style={s.small}>
              {date(row.scheduledAt, true)} ·{' '}
              {row.status === 'TAKEN' ? 'Administrada' : 'Não administrada'}
            </Text>
          ))}
          {field('scheduledAt', 'Horário previsto da dose', { placeholder: 'DD/MM/AAAA HH:MM' })}
          <Choice
            value={v.status}
            options={{ TAKEN: 'Administrada', SKIPPED: 'Não administrada' }}
            select={change('status')}
          />
          {field('note', 'Observação', { maxLength: 1000 })}
          <Text style={s.small}>
            Registrar novamente o mesmo horário atualiza a dose existente.
          </Text>
          <Button label="Confirmar dose" busy={busy} onPress={() => run(send)} />
        </>
      )}
    </>
  );
}
function AllergyForm({ id, reload }: { id: string; reload: () => void }) {
  const { api } = useAccount(),
    { v, field, change } = useInputs({ severity: 'MODERATE' });
  const { busy, run } = useAction();
  const [open, toggle] = useState(false);
  return !open ? (
    <Button label="Registrar alergia" icon="add" onPress={() => toggle(true)} />
  ) : (
    <Card title="Nova alergia">
      {field('allergen', 'Alérgeno *', { maxLength: 160 })}
      {field('reaction', 'Reação', { multiline: true, maxLength: 2000 })}
      <Choice value={v.severity} options={severity} select={change('severity')} />
      <Button
        label="Salvar alergia"
        busy={busy}
        onPress={() =>
          run(async () => {
            await api.post('/pets/' + id + '/allergies', {
              allergen: text(v.allergen, 'Alérgeno', 160, true),
              reaction: v.reaction?.trim() || undefined,
              severity: v.severity,
            });
            toggle(false);
            reload();
          })
        }
      />
      <Button kind="plain" label="Cancelar" onPress={() => toggle(false)} />
    </Card>
  );
}
function History({ visit: v, amend }: { visit: Visit; amend?: () => void }) {
  const [open, toggle] = useState(false);
  return (
    <Card title={v.type}>
      <Text style={s.small}>
        {date(v.occurredAt, true)} · Versão {v.currentVersion}
      </Text>
      {v.veterinarian?.name && <Text style={s.label}>{v.veterinarian.name}</Text>}
      {findings(v).map((x) => (
        <Text key={x} style={s.text}>
          {x}
        </Text>
      ))}
      {v.followUpAt && <Text style={s.text}>Retorno em {date(v.followUpAt, true)}</Text>}
      <Button
        label={open ? 'Ocultar versões' : 'Ver versões e emendas'}
        kind="light"
        onPress={() => toggle(!open)}
      />
      {open &&
        v.versions.map((version) => (
          <View
            style={{ borderLeftWidth: 3, borderColor: color.green, paddingLeft: 12, gap: 5 }}
            key={version.id}
          >
            <Text style={s.label}>
              Versão {version.version} · {date(version.createdAt, true)}
            </Text>
            <Text style={s.small}>
              {version.reason ? 'Motivo: ' + version.reason : 'Registro inicial'}
            </Text>
            {findings(version).map((x) => (
              <Text key={x} style={s.small}>
                {x}
              </Text>
            ))}
          </View>
        ))}
      {amend && <Button label="Emendar atendimento" icon="pencil" onPress={amend} />}
    </Card>
  );
}
const sections = {
  medicalRecords: 'Histórico',
  vaccinations: 'Vacinas',
  prescriptions: 'Prescrições',
  allergies: 'Alergias',
  attachments: 'Anexos',
};
type Props =
  | { pet: Chart; reload: () => void; scope?: never; amend?: never }
  | { pet: Chart; scope: Access; amend: (visit: Visit) => void; reload?: never };
export function ChartContent({ pet: p, reload, scope, amend }: Props) {
  const { user, api } = useAccount();
  const [tab, set] = useState<keyof typeof sections>('medicalRecords');
  const { busy, run } = useAction();
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      clearPreviews();
    };
  }, []);
  const alerts = p.allergies.filter((a) => a.active && a.severity === 'LIFE_THREATENING');
  const [record, link] = useState('');
  async function add(photo: boolean) {
    if (await upload(api, p.id, photo, photo ? undefined : record || undefined)) {
      reload?.();
      Alert.alert('Arquivo registrado');
    }
  }
  return (
    <>
      <Card>
        <View style={s.row}>
          <Badge name="paw" />
          <View style={s.grow}>
            <Text style={s.label}>
              {[species[p.species], p.breed, p.sex].filter(Boolean).join(' · ')}
            </Text>
            <Text style={s.small}>
              {p.microchip ? 'Microchip ' + p.microchip : 'Sem microchip informado'}
            </Text>
          </View>
        </View>
        {!!(p.birthDate || p.coat) && (
          <Text style={s.small}>
            {[
              p.birthDate && 'Nascimento em ' + birthday(p.birthDate),
              p.coat && 'Pelagem ' + p.coat,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        )}
        {!!p.chronicConditions && (
          <Text style={s.text}>Condições crônicas: {p.chronicConditions}</Text>
        )}
      </Card>
      {alerts.map((a) => (
        <Info key={a.id} alert>
          Risco de vida · {a.allergen}
          {a.reaction ? ' · ' + a.reaction : ''}
        </Info>
      ))}
      <Choice options={sections} value={tab} select={(k) => set(k as keyof typeof sections)} />
      <Text style={s.h2}>
        {sections[tab]} · {p[tab].length}
      </Text>
      {!p[tab].length && <Text style={s.small}>Nenhum registro nesta seção.</Text>}
      {tab === 'medicalRecords' &&
        p.medicalRecords.map((v) => (
          <History
            key={v.id}
            visit={v}
            amend={
              scope && canWrite(scope.grant) && user.id === v.veterinarianId
                ? () => amend(v)
                : undefined
            }
          />
        ))}
      {tab === 'vaccinations' &&
        p.vaccinations.map((v) => (
          <Card key={v.id} title={v.vaccineName}>
            <Text style={s.text}>Aplicada em {date(v.dateAdministered)}</Text>
            {v.nextDueDate && <Info>Próxima dose em {date(v.nextDueDate)}</Info>}
            <Text style={s.small}>
              {[v.manufacturer, v.batchNumber && 'Lote ' + v.batchNumber, v.veterinarian?.name]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </Card>
        ))}
      {tab === 'prescriptions' &&
        p.prescriptions.map((rx) => (
          <Card key={rx.id} title={rx.medication}>
            <Text style={s.small}>
              {date(rx.prescribedAt)} · {rx.veterinarian?.name}
            </Text>
            <Text style={s.text}>{prescription(rx)}</Text>
            {!scope && <Dose petId={p.id} rx={rx} />}
          </Card>
        ))}
      {tab === 'allergies' && (
        <>
          {p.allergies.map((a) => (
            <Card key={a.id} title={a.allergen}>
              <Text style={s.label}>
                {severity[a.severity]} · {a.active ? 'Ativa' : 'Inativa'}
              </Text>
              {!!a.reaction && <Text style={s.text}>{a.reaction}</Text>}
            </Card>
          ))}
          {reload && <AllergyForm id={p.id} reload={reload} />}
        </>
      )}
      {tab === 'attachments' && (
        <>
          {!scope && (
            <Card title="Adicionar arquivo">
              <Text style={s.small}>
                Foto de até 5 MB. Exames em PDF, JPEG ou PNG de até 50 MB. O envio exige e-mail
                confirmado.
              </Text>
              <Button
                icon="image-outline"
                kind="light"
                label="Escolher foto do animal"
                busy={busy}
                onPress={() => run(() => add(true))}
              />
              {!!p.medicalRecords.length && (
                <>
                  <Text style={s.label}>Vincular o exame a um atendimento</Text>
                  <Choice
                    options={{
                      '': 'Sem vínculo',
                      ...Object.fromEntries(
                        p.medicalRecords.map((r) => [
                          r.id,
                          date(r.occurredAt, true) + ' · ' + r.type,
                        ]),
                      ),
                    }}
                    value={record}
                    select={link}
                  />
                </>
              )}
              <Button
                label="Enviar exame ou documento"
                icon="cloud-upload-outline"
                busy={busy}
                onPress={() => run(() => add(false))}
              />
            </Card>
          )}
          {p.attachments.map((a) => (
            <Card key={a.id} title={a.fileName}>
              <Text style={s.small}>
                {a.isPetPhoto ? 'Foto do animal' : a.mimeType} · {Math.ceil(a.sizeBytes / 1000)} KB
              </Text>
              <Button
                label="Baixar e visualizar"
                kind="light"
                icon="download-outline"
                disabled={busy}
                onPress={() =>
                  run(() =>
                    download(
                      api,
                      p.id,
                      a,
                      scope?.token,
                      () =>
                        active.current &&
                        (!scope || Date.parse(scope.grant.expiresAt) > Date.now()),
                    ),
                  )
                }
              />
            </Card>
          ))}
        </>
      )}
    </>
  );
}
