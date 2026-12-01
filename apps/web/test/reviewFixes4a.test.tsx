// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyData, type AppData, type StoredBlock, type Task } from '../src/data/schema';
import { couldNotDo, markDone, releaseBlock, undoDone } from '../src/domain/blocks';
import { todayOf } from '../src/domain/clock';
import type { Session } from '../src/session/session';
import { App } from '../src/ui/App';
import { formatSlot } from '../src/ui/BlockCard';
import { memoryStore } from './helpers';

afterEach(cleanup);

const now = new Date(2026, 11, 2, 10, 0);
const ids = () => {
  let n = 0;
  return () => `n${++n}`;
};
const task = (id: string, extra: Partial<Task> = {}): Task => ({
  id, courseId: null, title: id, kind: 'assignment', dueDate: '2026-12-10', dueMinute: 1440, priority: 2,
  estimatedMinutes: 60, status: 'open', createdAt: '2026-11-30T12:00:00.000Z', completedAt: null, ...extra,
});
const pending = (date = '2026-12-01'): StoredBlock => ({
  id: 'p', taskId: 'Lista', date, start: 480, end: 540, explanation: 'x', status: 'planned', locked: false,
});
const morning = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: 480, end: 720 }));
const day = (extra: Partial<AppData> = {}): AppData => ({
  ...emptyData(),
  tasks: [task('Lista'), task('Urgente', { dueDate: '2026-12-03', estimatedMinutes: 180, priority: 3 })],
  blocks: [pending()],
  availabilityRules: morning,
  lastPlannedOn: '2026-12-01',
  ...extra,
});

describe('responder a última pendência', () => {
  it('Não consegui deixa o bloco no lugar anunciado, mesmo com o replanejamento do dia', () => {
    const r = couldNotDo(day(), 'p', now, ids());
    if (r.kind !== 'moved') throw new Error('não moveu');
    expect(r.data.blocks.find((b) => b.id === 'p')).toEqual(r.to);
    expect(r.data.lastPlannedOn).toBe('2026-12-02');
    expect(r.data.blocks.some((b) => b.taskId === 'Urgente')).toBe(true);
    expect(r.data.blocks.find((b) => b.id === 'p')!.locked).toBe(false);
  });
  it('Liberar com pendências não gasta o replanejamento do dia', () => {
    const conflict: StoredBlock = { ...pending('2026-12-04'), id: 'c', taskId: 'Urgente', status: 'conflict' };
    const d = releaseBlock(day({ blocks: [pending(), conflict] }), 'c', now, ids());
    expect(d.lastPlannedOn).toBe('2026-12-01');
  });
  it('desfazer um Feito que volta a ser pendência faz o dia esperar de novo', () => {
    const done = { ...markDone(day(), 'p', now, ids()), lastPlannedOn: '2026-12-02' };
    expect(undoDone(done, 'p', now).lastPlannedOn).toBeNull();
    const future = markDone(day({ blocks: [pending('2026-12-05')], lastPlannedOn: '2026-12-02' }), 'p', now, ids());
    expect(undoDone(future, 'p', now).lastPlannedOn).toBe('2026-12-02');
  });
});

describe('na tela', () => {
  const inDays = (n: number) => todayOf(new Date(Date.now() + n * 86_400_000));
  function open(extra: Partial<AppData> = {}) {
    const store = memoryStore({
      onboardingCompletedAt: '2026-11-30T12:00:00.000Z',
      tasks: [task('Lista', { dueDate: inDays(8) }), task('Urgente', { dueDate: inDays(1), estimatedMinutes: 180, priority: 3 })],
      blocks: [pending(inDays(-1))],
      availabilityRules: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: 0, end: 1440 })),
      lastPlannedOn: inDays(-1),
      ...extra,
    });
    const state = { kind: 'ready' as const, store, folderName: 'x' };
    render(<App session={{ state, subscribe: () => () => {} } as unknown as Session} />);
    return store;
  }
  it('a mensagem de Não consegui diz onde o bloco está gravado', () => {
    const store = open();
    fireEvent.click(screen.getByRole('button', { name: /^Não consegui: Lista/ }));
    const saved = store.data.blocks.find((b) => b.id === 'p')!;
    expect(document.body.textContent).toContain(`Movido para ${formatSlot(saved)}.`);
  });
  it('modal: Esc fecha mesmo com o foco fora, Tab não sai, e o foco volta ao botão', () => {
    open({ availabilityRules: [] });
    const opener = screen.getByRole('button', { name: /^Não consegui: Lista/ });
    opener.focus();
    fireEvent.click(opener);
    const buttons = screen.getByRole('dialog').querySelectorAll('button');
    buttons[buttons.length - 1]!.focus();
    fireEvent.keyDown(document.activeElement!, { key: 'Tab' });
    expect(document.activeElement).toBe(buttons[0]);
    fireEvent.keyDown(buttons[0]!, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(buttons[buttons.length - 1]);
    (document.activeElement as HTMLElement).blur();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: /^Não consegui: Lista/ }));
  });
});
