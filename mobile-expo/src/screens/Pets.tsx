import React, { useState, useCallback } from 'react';
import { Pressable, View, Text, ActivityIndicator } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Screen, useAccount } from '../core/context';
import { Pet, species, birthday } from '../core/model';
import { petFields } from '../core/forms';
import {
  Badge,
  Icon,
  Card,
  Button,
  Choice,
  Info,
  Page,
  s,
  color,
  useAction,
  useInputs,
  message,
} from '../components/ui';
import { useProfile } from './Account';

export function Home({ navigation }: Screen<'Home'>) {
  const { api, user } = useAccount();
  const { profile, error, refresh } = useProfile();
  const [pets, set] = useState<Pet[]>(),
    [fail, setFail] = useState(''),
    [turn, again] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      setFail('');
      api
        .call<Pet[]>('/pets')
        .then((list) => {
          if (alive) set(list);
        })
        .catch((e) => {
          if (alive) setFail(message(e));
        });
      return () => {
        alive = false;
      };
    }, [api, turn]),
  );
  const verified = profile?.vet?.verificationStatus === 'VERIFIED';
  return (
    <Page
      title="Meus animais"
      tag="UPHR   /   PREVIEW"
      side={
        <Button
          kind="plain"
          label="Conta"
          icon="person-circle-outline"
          onPress={() => navigation.navigate('Account')}
        />
      }
    >
      <View style={{ backgroundColor: color.ink, padding: 20, gap: 12, borderRadius: 22 }}>
        <Text style={[s.tag, { color: '#8CEBD0' }]}>
          {verified ? 'MÉDICO-VETERINÁRIO VERIFICADO' : 'TUTOR'}
        </Text>
        <Text style={[s.h2, { color: 'white' }]}>Olá, {user.name.split(' ')[0]}!</Text>
        <Text style={{ fontSize: 15, lineHeight: 21, color: '#D3E9EB' }}>
          Escolha um animal para consultar o prontuário, ver as vacinas ou compartilhar o histórico.
        </Text>
        <Button
          label="Cadastrar animal"
          icon="add-circle-outline"
          kind="light"
          onPress={() => navigation.navigate('Edit', {})}
        />
      </View>
      {fail || error ? (
        <>
          <Info alert>{fail || error}</Info>
          <Button
            kind="light"
            label="Tentar novamente"
            onPress={() => {
              refresh();
              again((i) => i + 1);
            }}
          />
        </>
      ) : null}
      {profile && !profile.security.emailVerified && (
        <Button
          icon="mail-outline"
          label="Confirmar meu e-mail"
          kind="light"
          onPress={() => navigation.navigate('Account')}
        />
      )}
      {!pets && !fail ? (
        <ActivityIndicator />
      ) : pets?.length === 0 ? (
        <Card title="Seu primeiro cadastro">
          <Text style={s.small}>
            Cadastre um animal fictício para iniciar os testes. Você pode adicionar o microchip
            depois.
          </Text>
        </Card>
      ) : (
        pets?.map((p) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            onPress={() => navigation.navigate('Pet', { id: p.id })}
            style={({ pressed }) => [s.row, s.card, { opacity: pressed ? 0.6 : 1 }]}
          >
            <Badge name="paw-outline" />
            <View style={[s.grow, { gap: 4 }]}>
              <Text style={s.h2}>{p.name}</Text>
              <Text style={s.small}>
                {[species[p.species], p.breed, p.sex].filter(Boolean).join(' · ')}
              </Text>
              {p.microchip && <Text style={s.small}>Chip {p.microchip}</Text>}
            </View>
            <Icon name="chevron-forward" />
          </Pressable>
        ))
      )}
      <Card>
        <View style={s.row}>
          <Icon name="medkit-outline" />
          <Text style={s.h2}>Acesso profissional</Text>
        </View>
        <Text style={s.small}>
          {verified
            ? 'Abra uma autorização temporária do tutor.'
            : 'A leitura exige e-mail confirmado e perfil veterinário verificado pelo servidor.'}
        </Text>
        <Button
          icon="qr-code-outline"
          label="Ler código do tutor"
          disabled={!verified || !profile?.security.emailVerified}
          onPress={() => navigation.navigate('Vet')}
        />
      </Card>
    </Page>
  );
}
export function Edit({ navigation, route }: Screen<'Edit'>) {
  const { api } = useAccount();
  const { id } = route.params;
  const { field, v, set, change } = useInputs({ species: 'DOG' });
  const [ready, mark] = useState(!id),
    [hadDate, had] = useState(false),
    [error, fail] = useState('');
  const { busy, run } = useAction();
  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      let alive = true;
      api
        .call<Pet>('/pets/' + id)
        .then((p) => {
          if (!alive) return;
          set({
            name: p.name,
            species: p.species,
            sex: p.sex ?? '',
            breed: p.breed ?? '',
            coat: p.coat ?? '',
            microchip: p.microchip ?? '',
            birthDate: birthday(p.birthDate),
            chronicConditions: p.chronicConditions ?? '',
          });
          had(!!p.birthDate);
          mark(true);
        })
        .catch((e) => {
          if (alive) fail(message(e));
        });
      return () => {
        alive = false;
      };
    }, [id, api, set]),
  );
  async function save() {
    if (hadDate && !v.birthDate)
      throw new Error(
        'Este servidor permite alterar o nascimento, mas exige manter uma data cadastrada.',
      );
    const body = petFields(v, !!id);
    const p = await api.call<Pet>(id ? '/pets/' + id : '/pets', id ? 'PATCH' : 'POST', body);
    if (!navigation.isFocused()) return;
    if (id) navigation.goBack();
    else navigation.replace('Pet', { id: p.id });
  }
  return (
    <Page title={id ? 'Editar animal' : 'Novo animal'} back>
      {error ? (
        <Info alert>{error}</Info>
      ) : !ready ? (
        <ActivityIndicator />
      ) : (
        <>
          <Card>
            {field('name', 'Nome do animal *')}
            <Text style={s.label}>Espécie *</Text>
            <Choice options={species} value={v.species} select={change('species')} />
            {field('breed', 'Raça')}
            {field('sex', 'Sexo', { maxLength: 40 })}
            {field('coat', 'Pelagem', { maxLength: 120 })}
            {field('birthDate', 'Nascimento', {
              placeholder: 'DD/MM/AAAA',
              keyboardType: 'numbers-and-punctuation',
            })}
            {field('microchip', 'Microchip', {
              placeholder: '15 dígitos',
              keyboardType: 'number-pad',
            })}
            <Text style={s.small}>
              Use os 15 dígitos para permitir a conferência no acesso veterinário.
            </Text>
            {field('chronicConditions', 'Condições crônicas', { multiline: true, maxLength: 2000 })}
          </Card>
          <Button label="Salvar cadastro" icon="checkmark" busy={busy} onPress={() => run(save)} />
        </>
      )}
    </Page>
  );
}
