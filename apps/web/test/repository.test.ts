// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { emptyData, serializeData } from '../src/data/schema';
import { DATA_FILE, MemoryFolder } from '../src/storage/folder';
import { loadData, restoreBackup } from '../src/storage/repository';

const good = serializeData({ ...emptyData(), lastPlannedOn: '2026-11-30' });
const older = 'backups/studiplan-20261128-100000.json';
const newer = 'backups/studiplan-20261129-100000.json';
const folderWith = (files: Record<string, string>) => {
  const folder = new MemoryFolder();
  for (const [path, content] of Object.entries(files)) folder.files.set(path, content);
  return folder;
};

describe('leitura dos dados', () => {
  it('pasta vazia', async () => {
    expect(await loadData(new MemoryFolder())).toEqual({ kind: 'empty' });
  });
  it('arquivo válido volta com o mesmo texto', async () => {
    expect(await loadData(folderWith({ [DATA_FILE]: good }))).toMatchObject({ kind: 'ok', text: good, data: { lastPlannedOn: '2026-11-30' } });
  });
  it('arquivo vazio aponta o backup válido mais recente', async () => {
    const folder = folderWith({ [DATA_FILE]: '', [older]: good, [newer]: '{' });
    expect(await loadData(folder)).toEqual({ kind: 'corrupt', backup: older });
  });
  it('arquivo corrompido sem backup válido', async () => {
    expect(await loadData(folderWith({ [DATA_FILE]: '{' }))).toEqual({ kind: 'corrupt', backup: null });
  });
  it('arquivo sumiu, mas há backup', async () => {
    expect(await loadData(folderWith({ [older]: good, [newer]: good }))).toEqual({ kind: 'missing', backup: newer });
  });
  it('versão mais nova não é tocada', async () => {
    const folder = folderWith({ [DATA_FILE]: '{"schemaVersion":2}' });
    expect(await loadData(folder)).toEqual({ kind: 'newer' });
    expect([...folder.files]).toEqual([[DATA_FILE, '{"schemaVersion":2}']]);
  });
  it('restaurar guarda o arquivo quebrado e grava o backup', async () => {
    const folder = folderWith({ [DATA_FILE]: 'quebrado{', [older]: good });
    const restored = await restoreBackup(folder, older, new Date(2026, 10, 30, 9, 0, 0));
    expect(restored.text).toBe(good);
    expect(folder.files.get(DATA_FILE)).toBe(good);
    expect(folder.files.get('backups/corrompido-20261130-090000.json')).toBe('quebrado{');
  });
  it('restaurar um backup inválido não mexe em nada', async () => {
    const folder = folderWith({ [DATA_FILE]: 'quebrado{', [older]: '{' });
    await expect(restoreBackup(folder, older, new Date())).rejects.toThrow();
    expect(folder.files.get(DATA_FILE)).toBe('quebrado{');
    expect(folder.files.size).toBe(2);
  });
});

describe('cópias guardadas antes de recarregar', () => {
  it('a mais recente é oferecida mesmo sendo de conflito', async () => {
    const conflict = 'backups/conflito-20261129-110000.json';
    expect(await loadData(folderWith({ [older]: good, [newer]: good, [conflict]: good }))).toEqual({ kind: 'missing', backup: conflict });
  });
  it('uma cópia de conflito antiga não passa na frente', async () => {
    const conflict = 'backups/conflito-20261101-110000.json';
    expect(await loadData(folderWith({ [newer]: good, [conflict]: good }))).toEqual({ kind: 'missing', backup: newer });
  });
});
