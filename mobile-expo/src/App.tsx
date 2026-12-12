import React, { useState, useEffect } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { fetch } from 'expo/fetch';
import * as SecureStore from 'expo-secure-store';
import { randomUUID } from 'expo-crypto';
import { clearPreviews } from './core/files';
import { Api, User } from './core/api';
import { Context, Routes } from './core/context';
import { Login, Account } from './screens/Account';
import { Home, Edit } from './screens/Pets';
import { PetScreen } from './screens/Chart';
import { Grants } from './screens/Grants';
import { Vet } from './screens/Vet';
import { Button, color, s, message } from './components/ui';

const Stack = createNativeStackNavigator<Routes>();
const key = 'uphr.preview.auth.v1';
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const vault = {
  read: () => SecureStore.getItemAsync(key),
  write: (raw: string) => SecureStore.setItemAsync(key, raw, options),
  clear: () => SecureStore.deleteItemAsync(key),
};
export default function App() {
  const [api, setApi] = useState<Api>();
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState(''),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let alive = true;
    async function init() {
      clearPreviews();
      const idKey = 'uphr.preview.device';
      let id = await SecureStore.getItemAsync(idKey);
      if (!id) {
        id = randomUUID();
        await SecureStore.setItemAsync(idKey, id, options);
      }
      const client = new Api(
        process.env.EXPO_PUBLIC_API_URL,
        vault,
        fetch,
        (u) => {
          if (alive) setUser(u);
        },
        id,
      );
      await client.restore();
      if (alive) setApi(client);
    }
    init().catch((e) => {
      if (alive) setError(message(e));
    });
    return () => {
      alive = false;
    };
  }, [attempt]);
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <NavigationContainer>
        {!api ? (
          <View style={{ flex: 1, gap: 20, justifyContent: 'center', padding: 28 }}>
            {error ? (
              <>
                <Text style={s.text}>{error}</Text>
                <Button
                  label="Tentar novamente"
                  onPress={() => {
                    setError('');
                    retry(attempt + 1);
                  }}
                />
              </>
            ) : (
              <ActivityIndicator color={color.green} />
            )}
          </View>
        ) : !user ? (
          <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="Home">{() => <Login api={api} />}</Stack.Screen>
          </Stack.Navigator>
        ) : (
          <Context.Provider key={user.id} value={{ user, api }}>
            <Stack.Navigator
              screenOptions={{ headerShown: false, contentStyle: { backgroundColor: color.sheet } }}
            >
              <Stack.Screen name="Home" component={Home} />
              <Stack.Screen name="Account" component={Account} />
              <Stack.Screen name="Edit" component={Edit} />
              <Stack.Screen name="Pet" component={PetScreen} />
              <Stack.Screen name="Grants" component={Grants} />
              <Stack.Screen name="Vet" component={Vet} />
            </Stack.Navigator>
          </Context.Provider>
        )}
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
