// Leitura do studiplan.json e recuperação a partir das cópias.
import { parseData, type AppData } from '../data/schema';
import { stampName } from './backups';
import { BACKUP_DIR, DATA_FILE, type Folder } from './folder';

export type LoadResult =
  | { kind: 'ok'; data: AppData; text: string }
  | { kind: 'empty' } // sem arquivo e sem cópia válida
  | { kind: 'missing'; backup: string } // sem arquivo, mas há cópia válida
  | { kind: 'corrupt'; backup: string | null }
  | { kind: 'newer' };

export async function loadData(folder: Folder): Promise<LoadResult> {
  const text = await folder.read(DATA_FILE);
  if (text === null) {
    const backup = await latestValidBackup(folder);
    return backup ? { kind: 'missing', backup } : { kind: 'empty' };
  }
  const parsed = parseData(text);
  if (parsed.kind === 'ok') return { kind: 'ok', data: parsed.data, text };
  if (parsed.kind === 'newer') return { kind: 'newer' };
  return { kind: 'corrupt', backup: await latestValidBackup(folder) };
}

async function latestValidBackup(folder: Folder): Promise<string | null> {
  const names = await folder.list(BACKUP_DIR);
  // O nome começa com a data, então a ordem alfabética invertida é da mais nova para a mais antiga.
  for (const name of names.filter((n) => n.startsWith('studiplan-')).sort().reverse()) {
    const text = await folder.read(`${BACKUP_DIR}/${name}`);
    if (text !== null && parseData(text).kind === 'ok') return `${BACKUP_DIR}/${name}`;
  }
  return null;
}

/** Guarda o arquivo atual (se houver) antes de substituí-lo por algo que não veio dele. */
export async function keepBrokenFile(folder: Folder, now: Date): Promise<void> {
  const current = await folder.read(DATA_FILE);
  if (current !== null) await folder.write(stampName('corrompido', now), current);
}

export async function restoreBackup(folder: Folder, backup: string, now: Date): Promise<{ data: AppData; text: string }> {
  const text = await folder.read(backup);
  const parsed = text === null ? null : parseData(text);
  if (text === null || parsed?.kind !== 'ok') throw new Error('A cópia escolhida não pôde ser lida.');
  await keepBrokenFile(folder, now);
  await folder.write(DATA_FILE, text);
  return { data: parsed.data, text };
}
