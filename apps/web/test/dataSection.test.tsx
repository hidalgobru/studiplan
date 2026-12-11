// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyData, parseData, serializeData, type AppData } from '../src/data/schema';
import { todayOf } from '../src/domain/clock';
import type { Session } from '../src/session/session';
import type { DataStore } from '../src/storage/dataStore';
import { DATA_FILE, MemoryFolder } from '../src/storage/folder';
import { App } from '../src/ui/App';
import { CoursesPage } from '../src/ui/CoursesPage';
import { SaveStatus } from '../src/ui/SaveStatus';
import { memoryStore } from './helpers';

let downloads: { name: string; blob: Blob }[] = [];

beforeEach(() => {
  downloads = [];
  let last: Blob;
  URL.createObjectURL = (blob: Blob | MediaSource) => {
    last = blob as Blob;
    return 'blob:x';
  };
  URL.revokeObjectURL = () => {};
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    downloads.push({ name: this.download, blob: last });
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const text = () => document.body.textContent ?? '';
const done = { onboardingCompletedAt: '2026-11-30T12:00:00.000Z' };
const course = { id: 'c', periodId: null, name: 'Física', color: '#5b3cc4', professor: '', materials: [], archivedAt: null };
const other: AppData = { ...emptyData(), ...done, courses: [course], settings: { ...emptyData().settings, dailyCapMinutes: 360 } };

async function settings() {
  const store = memoryStore(done);
  const state = { kind: 'ready' as const, store, folderName: 'x' };
  render(<App session={{ state, subscribe: () => () => {} } as unknown as Session} />);
  await click('Configurações');
  await userEvent.click(screen.getByRole('tab', { name: 'Seus dados' }));
  return { store, folder: store.folder as MemoryFolder };
}
const choose = async (content: string) => {
  await userEvent.upload(screen.getByLabelText('Importar arquivo'), new File([content], 'x.json'), { applyAccept: false });
};
const copies = (folder: MemoryFolder) => [...folder.files.keys()].filter((p) => p.startsWith('backups/importacao-'));

describe('seus dados', () => {
  it('exportar baixa os dados como estão', async () => {
    const { store } = await settings();
    expect(text()).toContain('não inclui os materiais');
    await click('Exportar');
    expect(downloads[0]!.name).toBe(`studiplan-${todayOf(new Date())}.json`);
    const parsed = parseData(await downloads[0]!.blob.text());
    expect(parsed).toEqual({ kind: 'ok', data: store.data });
  });
  it('importar pede confirmação, guarda os dados atuais, troca e recomeça a tela', async () => {
    const { store, folder } = await settings();
    const before = serializeData(store.data);
    const id = store.id;
    await choose(serializeData(other));
    expect(text()).toContain('Os dados atuais serão substituídos; uma cópia fica em backups.');
    expect(store.data.courses).toEqual([]);
    await act(() => click('Substituir os dados'));
    expect(store.data.courses).toEqual([course]);
    expect(store.id).not.toBe(id);
    expect(copies(folder)).toHaveLength(1);
    expect(folder.files.get(copies(folder)[0]!)).toBe(before);
    expect(folder.files.get(DATA_FILE)).toBe(serializeData(store.data));
    expect(text()).toContain('Dados importados.');
    expect(screen.getByRole('tab', { name: 'Seus dados', selected: true })).toBeTruthy();
    await userEvent.click(screen.getByRole('tab', { name: 'Planejamento' }));
    expect(screen.getByLabelText<HTMLInputElement>('Máximo de estudo por dia (horas)').value).toBe('6');
  });
  it.each([
    ['isto não é json', 'Este arquivo não é uma cópia de dados do StudiPlan. Nada foi alterado.'],
    ['{"schemaVersion": 99}', 'Este arquivo é de uma versão mais nova do StudiPlan. Nada foi alterado.'],
  ])('arquivo %s não muda nada', async (content, message) => {
    const { store, folder } = await settings();
    const before = store.data;
    await choose(content);
    expect(await screen.findByText(message)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Substituir os dados' })).toBeNull();
    expect(store.data).toBe(before);
    expect(copies(folder)).toEqual([]);
  });
  it('cancelar não muda nada', async () => {
    const { store, folder } = await settings();
    const before = store.data;
    await choose(serializeData(other));
    await click('Cancelar');
    expect(store.data).toBe(before);
    expect(copies(folder)).toEqual([]);
  });
  it('sem conseguir guardar a cópia, não troca', async () => {
    const { store, folder } = await settings();
    const before = store.data;
    await choose(serializeData(other));
    folder.failWith = new Error('disco cheio');
    await act(() => click('Substituir os dados'));
    expect(store.data).toBe(before);
    expect(text()).toContain('Não consegui guardar uma cópia dos dados atuais, então nada foi importado.');
  });
  it('com erro de gravação dá para baixar uma cópia', async () => {
    const store: DataStore = memoryStore();
    (store.folder as MemoryFolder).failWith = new Error('sem acesso');
    render(<SaveStatus store={store} onReload={async () => true} onGrantPermission={async () => {}} />);
    expect(screen.queryByRole('button', { name: 'Baixar uma cópia' })).toBeNull();
    await act(async () => {
      store.update((d) => ({ ...d, courses: [course] }));
      await store.flush();
    });
    await click('Baixar uma cópia');
    expect(await downloads[0]!.blob.text()).toBe(serializeData(store.data));
  });
  it('remover um material nunca apaga arquivo fora de materiais/', async () => {
    const material = { kind: 'file' as const, id: 'm', name: 'dados', path: DATA_FILE };
    const store = memoryStore({ courses: [{ ...course, materials: [material] }] });
    render(<CoursesPage store={store} />);
    await click('Materiais de Física (1)');
    await click('Remover dados');
    await act(() => click('Confirmar remoção'));
    expect(store.data.courses[0]!.materials).toEqual([]);
    expect((store.folder as MemoryFolder).files.has(DATA_FILE)).toBe(true);
  });
});
