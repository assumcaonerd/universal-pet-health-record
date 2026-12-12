import React, { useEffect, useState, useCallback } from 'react';
import { Text, View, Alert, ActivityIndicator, AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import QRCode from 'react-native-qrcode-svg';
import { Screen, useAccount } from '../core/context';
import { Grant, date } from '../core/model';
import { grantFields } from '../core/forms';
import {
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
type Issued = { grant: Grant; token: string };
export function Grants({ route }: Screen<'Grants'>) {
  const { api } = useAccount();
  const url = '/access-grants/pets/' + route.params.id;
  const { field, v, change } = useInputs({ level: 'READ', minutes: '15', uses: '1' });
  const { run, busy } = useAction();
  const [grants, setList] = useState<Grant[]>(),
    [issued, set] = useState<Issued>(),
    [error, fail] = useState('');
  const [n, inc] = useState(0);
  const reload = () => inc((i) => i + 1);
  useFocusEffect(
    useCallback(() => {
      let live = true;
      const check = () =>
        api
          .call<Grant[]>(url)
          .then((rows) => {
            if (!live) return;
            setList(rows);
            fail('');
            set((old) => {
              const g = rows.find((r) => r.id === old?.grant.id);
              return old && g && !g.openedAt && Date.parse(g.expiresAt) > Date.now()
                ? old
                : undefined;
            });
          })
          .catch((e) => {
            if (live) {
              fail(message(e));
              set(undefined);
              setList(undefined);
            }
          });
      void check();
      const id = setInterval(check, 25000);
      const listener = AppState.addEventListener('change', (state) => {
        if (state === 'active') void check();
        else set(undefined);
      });
      return () => {
        clearInterval(id);
        listener.remove();
        live = false;
      };
    }, [api, url, n]),
  );
  useEffect(() => {
    if (!issued) return;
    const t = setTimeout(
      () => {
        set(undefined);
        reload();
      },
      Math.max(0, Date.parse(issued.grant.expiresAt) - Date.now()),
    );
    return () => clearTimeout(t);
  }, [issued]);
  async function issue() {
    const r = await api.post<Issued>(url, grantFields(v));
    set(r);
    reload();
  }
  function revoke(id: string) {
    Alert.alert('Revogar autorização?', 'O servidor vai recusar novos acessos por este código.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Revogar',
        style: 'destructive',
        onPress: () =>
          run(async () => {
            await api.call('/access-grants/' + id, 'DELETE');
            set((old) => (old?.grant.id === id ? undefined : old));
            setList((old) => old?.filter((x) => x.id !== id));
            reload();
          }),
      },
    ]);
  }
  return (
    <Page back title="Compartilhar" tag="ACESSO TEMPORÁRIO">
      {issued ? (
        <Card title={issued.grant.level === 'READ' ? 'Somente leitura' : 'Leitura e gravação'}>
          <View style={{ alignItems: 'center', paddingVertical: 8 }}>
            <QRCode value={issued.token} size={190} quietZone={6} color={color.ink} />
          </View>
          <Text style={s.small}>
            Válido até {date(issued.grant.expiresAt, true)}. Ao sair desta tela, o código ficará
            oculto.
          </Text>
          <Text selectable style={s.text}>
            {issued.token}
          </Text>
          <Button
            icon="copy-outline"
            label="Copiar código"
            busy={busy}
            onPress={() =>
              run(async () => {
                await Clipboard.setStringAsync(issued.token);
                Alert.alert(
                  'Código copiado',
                  'Compartilhe somente com o profissional escolhido. O código ficará na área de transferência.',
                );
              })
            }
          />
          <Button kind="plain" label="Ocultar código" onPress={() => set(undefined)} />
        </Card>
      ) : (
        <Card title="Nova autorização">
          <Choice
            value={v.level}
            options={{ READ: 'Leitura', WRITE: 'Leitura e gravação' }}
            select={change('level')}
          />
          <Text style={s.small}>
            {v.level === 'READ'
              ? 'Cada abertura consome um uso. O código fica vinculado ao primeiro profissional.'
              : 'O profissional abre uma vez. Cada gravação confirmada consome um uso. Se sair, poderá precisar de outro código.'}
          </Text>
          {field('minutes', 'Validade em minutos (1 a 60)', { keyboardType: 'number-pad' })}
          {field('uses', 'Limite de usos (1 a 20)', { keyboardType: 'number-pad' })}
          <Button
            label="Gerar QR Code"
            icon="qr-code-outline"
            busy={busy}
            onPress={() => run(issue)}
          />
        </Card>
      )}
      <View style={s.row}>
        <Text style={[s.h2, s.grow]}>Autorizações ativas</Text>
        <Button label="Atualizar" kind="plain" onPress={reload} />
      </View>
      {error ? (
        <Info alert>{error}</Info>
      ) : !grants ? (
        <ActivityIndicator />
      ) : !grants.length ? (
        <Text style={s.small}>Nenhum acesso ativo.</Text>
      ) : (
        grants.map((g) => (
          <Card key={g.id} title={g.level === 'READ' ? 'Leitura' : 'Leitura e gravação'}>
            <Text style={s.small}>
              {g.openedAt ? 'Aberta' : 'Aguardando abertura'} · {g.uses} de {g.maxUses} usos
            </Text>
            <Text style={s.text}>Expira em {date(g.expiresAt, true)}</Text>
            <Button
              label="Revogar"
              icon="close-circle-outline"
              kind="danger"
              disabled={busy}
              onPress={() => revoke(g.id)}
            />
          </Card>
        ))
      )}
    </Page>
  );
}
