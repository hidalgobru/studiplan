// Apoio aos testes de tela: um store sobre uma pasta de memória.
import { emptyData, serializeData, type AppData } from '../src/data/schema';
import { DataStore } from '../src/storage/dataStore';
import { DATA_FILE, MemoryFolder } from '../src/storage/folder';

export function memoryStore(extra: Partial<AppData> = {}) {
  const data: AppData = { ...emptyData(), ...extra };
  const folder = new MemoryFolder();
  folder.files.set(DATA_FILE, serializeData(data));
  return new DataStore({ folder, data, diskText: serializeData(data), debounceMs: 60_000 });
}
