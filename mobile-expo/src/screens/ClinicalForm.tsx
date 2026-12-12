import React, { useRef, useState } from 'react';
import { Alert, Text } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { Access, exam, date, localTime, Visit } from '../core/model';
import { Action, clinicalFields } from '../core/forms';
import { ApiError } from '../core/api';
import { WriteOrder } from '../core/professional';
import { Button, Card, Choice, Info, s, useAction, useInputs } from '../components/ui';

export const actions = {
  visit: 'Atendimento',
  vaccine: 'Vacina',
  rx: 'Prescrição',
  amend: 'Emenda',
};
type Props = {
  scope: Access;
  action: Action;
  amend?: Visit;
  submit: (order: WriteOrder) => Promise<void>;
  cancel: () => void;
};
export function ClinicalForm({ scope, action, amend, submit, cancel }: Props) {
  const { busy, run } = useAction();
  const [uncertain, warn] = useState(false);
  const last = useRef<WriteOrder | null>(null);
  const { field, v, change } = useInputs({
    occurredAt: localTime(),
    dateAdministered: localTime().slice(0, 10),
    type: 'Consulta',
  });
  const dateTime = { placeholder: 'DD/MM/AAAA HH:MM' };
  async function send() {
    if (uncertain && last.current) {
      await submit(last.current);
      return;
    }
    const data = clinicalFields(action, v, amend);
    if (!last.current || JSON.stringify(data) !== JSON.stringify(last.current.data))
      last.current = { action, amend, id: randomUUID(), data };
    try {
      await submit(last.current);
    } catch (e) {
      if (!(e instanceof ApiError) || !e.status || e.status >= 500) warn(true);
      throw e;
    }
  }
  function close() {
    if (uncertain)
      Alert.alert(
        'Sem confirmação',
        'Antes de criar outro registro, confira o histórico com o tutor.',
        [{ text: 'Voltar' }, { text: 'Fechar formulário', onPress: cancel }],
      );
    else cancel();
  }
  return (
    <Card title={actions[action]}>
      {uncertain ? (
        <Info alert>
          O envio ficou sem confirmação. Repetir reenvia os mesmos dados e o mesmo identificador,
          evitando uma segunda gravação.
        </Info>
      ) : (
        <>
          <Text style={s.small}>
            Os campos com * são obrigatórios. Datas e horários seguem o fuso do aparelho.
          </Text>
          {action === 'visit' && (
            <>
              {field('type', 'Tipo de atendimento *', { maxLength: 80 })}
              {field('occurredAt', 'Data e hora *', dateTime)}
              {field('followUpAt', 'Retorno', dateTime)}
            </>
          )}
          {action === 'amend' && amend && (
            <>
              <Info>
                {amend.type} · {date(amend.occurredAt, true)} · Versão {amend.currentVersion}.
                Preencha somente o que deseja alterar.
              </Info>
              {field('reason', 'Motivo da emenda *', { multiline: true, maxLength: 500 })}
            </>
          )}
          {(action === 'visit' || action === 'amend') &&
            Object.entries(exam).map(([key, label]) =>
              field(
                key,
                label,
                ['weightKg', 'temperatureC'].includes(key)
                  ? { keyboardType: 'decimal-pad' }
                  : ['heartRateBpm', 'respiratoryRatePerMin'].includes(key)
                    ? { keyboardType: 'number-pad' }
                    : { multiline: true },
              ),
            )}
          {action === 'vaccine' && (
            <>
              {field('vaccineName', 'Nome da vacina *')}
              {field('manufacturer', 'Fabricante')}
              {field('batchNumber', 'Lote')}
              {field('dateAdministered', 'Data de aplicação *', { placeholder: 'DD/MM/AAAA' })}
              {field('nextDueDate', 'Próxima dose', { placeholder: 'DD/MM/AAAA' })}
            </>
          )}
          {action === 'rx' && (
            <>
              {field('medication', 'Medicamento *')}
              {field('dosage', 'Dose *')}
              {field('frequency', 'Frequência *')}
              {field('administrationRoute', 'Via de administração')}
              {field('duration', 'Duração')}
              {field('startsAt', 'Início', dateTime)}
              {field('endsAt', 'Término', dateTime)}
              {field('intervalMinutes', 'Intervalo em minutos', { keyboardType: 'number-pad' })}
              {field('instructions', 'Instruções', { multiline: true })}
              {!!scope.pet.medicalRecords.length && (
                <>
                  <Text style={s.label}>Atendimento relacionado</Text>
                  <Choice
                    value={v.medicalRecordId || ''}
                    select={change('medicalRecordId')}
                    options={{
                      '': 'Sem vínculo',
                      ...Object.fromEntries(
                        scope.pet.medicalRecords.map((v) => [
                          v.id,
                          date(v.occurredAt, true) + ' · ' + v.type,
                        ]),
                      ),
                    }}
                  />
                </>
              )}
            </>
          )}
        </>
      )}
      <Button
        label={uncertain ? 'Repetir envio com segurança' : 'Confirmar gravação'}
        icon="checkmark-circle-outline"
        busy={busy}
        onPress={() => run(send)}
      />
      <Button label="Cancelar" kind="plain" disabled={busy} onPress={close} />
    </Card>
  );
}
