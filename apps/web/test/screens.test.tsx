// @vitest-environment jsdom
import { act, cleanup, render, screen, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { emptyData, serializeData } from '../src/data/schema';
import type { Session, SessionState } from '../src/session/session';
import { DataStore } from '../src/storage/dataStore';
import { DATA_FILE, MemoryFolder } from '../src/storage/folder';
import { App } from '../src/ui/App';

afterEach(cleanup);

function stubSession(state: SessionState) {
  const stub = {
    state,
    subscribe: () => () => {},
    start: vi.fn(async () => {}),
    chooseFolder: vi.fn(async () => {}),
    reauthorize: vi.fn(async () => {}),
    restore: vi.fn(async () => {}),
    startFresh: vi.fn(async () => {}),
    reload: vi.fn(async () => true),
    grantPermission: vi.fn(async () => {}),
  };
  return { stub, session: stub as unknown as Session };
}

/** App aberto, com as boas-vindas já concluídas. */
function opened() {
  const data = { ...emptyData(), onboardingCompletedAt: '2026-11-30T12:00:00.000Z' };
  const folder = new MemoryFolder();
  folder.files.set(DATA_FILE, serializeData(data));
  const store = new DataStore({ folder, data, diskText: serializeData(data), debounceMs: 60_000 });
  const { stub, session } = stubSession({ kind: 'ready', store, folderName: 'StudiPlan' });
  render(<App session={session} />);
  return { folder, store, stub };
}

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));

describe('telas de abertura', () => {
  const cases: Array<[SessionState, string]> = [
    [{ kind: 'loading' }, 'Abrindo…'],
    [{ kind: 'unsupported' }, 'Abra o StudiPlan no Google Chrome ou no Microsoft Edge.'],
    [{ kind: 'other-tab' }, 'O StudiPlan já está aberto em outra aba.'],
    [{ kind: 'choose-folder' }, 'Escolha onde guardar seus dados'],
    [{ kind: 'newer-version' }, 'versão mais nova'],
    [{ kind: 'error', message: 'Não foi possível ler a pasta de dados.' }, 'Não foi possível ler a pasta de dados.'],
  ];
  it.each(cases)('estado %j', (state, text) => {
    render(<App session={stubSession(state).session} />);
    expect(screen.getByRole('heading', { name: 'StudiPlan' })).toBeTruthy();
    expect(screen.getByRole('main').textContent).toContain(text);
  });
  it('escolher pasta', async () => {
    const { stub, session } = stubSession({ kind: 'choose-folder' });
    render(<App session={session} />);
    await click('Escolher pasta');
    expect(stub.chooseFolder).toHaveBeenCalled();
  });
  it('reautorizar', async () => {
    const { stub, session } = stubSession({ kind: 'reauthorize', folderName: 'Meus estudos' });
    render(<App session={session} />);
    expect(screen.getByRole('main').textContent).toContain('Meus estudos');
    await click('Continuar com meus dados');
    await click('Escolher outra pasta');
    expect(stub.reauthorize).toHaveBeenCalled();
    expect(stub.chooseFolder).toHaveBeenCalled();
  });
  it('tentar de novo após erro', async () => {
    const { stub, session } = stubSession({ kind: 'error', message: 'x' });
    render(<App session={session} />);
    await click('Tentar de novo');
    expect(stub.start).toHaveBeenCalled();
  });
  it('recuperar com cópia disponível', async () => {
    const { stub, session } = stubSession({ kind: 'recover', reason: 'corrupt', folderName: 'x', backup: 'backups/a.json' });
    render(<App session={session} />);
    expect(screen.getByRole('main').textContent).toContain('corrompido');
    await click('Restaurar a cópia mais recente');
    await click('Escolher outra pasta');
    await click('Começar do zero');
    expect(stub.restore).toHaveBeenCalled();
    expect(stub.chooseFolder).toHaveBeenCalled();
    expect(stub.startFresh).toHaveBeenCalled();
  });
  it('recuperar sem cópia não oferece restaurar', () => {
    render(<App session={stubSession({ kind: 'recover', reason: 'missing', folderName: 'x', backup: null }).session} />);
    expect(screen.getByRole('main').textContent).toContain('Não encontrei seus dados');
    expect(screen.queryByRole('button', { name: 'Restaurar a cópia mais recente' })).toBeNull();
  });
});

describe('navegação', () => {
  it('tem as cinco seções e troca de página', async () => {
    opened();
    const nav = screen.getByRole('navigation');
    const names = ['Início', 'Atividades', 'Matérias', 'Progresso', 'Configurações'];
    for (const name of names) expect(within(nav).getByRole('button', { name })).toBeTruthy();
    expect(within(nav).getByRole('button', { name: 'Início' }).getAttribute('aria-current')).toBe('page');
    await click('Matérias');
    expect(screen.getByRole('heading', { level: 2, name: 'Matérias' })).toBeTruthy();
    expect(within(nav).getByRole('button', { name: 'Matérias' }).getAttribute('aria-current')).toBe('page');
    expect(within(nav).getByRole('button', { name: 'Início' }).getAttribute('aria-current')).toBeNull();
  });
  it('nova atividade abre o formulário em Atividades', () => {
    opened();
    fireEvent.click(screen.getByRole('button', { name: /Nova atividade/ }));
    expect(screen.getByRole('heading', { level: 3, name: 'Nova atividade' })).toBeTruthy();
  });
});

describe('estado de gravação', () => {
  const change = (store: DataStore) =>
    act(async () => {
      store.update((d) => ({ ...d, lastPlannedOn: '2026-12-01' }));
    });
  const flush = (store: DataStore) => act(() => store.flush());
  const status = () => screen.getByRole('status');

  it('mostra salvo e salvando', async () => {
    const { store } = opened();
    expect(status().textContent).toContain('Salvo');
    await change(store);
    expect(status().textContent).toContain('Salvando…');
    await flush(store);
    expect(status().textContent).toContain('Salvo');
  });
  it('conflito oferece recarregar, em região anunciada', async () => {
    const { folder, store, stub } = opened();
    folder.files.set(DATA_FILE, serializeData(emptyData()));
    await change(store);
    await flush(store);
    expect(status().getAttribute('aria-live')).toBe('polite');
    await userEvent.click(within(status()).getByRole('button', { name: 'Recarregar do arquivo' }));
    expect(stub.reload).toHaveBeenCalled();
  });
  it('avisa quando não dá para recarregar sem perder a mudança', async () => {
    const { folder, store, stub } = opened();
    stub.reload.mockResolvedValue(false);
    folder.files.delete(DATA_FILE);
    await change(store);
    await flush(store);
    await click('Recarregar do arquivo');
    expect(status().textContent).toContain('Não consegui guardar uma cópia');
  });
  it('sem permissão oferece permitir acesso', async () => {
    const { folder, store, stub } = opened();
    folder.failWith = new DOMException('negado', 'NotAllowedError');
    await change(store);
    await flush(store);
    await click('Permitir acesso');
    expect(stub.grantPermission).toHaveBeenCalled();
  });
  it('erro desconhecido oferece tentar de novo', async () => {
    const { folder, store } = opened();
    folder.failWith = new Error('disco');
    await change(store);
    await flush(store);
    folder.failWith = null;
    await click('Tentar de novo');
    expect(status().textContent).toContain('Salvo');
  });
});

describe('saída da aba', () => {
  const leave = () => {
    const event = new Event('beforeunload', { cancelable: true });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };
  it('avisa antes de fechar só quando há algo não gravado', async () => {
    const { store } = opened();
    expect(leave()).toBe(false);
    await act(async () => {
      store.update((d) => ({ ...d, lastPlannedOn: '2026-12-01' }));
    });
    expect(leave()).toBe(true);
  });
  it('grava ao esconder a aba', async () => {
    const { store } = opened();
    const flush = vi.spyOn(store, 'flush');
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' });
    document.dispatchEvent(new Event('visibilitychange'));
    expect(flush).toHaveBeenCalled();
    delete (document as { visibilityState?: unknown }).visibilityState;
  });
});

describe('trocar de pasta', () => {
  it('a barra lateral oferece a troca', async () => {
    const { stub } = opened();
    await click('Trocar de pasta');
    expect(stub.chooseFolder).toHaveBeenCalled();
  });
});
