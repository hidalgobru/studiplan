// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { emptyData, serializeData } from '../src/data/schema';
import { DATA_FILE, MemoryFolder } from '../src/storage/folder';
import { Session, type PickedFolder, type SessionEnv } from '../src/session/session';

const good = serializeData({ ...emptyData(), lastPlannedOn: '2026-11-30' });
const backup = 'backups/studiplan-20261128-100000.json';

function picked(files: Record<string, string> = {}, options: { granted?: boolean; allow?: boolean } = {}) {
  const folder = new MemoryFolder();
  for (const [path, content] of Object.entries(files)) folder.files.set(path, content);
  const p: PickedFolder = {
    folder,
    hasPermission: async () => options.granted ?? false,
    requestPermission: async () => options.allow ?? true,
  };
  return { p, folder };
}

function setup(o: { remembered?: PickedFolder | null; pick?: PickedFolder | null; supported?: boolean; lock?: boolean } = {}) {
  const saved: PickedFolder[] = [];
  let locks = 0;
  const env: SessionEnv = {
    supported: o.supported ?? true,
    // Como no navegador: a mesma aba não consegue a trava duas vezes.
    acquireTabLock: async () => (o.lock ?? true) && ++locks === 1,
    pickFolder: async () => o.pick ?? null,
    remembered: { load: async () => o.remembered ?? null, save: async (p) => void saved.push(p) },
    now: () => new Date(2026, 10, 30, 10, 0, 0),
  };
  return { session: new Session(env), saved };
}

const ready = (session: Session) => {
  const state = session.state;
  if (state.kind !== 'ready') throw new Error(`estado: ${state.kind}`);
  return state;
};

describe('abertura', () => {
  it('navegador sem a API', async () => {
    const { session } = setup({ supported: false });
    await session.start();
    expect(session.state).toEqual({ kind: 'unsupported' });
  });
  it('segunda aba', async () => {
    const { session } = setup({ lock: false });
    await session.start();
    expect(session.state).toEqual({ kind: 'other-tab' });
  });
  it('primeira vez', async () => {
    const { session } = setup();
    await session.start();
    expect(session.state).toEqual({ kind: 'choose-folder' });
  });
  it('pasta lembrada pede um clique; se negado, continua pedindo', async () => {
    const { session } = setup({ remembered: picked({ [DATA_FILE]: good }, { allow: false }).p });
    await session.start();
    expect(session.state).toEqual({ kind: 'reauthorize', folderName: 'StudiPlan' });
    await session.reauthorize();
    expect(session.state.kind).toBe('reauthorize');
  });
  it('permissão concedida no clique abre os dados', async () => {
    const { session } = setup({ remembered: picked({ [DATA_FILE]: good }).p });
    await session.start();
    await session.reauthorize();
    expect(ready(session).store.data.lastPlannedOn).toBe('2026-11-30');
  });
  it('permissão já concedida abre direto', async () => {
    const { session } = setup({ remembered: picked({ [DATA_FILE]: good }, { granted: true }).p });
    await session.start();
    expect(session.state.kind).toBe('ready');
  });
});

describe('escolha da pasta', () => {
  it('pasta com dados existentes é carregada sem nenhuma escrita', async () => {
    const { p, folder } = picked({ [DATA_FILE]: good });
    const { session, saved } = setup({ pick: p });
    await session.start();
    await session.chooseFolder();
    expect(ready(session).store.data.lastPlannedOn).toBe('2026-11-30');
    expect([...folder.files]).toEqual([[DATA_FILE, good]]);
    expect(saved).toEqual([p]);
  });
  it('pasta vazia recebe o arquivo', async () => {
    const { p, folder } = picked();
    const { session } = setup({ pick: p });
    await session.start();
    await session.chooseFolder();
    expect(session.state.kind).toBe('ready');
    expect(folder.files.get(DATA_FILE)).toBe(serializeData(emptyData()));
  });
  it('cancelar o seletor não muda nada', async () => {
    const { session } = setup({ pick: null });
    await session.start();
    await session.chooseFolder();
    expect(session.state).toEqual({ kind: 'choose-folder' });
  });
  it('pasta lembrada que perdeu os dados não é recriada sozinha', async () => {
    const { p, folder } = picked({}, { granted: true });
    const { session } = setup({ remembered: p });
    await session.start();
    expect(session.state).toEqual({ kind: 'recover', reason: 'missing', folderName: 'StudiPlan', backup: null });
    expect(folder.files.size).toBe(0);
  });
});

describe('recuperação', () => {
  it('arquivo corrompido: restaurar abre o backup', async () => {
    const { p } = picked({ [DATA_FILE]: '{', [backup]: good });
    const { session, saved } = setup({ pick: p });
    await session.start();
    await session.chooseFolder();
    expect(session.state).toEqual({ kind: 'recover', reason: 'corrupt', folderName: 'StudiPlan', backup });
    expect(saved).toEqual([]);
    await session.restore();
    expect(ready(session).store.data.lastPlannedOn).toBe('2026-11-30');
    expect(saved).toEqual([p]);
  });
  it('começar do zero guarda o arquivo quebrado', async () => {
    const { p, folder } = picked({ [DATA_FILE]: 'quebrado{' });
    const { session } = setup({ pick: p });
    await session.start();
    await session.chooseFolder();
    await session.startFresh();
    expect(session.state.kind).toBe('ready');
    expect(folder.files.get('backups/corrompido-20261130-100000.json')).toBe('quebrado{');
  });
  it('versão mais nova', async () => {
    const { session, saved } = setup({ pick: picked({ [DATA_FILE]: '{"schemaVersion":9}' }).p });
    await session.start();
    await session.chooseFolder();
    expect(session.state).toEqual({ kind: 'newer-version' });
    expect(saved).toEqual([]);
  });
  it('falha de leitura vira mensagem em português, e dá para tentar de novo', async () => {
    const { p, folder } = picked({ [DATA_FILE]: good }, { granted: true });
    folder.failWith = new Error('boom');
    const { session } = setup({ remembered: p });
    await session.start();
    expect(session.state).toMatchObject({ kind: 'error', message: expect.stringContaining('Não foi possível') });
    folder.failWith = null;
    await session.start();
    expect(session.state.kind).toBe('ready');
  });
});

describe('com o app aberto', () => {
  async function opened() {
    const { p, folder } = picked({ [DATA_FILE]: good });
    const { session } = setup({ pick: p });
    await session.start();
    await session.chooseFolder();
    return { session, folder, store: ready(session).store };
  }
  const outside = serializeData({ ...emptyData(), lastPlannedOn: '2020-01-01' });

  it('recarregar após conflito guarda a versão da tela e lê o arquivo', async () => {
    const { session, folder, store } = await opened();
    folder.files.set(DATA_FILE, outside);
    store.update((d) => ({ ...d, lastPlannedOn: '2026-12-01' }));
    await store.flush();
    expect(await session.reload()).toBe(true);
    expect(ready(session).store.data.lastPlannedOn).toBe('2020-01-01');
    expect(folder.files.get('backups/conflito-20261130-100000.json')).toContain('2026-12-01');
  });
  it('não recarrega se não conseguir guardar a versão da tela', async () => {
    const { session, folder, store } = await opened();
    folder.failWith = new DOMException('negado', 'NotAllowedError');
    store.update((d) => ({ ...d, lastPlannedOn: '2026-12-01' }));
    await store.flush();
    expect(await session.reload()).toBe(false);
    expect(ready(session).store).toBe(store);
  });
  it('permitir de novo grava o que estava pendente', async () => {
    const { session, folder, store } = await opened();
    folder.failWith = new DOMException('negado', 'NotAllowedError');
    store.update((d) => ({ ...d, lastPlannedOn: '2026-12-01' }));
    await store.flush();
    folder.failWith = null;
    await session.grantPermission();
    expect(store.status.kind).toBe('saved');
    expect(folder.files.get(DATA_FILE)).toContain('2026-12-01');
  });
});

describe('recuperar o que estava na tela e trocar de pasta', () => {
  async function openedWith(next: PickedFolder | null) {
    const first = picked({ [DATA_FILE]: good, [backup]: good });
    const picks: Array<PickedFolder | null> = [first.p, next];
    const saved: PickedFolder[] = [];
    const session = new Session({
      supported: true,
      acquireTabLock: async () => true,
      pickFolder: async () => picks.shift() ?? null,
      remembered: { load: async () => null, save: async (p) => void saved.push(p) },
      now: () => new Date(2026, 10, 30, 10, 0, 0),
    });
    await session.start();
    await session.chooseFolder();
    return { session, folder: first.folder, store: ready(session).store, saved };
  }
  const change = (d: ReturnType<typeof emptyData>) => ({ ...d, lastPlannedOn: '2026-12-01' });

  it('arquivo apagado: recarregar e restaurar traz a última mudança', async () => {
    const { session, folder, store } = await openedWith(null);
    folder.files.delete(DATA_FILE);
    store.update(change);
    await store.flush();
    await session.reload();
    await session.restore();
    expect(ready(session).store.data.lastPlannedOn).toBe('2026-12-01');
  });
  it('trocar de pasta grava o pendente e abre a outra', async () => {
    const other = picked({ [DATA_FILE]: good });
    const { session, folder, store, saved } = await openedWith(other.p);
    store.update(change);
    await session.chooseFolder();
    expect(folder.files.get(DATA_FILE)).toContain('2026-12-01');
    expect(ready(session).store).not.toBe(store);
    expect(saved.at(-1)).toBe(other.p);
  });
  it('cancelar a troca mantém tudo como está', async () => {
    const { session, store } = await openedWith(null);
    await session.chooseFolder();
    expect(ready(session).store).toBe(store);
  });
  it('não troca de pasta se a mudança pendente não puder ser guardada', async () => {
    const { session, folder, store } = await openedWith(picked().p);
    folder.failWith = new DOMException('negado', 'NotAllowedError');
    store.update(change);
    await session.chooseFolder();
    expect(ready(session).store).toBe(store);
  });
});
