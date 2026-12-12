import { ApiError } from '../core/api';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, AppState, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useIsFocused } from '@react-navigation/native';
import { useAccount } from '../core/context';
import { Access, Visit, openGrant, canWrite, date } from '../core/model';
import { Action } from '../core/forms';
import { WriteOrder, revalidate, writeClinical } from '../core/professional';
import { Card, Info, Button, Page, s, useInputs, useAction } from '../components/ui';
import { ChartContent } from './Chart';
import { ClinicalForm, actions } from './ClinicalForm';

function Scanner({ open }: { open: (scope: Access) => void }) {
  const { api } = useAccount(),
    { busy, run } = useAction();
  const { field, v, change } = useInputs();
  const [camera, setCamera] = useState(false);
  const [permission, request] = useCameraPermissions();
  const focused = useIsFocused();
  const scanned = useRef(false);
  async function showCamera() {
    if (!(permission?.granted || (await request()).granted))
      throw new Error('Autorize o Expo Go a usar a câmera nos Ajustes ou digite o código.');
    scanned.current = false;
    setCamera(true);
  }
  function capture({ data }: { data: string }) {
    if (scanned.current) return;
    scanned.current = true;
    setCamera(false);
    const token = data.trim();
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
      Alert.alert('QR inválido', 'Use o QR de compartilhamento gerado pelo tutor.');
      return;
    }
    change('code')(token);
  }
  return (
    <Page title="Acesso profissional" tag="VETERINÁRIO" back>
      <Card title="Conferir paciente">
        <Text style={s.small}>
          Leia o QR do tutor ou cole o código. Confira os 15 dígitos do microchip antes de abrir o
          prontuário.
        </Text>
        {camera && focused ? (
          <>
            <View style={{ aspectRatio: 1, borderRadius: 18, overflow: 'hidden' }}>
              <CameraView
                style={s.grow}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={capture}
                onMountError={() => {
                  setCamera(false);
                  Alert.alert('Câmera indisponível', 'Digite o código manualmente.');
                }}
              />
            </View>
            <Button label="Fechar câmera" kind="plain" onPress={() => setCamera(false)} />
          </>
        ) : (
          <Button label="Ler QR Code" icon="scan" onPress={() => run(showCamera)} disabled={busy} />
        )}
        {field('code', 'Código temporário', {
          autoCapitalize: 'none',
          secureTextEntry: true,
          placeholder: '43 caracteres',
        })}
        {field('chip', 'Microchip', { keyboardType: 'number-pad', placeholder: '15 dígitos' })}
        <Button
          label="Abrir prontuário"
          busy={busy}
          disabled={camera}
          onPress={() => run(async () => open(await openGrant(api, v.code ?? '', v.chip ?? '')))}
        />
      </Card>
      <Info>
        O acesso é temporário. Ao encerrar uma autorização de gravação, solicite um novo código para
        voltar ao prontuário.
      </Info>
    </Page>
  );
}
export function Vet() {
  const { api, user } = useAccount();
  const [scope, set] = useState<Access>();
  const [form, edit] = useState<{ action: Action; amend?: Visit }>();
  const [locked, lock] = useState(false);
  const [turn, retry] = useState(0);
  const epoch = useRef(0),
    writing = useRef(false);
  const end = useCallback((why?: string) => {
    epoch.current++;
    set(undefined);
    lock(false);
    edit(undefined);
    if (why) Alert.alert('Acesso encerrado', why);
  }, []);
  const id = scope?.grant.id,
    expires = scope?.grant.expiresAt;
  const current = useRef(scope);
  current.current = scope;
  useEffect(() => {
    if (!id || !expires) return;
    let alive = true,
      job = 0;
    const check = async () => {
      const a = current.current;
      if (!a || writing.current || AppState.currentState !== 'active') return;
      const n = ++job,
        version = epoch.current;
      try {
        const grant = await revalidate(api, a);
        if (alive && n === job && version === epoch.current) {
          set((old) => (old ? { ...old, grant } : undefined));
          lock(false);
        }
      } catch {
        if (alive && n === job && version === epoch.current)
          end(
            'Não foi possível revalidar a autorização. Confira a conexão, o prazo e a permissão do tutor.',
          );
      }
    };
    const listener = AppState.addEventListener('change', (state) => {
      job++;
      lock(true);
      if (state === 'active') void check();
    });
    const timeout = setTimeout(
      () => end('A autorização expirou.'),
      Math.max(0, Date.parse(expires) - Date.now()),
    );
    const timer = setInterval(check, 25000);
    if (locked || turn > 0) void check();
    return () => {
      alive = false;
      listener.remove();
      clearTimeout(timeout);
      clearInterval(timer);
    };
  }, [id, expires, api, end, turn]);
  useEffect(
    () => () => {
      epoch.current++;
    },
    [],
  );
  async function submit(order: WriteOrder) {
    if (!scope || locked || writing.current) return;
    writing.current = true;
    const version = ++epoch.current;
    try {
      const result = await writeClinical(api, scope, order, user.id);
      if (epoch.current !== version) return;
      edit(undefined);
      if (result.duplicate) {
        end(
          'O servidor confirmou o envio anterior sem duplicar o registro. Consulte o histórico atualizado com o tutor.',
        );
        return;
      }
      if (!canWrite(result.access.grant)) {
        end('Registro salvo. Todos os usos desta autorização foram consumidos.');
        return;
      }
      set(result.access);
      Alert.alert('Registro salvo', 'O prontuário foi atualizado.');
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) {
        end('O servidor recusou a gravação. Verifique o prazo e as permissões do tutor.');
        return;
      }
      throw e;
    } finally {
      writing.current = false;
      if (epoch.current === version) retry((n) => n + 1);
    }
  }
  if (!scope)
    return (
      <Scanner
        open={(a) => {
          set(a);
          lock(AppState.currentState !== 'active');
        }}
      />
    );
  const g = scope.grant,
    write = canWrite(g);
  return (
    <Page title={locked ? 'Verificando acesso' : scope.pet.name} back tag="ACESSO PROFISSIONAL">
      {locked && <ActivityIndicator />}
      <View
        style={[s.group, locked && { display: 'none' }]}
        accessibilityElementsHidden={locked}
        importantForAccessibility={locked ? 'no-hide-descendants' : 'auto'}
      >
        <Info>
          {write
            ? 'Gravação autorizada · ' + (g.maxUses - g.uses) + ' uso(s) restante(s)'
            : 'Somente leitura'}{' '}
          · Até {date(g.expiresAt, true)}
        </Info>
        {write && form ? (
          <ClinicalForm
            key={form.action}
            scope={scope}
            action={form.action}
            amend={form.amend}
            submit={submit}
            cancel={() => edit(undefined)}
          />
        ) : (
          <>
            {write && (
              <Card title="Registrar no prontuário">
                <View style={s.wrap}>
                  {(['visit', 'vaccine', 'rx'] as const).map((action) => (
                    <Button
                      key={action}
                      icon="add"
                      label={actions[action]}
                      kind="light"
                      onPress={() => edit({ action })}
                    />
                  ))}
                </View>
                <Text style={s.small}>
                  Cada confirmação usa uma gravação. Para emendar um atendimento seu, abra o
                  histórico.
                </Text>
              </Card>
            )}
            <ChartContent
              scope={scope}
              pet={scope.pet}
              amend={(amend) => edit({ action: 'amend', amend })}
            />
            <Button label="Encerrar consulta" kind="danger" onPress={() => end()} />
          </>
        )}
      </View>
    </Page>
  );
}
