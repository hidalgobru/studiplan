// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyData, parseData, serializeData, type AppData } from '../src/data/schema';
import { DataStore } from '../src/storage/dataStore';
import { DATA_FILE, MemoryFolder } from '../src/storage/folder';

/** Pasta de memória que conta escritas do arquivo principal e permite atrasar ou falhar partes. */
class SpyFolder extends MemoryFolder {
  writes = 0;
  failBackups = false;
  delayMs = 0;
  override async write(path: string, content: string): Promise<void> {
    if (this.failBackups && path.startsWith('backups/')) throw new Error('sem espaço');
    if (this.delayMs && path === DATA_FILE) await new Promise((r) => setTimeout(r, this.delayMs));
    if (path === DATA_FILE) this.writes++;
    await super.write(path, content);
  }
}

const initial = serializeData(emptyData());
const mark = (day: string) => (d: AppData) => ({ ...d, lastPlannedOn: day });
const savedDay = (folder: MemoryFolder, path = DATA_FILE) => {
  const parsed = parseData(folder.files.get(path)!);
  return parsed.kind === 'ok' ? parsed.data.lastPlannedOn : parsed.kind;
};
const copies = (folder: MemoryFolder, prefix: string) => [...folder.files.keys()].filter((p) => p.startsWith(`backups/${prefix}-`)).sort();

function setup(diskText: string | null = initial) {
  const folder = new SpyFolder();
  if (diskText !== null) folder.files.set(DATA_FILE, diskText);
  const store = new DataStore({ folder, data: emptyData(), diskText });
  return { folder, store };
}
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 10, 30, 10, 0, 0));
});
afterEach(() => vi.useRealTimers());

describe('gravação', () => {
  it('várias mudanças seguidas viram uma escrita só', async () => {
    const { folder, store } = setup();
    store.update(mark('2026-12-01'));
    store.update(mark('2026-12-02'));
    store.update(mark('2026-12-03'));
    expect(store.status).toEqual({ kind: 'saving' });
    await wait(500);
    expect(folder.writes).toBe(1);
    expect(savedDay(folder)).toBe('2026-12-03');
    expect(store.status).toEqual({ kind: 'saved', backupFailed: false });
  });
  it('mudança feita durante uma escrita lenta também é gravada', async () => {
    const { folder, store } = setup();
    folder.delayMs = 1000;
    store.update(mark('2026-12-01'));
    await wait(600);
    store.update(mark('2026-12-02'));
    await wait(5000);
    expect(savedDay(folder)).toBe('2026-12-02');
    expect(store.status.kind).toBe('saved');
  });
  it('avisa quem está inscrito', async () => {
    const { store } = setup();
    const kinds: string[] = [];
    const stop = store.subscribe(() => kinds.push(store.status.kind));
    store.update(mark('2026-12-01'));
    await wait(500);
    stop();
    expect(kinds).toContain('saving');
    expect(kinds.at(-1)).toBe('saved');
  });
  it('cria o arquivo quando ele ainda não existe', async () => {
    const { folder, store } = setup(null);
    store.update(mark('2026-12-01'));
    await wait(500);
    expect(savedDay(folder)).toBe('2026-12-01');
  });
});

describe('cópias de segurança', () => {
  it('a primeira gravação guarda o que havia ao abrir; depois, no máximo uma a cada 10 minutos', async () => {
    const { folder, store } = setup();
    store.update(mark('2026-12-01'));
    await wait(500);
    expect(copies(folder, 'studiplan')).toHaveLength(1);
    expect(folder.files.get(copies(folder, 'studiplan')[0]!)).toBe(initial);

    await wait(5 * 60_000);
    store.update(mark('2026-12-02'));
    await wait(500);
    expect(copies(folder, 'studiplan')).toHaveLength(1);

    await wait(5 * 60_000);
    store.update(mark('2026-12-03'));
    await wait(500);
    expect(copies(folder, 'studiplan')).toHaveLength(2);
    expect(savedDay(folder, copies(folder, 'studiplan')[1]!)).toBe('2026-12-03');
  });
  it('falha na cópia não impede a gravação, mas aparece no estado', async () => {
    const { folder, store } = setup();
    folder.failBackups = true;
    store.update(mark('2026-12-01'));
    await wait(500);
    expect(savedDay(folder)).toBe('2026-12-01');
    expect(store.status).toEqual({ kind: 'saved', backupFailed: true });
  });
});

describe('nunca perder dados', () => {
  it('arquivo alterado por fora: não sobrescreve e guarda a versão da tela', async () => {
    const { folder, store } = setup();
    const outside = serializeData({ ...emptyData(), lastPlannedOn: '2020-01-01' });
    folder.files.set(DATA_FILE, outside);
    store.update(mark('2026-12-01'));
    await wait(500);
    store.update(mark('2026-12-02'));
    await wait(1500);
    expect(store.status).toEqual({ kind: 'conflict' });
    expect(folder.files.get(DATA_FILE)).toBe(outside);
    expect(copies(folder, 'conflito')).toHaveLength(1);
    expect(savedDay(folder, copies(folder, 'conflito')[0]!)).toBe('2026-12-02');
  });
  it('arquivo apagado não é recriado em silêncio', async () => {
    const { folder, store } = setup();
    folder.files.delete(DATA_FILE);
    store.update(mark('2026-12-01'));
    await wait(500);
    expect(store.status).toEqual({ kind: 'error', reason: 'file-missing' });
    expect(folder.files.has(DATA_FILE)).toBe(false);
  });
  it('sem permissão: mantém a mudança e grava quando a permissão volta', async () => {
    const { folder, store } = setup();
    folder.failWith = new DOMException('negado', 'NotAllowedError');
    store.update(mark('2026-12-01'));
    await wait(500);
    expect(store.status).toEqual({ kind: 'error', reason: 'permission' });
    expect(store.data.lastPlannedOn).toBe('2026-12-01');
    folder.failWith = null;
    await store.flush();
    expect(savedDay(folder)).toBe('2026-12-01');
    expect(store.status.kind).toBe('saved');
  });
  it('dado inválido nunca chega ao arquivo', async () => {
    const { folder, store } = setup();
    store.update((d) => ({ ...d, lastPlannedOn: 'ontem' }));
    await wait(500);
    expect(store.status).toEqual({ kind: 'error', reason: 'invalid' });
    expect(folder.files.get(DATA_FILE)).toBe(initial);
  });
  it('sem mudanças, flush não escreve', async () => {
    const { folder, store } = setup();
    await store.flush();
    expect(folder.writes).toBe(0);
  });
});

describe('falhas nas cópias', () => {
  it('falha ao apagar cópias antigas não gera uma cópia por gravação nem alarme', async () => {
    const { folder, store } = setup();
    for (let i = 0; i < 25; i++) folder.files.set(`backups/studiplan-20260101-0000${String(i).padStart(2, '0')}.json`, initial);
    folder.remove = async () => {
      throw new Error('arquivo preso');
    };
    store.update(mark('2026-12-01'));
    await wait(500);
    store.update(mark('2026-12-02'));
    await wait(500);
    expect(copies(folder, 'studiplan')).toHaveLength(26);
    expect(store.status).toEqual({ kind: 'saved', backupFailed: false });
  });
  it('se a primeira cópia falhar, o estado encontrado ao abrir ainda é guardado depois', async () => {
    const { folder, store } = setup();
    folder.failBackups = true;
    store.update(mark('2026-12-01'));
    await wait(500);
    folder.failBackups = false;
    store.update(mark('2026-12-02'));
    await wait(500);
    expect(copies(folder, 'studiplan').map((p) => folder.files.get(p))).toEqual([initial]);
  });
});
