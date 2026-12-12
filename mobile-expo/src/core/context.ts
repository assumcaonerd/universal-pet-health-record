import { createContext, useContext } from 'react';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { Api, User } from './api';
export type Routes = {
  Home: undefined;
  Account: undefined;
  Edit: { id?: string };
  Pet: { id: string };
  Grants: { id: string };
  Vet: undefined;
};
export type Screen<T extends keyof Routes> = NativeStackScreenProps<Routes, T>;
export const Context = createContext<{ api: Api; user: User } | null>(null);
export const useAccount = () => useContext(Context)!;
