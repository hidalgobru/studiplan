import { useSyncExternalStore } from 'react';
import type { AppData } from '../data/schema';
import type { DataStore } from '../storage/dataStore';

/** Os dados atuais; o componente redesenha quando eles mudam. */
export function useData(store: DataStore): AppData {
  return useSyncExternalStore(store.subscribe, () => store.data);
}
