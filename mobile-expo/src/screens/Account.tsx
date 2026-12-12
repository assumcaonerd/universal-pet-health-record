import React, { useCallback, useState } from 'react';
import { Alert, Text, View, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Api } from '../core/api';
import { useAccount } from '../core/context';
import { Profile, Summary } from '../core/model';
import {
  Button,
  Card,
  Choice,
  Info,
  Page,
  s,
  useInputs,
  useAction,
  message,
} from '../components/ui';

export function Login({ api }: { api: Api }) {
  const [register, toggle] = useState(false);
  const { v, field, set } = useInputs();
  const { run, busy } = useAction();
  async function submit() {
    const email = v.email?.trim(),
      password = v.password ?? '';
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
      throw new Error('Informe um e-mail válido.');
    if (register) {
      const name = v.name?.trim();
      if (!name || name.length < 2) throw new Error('Preencha o nome.');
      if (!/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{12,}$/.test(password))
        throw new Error('Use 12 ou mais caracteres com maiúscula, minúscula, número e símbolo.');
      await api.signIn('register', { name, email, password });
    } else {
      if (password.length < 8) throw new Error('Confira sua senha.');
      if (v.mfaCode && !/^\d{6}$/.test(v.mfaCode))
        throw new Error('O código do autenticador tem seis dígitos.');
      await api.signIn('login', { email, password, mfaCode: v.mfaCode || undefined });
    }
  }
  return (
    <Page title="Prontuário animal" tag="UPHR   /   HOMOLOGAÇÃO">
      <Text style={s.text}>
        Acompanhe o cuidado dos seus animais e compartilhe o histórico com o médico-veterinário.
      </Text>
      <Card>
        <Choice
          value={register ? 'new' : 'login'}
          options={{ login: 'Entrar', new: 'Criar conta' }}
          select={(key) => {
            if (!busy) {
              toggle(key === 'new');
              set({});
            }
          }}
        />
        {register && field('name', 'Nome', { textContentType: 'name' })}
        {field('email', 'E-mail', {
          autoCapitalize: 'none',
          keyboardType: 'email-address',
          textContentType: 'emailAddress',
        })}
        {field('password', 'Senha', {
          secureTextEntry: true,
          autoCapitalize: 'none',
          textContentType: register ? 'newPassword' : 'password',
        })}
        {register ? (
          <Text style={s.small}>
            Use 12 ou mais caracteres, incluindo letras maiúsculas e minúsculas, número e símbolo.
          </Text>
        ) : (
          field('mfaCode', 'Código do autenticador, se ativado', {
            keyboardType: 'number-pad',
            placeholder: '6 dígitos',
            maxLength: 6,
            textContentType: 'oneTimeCode',
          })
        )}
        <Button
          busy={busy}
          label={register ? 'Criar minha conta' : 'Entrar'}
          icon="arrow-forward"
          onPress={() => run(submit)}
        />
      </Card>
      <Info>
        Ambiente de teste. Use dados fictícios. O envio de e-mail de confirmação ainda depende do
        provedor de homologação.
      </Info>
    </Page>
  );
}

export function useProfile() {
  const { api } = useAccount();
  const [profile, set] = useState<{ security: Summary; vet: Profile }>(),
    [error, fail] = useState('');
  const [turn, again] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      fail('');
      set(undefined);
      Promise.all([api.call<Summary>('/account/security'), api.call<Profile>('/professionals/me')])
        .then(([security, vet]) => {
          if (alive) set({ security, vet });
        })
        .catch((e) => {
          if (alive) fail(message(e));
        });
      return () => {
        alive = false;
      };
    }, [api, turn]),
  );
  return { profile, error, refresh: () => again((i) => i + 1) };
}
export function Account() {
  const { api, user } = useAccount();
  const { profile, error, refresh } = useProfile();
  const { v, field, set } = useInputs();
  const { busy, run } = useAction();
  async function confirm() {
    const raw = v.token?.trim() ?? '';
    const token = raw.startsWith('https://') ? new URL(raw).searchParams.get('token') : raw;
    if (!token || !/^[A-Za-z0-9_-]{32,}$/.test(token))
      throw new Error('Cole o código de confirmação enviado ao seu e-mail.');
    const receipt = await api.confirmEmail(token);
    if (!receipt.verified) throw new Error('Confirmação pendente.');
    set({});
    refresh();
  }
  return (
    <Page back title="Minha conta">
      <Card title={user.name}>
        <Text style={s.text}>{user.email}</Text>
        {error ? (
          <>
            <Info alert>{error}</Info>
            <Button label="Recarregar" onPress={refresh} />
          </>
        ) : !profile ? (
          <ActivityIndicator />
        ) : (
          <>
            <Text style={s.label}>
              {profile.vet?.verificationStatus === 'VERIFIED'
                ? 'Médico-veterinário verificado · Tutor'
                : 'Tutor'}
            </Text>
            {profile.vet && profile.vet.verificationStatus !== 'VERIFIED' && (
              <Text style={s.small}>
                Perfil profissional{' '}
                {profile.vet.verificationStatus === 'PENDING' ? 'em análise' : 'não aprovado'}
              </Text>
            )}
            <Text style={s.small}>
              Autenticação em duas etapas {profile.security.mfaEnabled ? 'ativa' : 'inativa'}
            </Text>
            <Info alert={!profile.security.emailVerified}>
              {profile.security.emailVerified
                ? 'E-mail confirmado'
                : 'Falta confirmar o e-mail para compartilhar e acessar anexos.'}
            </Info>
          </>
        )}
      </Card>
      {!profile?.security.emailVerified && (
        <Card title="Confirmar e-mail">
          <Text style={s.small}>
            Solicite o código e cole aqui o código ou o link recebido. Se o serviço de e-mail
            estiver indisponível, a confirmação ficará pendente.
          </Text>
          <Button
            label="Solicitar código"
            kind="light"
            busy={busy}
            onPress={() =>
              run(async () => {
                const r = await api.post<{ alreadyVerified?: boolean }>(
                  '/account/email-verification/request',
                );
                if (r.alreadyVerified) refresh();
                else Alert.alert('Solicitação recebida', 'Verifique sua caixa de entrada.');
              })
            }
          />
          {field('token', 'Código de verificação', {
            autoCapitalize: 'none',
            secureTextEntry: true,
          })}
          <Button label="Confirmar e-mail" busy={busy} onPress={() => run(confirm)} />
        </Card>
      )}
      <Button
        label="Sair da conta"
        icon="log-out-outline"
        kind="danger"
        disabled={busy}
        onPress={() =>
          run(async () => {
            try {
              await api.logout();
            } catch {
              Alert.alert(
                'Verifique a sessão',
                'Não foi possível confirmar o encerramento completo da sessão.',
              );
            }
          })
        }
      />
    </Page>
  );
}
