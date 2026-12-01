// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppData, StoredBlock, Task } from '../src/data/schema';
import { todayOf } from '../src/domain/clock';
import type { Session } from '../src/session/session';
import { App } from '../src/ui/App';
import { memoryStore } from './helpers';

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const text = () => document.body.textContent ?? '';
const inDays = (n: number) => todayOf(new Date(Date.now() + n * 86_400_000));
const allDay = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: 0, end: 1440 }));
const task = (id: string, extra: Partial<Task> = {}): Task => ({
  id, courseId: null, title: id, kind: 'assignment', dueDate: inDays(9), dueMinute: 1440, priority: 2,
  estimatedMinutes: 60, status: 'open', createdAt: '2026-11-30T12:00:00.000Z', completedAt: null, ...extra,
});
const pending: StoredBlock = {
  id: 'p', taskId: 'Lista', date: inDays(-1), start: 480, end: 540, explanation: 'x', status: 'planned', locked: false,
};

function open(extra: Partial<AppData> = {}) {
  const store = memoryStore({
    onboardingCompletedAt: '2026-11-30T12:00:00.000Z',
    tasks: [task('Lista')],
    blocks: [pending],
    availabilityRules: allDay,
    lastPlannedOn: inDays(-1),
    ...extra,
  });
  const state = { kind: 'ready' as const, store, folderName: 'x' };
  render(<App session={{ state, subscribe: () => () => {} } as unknown as Session} />);
  return store;
}
const pendingList = () => screen.queryByRole('region', { name: 'Pendências' });

describe('início', () => {
  it('próximos eventos por prazo, com o tipo escrito e a contagem', () => {
    open({ tasks: [task('Lista'), task('P2', { kind: 'exam', dueDate: inDays(3), dueMinute: 840 })] });
    const items = within(screen.getByRole('region', { name: 'Próximos eventos' })).getAllByRole('listitem');
    expect(items.map((li) => li.querySelector('strong')!.textContent)).toEqual(['P2', 'Lista']);
    expect(items[0]!.textContent).toContain('Prova');
    expect(items[0]!.textContent).toContain('às 14:00 · em 3 dias');
    expect(items[1]!.textContent).toContain('Prazo · Trabalho');
  });
  it('pendência some com Feito, e o dia é replanejado', () => {
    const store = open();
    expect(within(pendingList()!).getByText('Lista')).toBeTruthy();
    press(/^Feito: Lista/);
    expect(pendingList()).toBeNull();
    expect(store.data.blocks.find((b) => b.id === 'p')!.status).toBe('done');
    expect(store.data.lastPlannedOn).toBe(todayOf(new Date()));
  });
  it('Não consegui mostra para onde foi, e Desfazer devolve', () => {
    const store = open();
    press(/^Não consegui: Lista/);
    expect(text()).toMatch(/Movido para .*\d\d:\d\d–\d\d:\d\d\./);
    expect(store.data.blocks.find((b) => b.id === 'p')!.date).not.toBe(pending.date);
    press('Desfazer');
    expect(store.data.blocks.find((b) => b.id === 'p')).toEqual(pending);
  });
  it('o Desfazer some depois de 6 s e não volta uma mudança posterior', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    open();
    press(/^Não consegui: Lista/);
    act(() => vi.advanceTimersByTime(6_000));
    expect(screen.queryByRole('button', { name: 'Desfazer' })).toBeNull();
    cleanup();

    const store = open({ blocks: [pending, { ...pending, id: 'q', start: 600, end: 660 }] });
    press(/^Não consegui: Lista, .* 08:00/);
    press(/^Feito: Lista, .* 10:00/);
    press('Desfazer');
    expect(text()).toContain('Não dá mais para desfazer: algo mudou depois.');
    expect(store.data.blocks.find((b) => b.id === 'q')!.status).toBe('done');
  });
  it('sem lugar, abre o modal; Deixar pendente marca o conflito', () => {
    const store = open({ availabilityRules: [] });
    press(/^Não consegui: Lista/);
    const dialog = screen.getByRole('dialog', { name: 'Não há horário livre antes do prazo' });
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'Escolher outro horário' }));
    expect(store.data.blocks.find((b) => b.id === 'p')).toEqual(pending);
    press('Deixar pendente');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(store.data.blocks.find((b) => b.id === 'p')!.status).toBe('conflict');
  });
  it('escolher um horário que já passou mostra o erro; Esc fecha sem mudar', () => {
    const store = open({ availabilityRules: [] });
    press(/^Não consegui: Lista/);
    press('Escolher outro horário');
    press('Salvar horário');
    expect(text()).toContain('Escolha um horário que ainda não passou.');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(store.data.blocks.find((b) => b.id === 'p')).toEqual(pending);
  });
  it('o aviso de falta de tempo só aparece com déficit', () => {
    open({ blocks: [] });
    expect(screen.queryByRole('button', { name: 'Ver alternativas' })).toBeNull();
    cleanup();
    open({ blocks: [], tasks: [task('Enorme', { estimatedMinutes: 60_000, dueDate: inDays(2) })] });
    expect(screen.getByRole('button', { name: 'Ver alternativas' })).toBeTruthy();
    expect(text()).toMatch(/Faltam .* para cumprir os prazos/);
  });
});
