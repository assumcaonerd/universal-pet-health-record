import React, { useRef, useState, ReactNode } from 'react';
import {
  View,
  Text,
  TextInput,
  TextInputProps,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  ActivityIndicator,
  StyleSheet,
  Platform,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useNavigation } from '@react-navigation/native';
import { Inputs } from '../core/forms';
export type IconName = React.ComponentProps<typeof Ionicons>['name'];
export const color = {
  ink: '#123647',
  sub: '#486674',
  green: '#006E63',
  mint: '#D8F4EB',
  sheet: '#F2F7F7',
  line: '#DCE7E8',
  red: '#A02637',
  pink: '#FDE6E9',
};
export const s = StyleSheet.create({
  grow: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, alignItems: 'center' },
  group: { gap: 12 },
  h1: { fontSize: 30, letterSpacing: -0.9, fontWeight: '800', color: color.ink },
  h2: { fontSize: 19, letterSpacing: -0.35, fontWeight: '700', color: color.ink },
  label: { fontSize: 14, fontWeight: '600', color: color.ink },
  text: { fontSize: 16, lineHeight: 23, color: color.ink },
  small: { fontSize: 14, lineHeight: 20, color: color.sub },
  tag: { fontSize: 11, letterSpacing: 1.2, fontWeight: '800', color: color.green },
  card: {
    padding: 17,
    gap: 12,
    borderRadius: 20,
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: color.line,
  },
  btn: {
    borderRadius: 15,
    minHeight: 48,
    paddingVertical: 11,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    flexDirection: 'row',
  },
  input: {
    borderRadius: 13,
    fontSize: 16,
    color: color.ink,
    backgroundColor: '#FFF',
    borderWidth: 1.3,
    borderColor: '#BCD0D4',
    minHeight: 48,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
});
export function Icon({
  name,
  size = 21,
  tint = color.green,
}: {
  name: IconName;
  size?: number;
  tint?: string;
}) {
  return <Ionicons name={name} size={size} color={tint} />;
}
export function Badge({
  name,
  tint = color.green,
  bg = color.mint,
}: {
  name: IconName;
  tint?: string;
  bg?: string;
}) {
  return (
    <View style={{ borderRadius: 16, backgroundColor: bg, padding: 12, alignSelf: 'center' }}>
      <Icon name={name} tint={tint} size={24} />
    </View>
  );
}
export function Page({
  children,
  title,
  tag = 'UPHR  /  PREVIEW',
  back = false,
  side,
}: {
  children: ReactNode;
  title: string;
  tag?: string;
  back?: boolean;
  side?: ReactNode;
}) {
  const nav = useNavigation();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: color.sheet }}>
      <KeyboardAvoidingView style={s.grow} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[s.row, { paddingHorizontal: 19, paddingVertical: 6 }]}>
          {back ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Voltar"
              onPress={() => nav.goBack()}
              style={{ padding: 10, borderRadius: 14, backgroundColor: '#fff' }}
            >
              <Icon name="chevron-back" />
            </Pressable>
          ) : (
            <Badge name="paw" bg={color.green} tint="white" />
          )}
          <Text style={[s.tag, s.grow]}>{tag}</Text>
          {side}
        </View>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          contentContainerStyle={{
            width: '100%',
            maxWidth: 680,
            alignSelf: 'center',
            padding: 19,
            gap: 15,
            paddingBottom: 50,
          }}
        >
          <Text accessibilityRole="header" style={s.h1}>
            {title}
          </Text>
          {children}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
export function Card({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <View style={s.card}>
      {title ? <Text style={s.h2}>{title}</Text> : null}
      {children}
    </View>
  );
}
export function Info({ children, alert = false }: { children: ReactNode; alert?: boolean }) {
  const tint = alert ? color.red : color.green;
  return (
    <View
      style={[
        s.row,
        { padding: 13, backgroundColor: alert ? color.pink : color.mint, borderRadius: 15 },
      ]}
    >
      <Icon name={alert ? 'alert-circle-outline' : 'information-circle-outline'} tint={tint} />
      <Text style={[s.small, s.grow, { color: tint, fontWeight: '600' }]}>{children}</Text>
    </View>
  );
}
export function Button({
  label,
  icon,
  onPress,
  busy = false,
  disabled = false,
  kind = 'primary',
}: {
  label: string;
  icon?: IconName;
  onPress: () => void;
  busy?: boolean;
  disabled?: boolean;
  kind?: 'primary' | 'light' | 'danger' | 'plain';
}) {
  const tint = kind === 'danger' ? color.red : kind === 'primary' ? '#FFF' : color.green;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={busy || disabled}
      style={({ pressed }) => [
        s.btn,
        {
          backgroundColor: {
            primary: color.green,
            light: color.mint,
            danger: color.pink,
            plain: 'transparent',
          }[kind],
          opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
        },
      ]}
      onPress={onPress}
    >
      {busy ? (
        <ActivityIndicator color={tint} />
      ) : icon ? (
        <Icon name={icon} tint={tint} size={19} />
      ) : null}
      <Text
        style={{ color: tint, fontWeight: '700', fontSize: 15, flexShrink: 1, textAlign: 'center' }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const [focus, set] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor="#6C828A"
        autoCorrect={false}
        onFocus={() => set(true)}
        onBlur={() => set(false)}
        {...props}
        style={[
          s.input,
          props.multiline && { minHeight: 80, textAlignVertical: 'top' },
          focus && { borderColor: color.green },
          props.style,
        ]}
      />
    </View>
  );
}
export function Choice({
  value,
  options,
  select,
}: {
  value: string;
  options: Record<string, string>;
  select: (key: string) => void;
}) {
  return (
    <View style={s.wrap}>
      {Object.entries(options).map(([k, label]) => (
        <Pressable
          accessibilityRole="button"
          key={k}
          accessibilityState={{ selected: k === value }}
          onPress={() => select(k)}
          style={{
            borderRadius: 22,
            backgroundColor: k === value ? color.ink : '#E4EDEE',
            minHeight: 42,
            paddingHorizontal: 14,
            justifyContent: 'center',
          }}
        >
          <Text style={[s.label, { color: k === value ? 'white' : color.ink }]}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}
export function useInputs(init: Inputs = {}) {
  const [v, set] = useState<Inputs>(init);
  const change = (key: string) => (x: string) => set((old) => ({ ...old, [key]: x }));
  const field = (key: string, label: string, opts: TextInputProps = {}) => (
    <Field key={key} label={label} value={v[key] ?? ''} onChangeText={change(key)} {...opts} />
  );
  return { v, set, change, field };
}
export function message(e: unknown) {
  return e instanceof Error && !/https?:|file:|content:/i.test(e.message)
    ? e.message
    : 'Operação não concluída. Confira a conexão e as permissões.';
}
export function useAction() {
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function run(fn: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      Alert.alert('UPHR Preview', message(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return { run, busy };
}
