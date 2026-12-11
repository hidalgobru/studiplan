// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AppData, Task } from '../src/data/schema';
import { todayOf } from '../src/domain/clock';
import { markDone } from '../src/domain/blocks';
import { saveTask } from '../src/domain/tasks';
import { useAutoReplan } from '../src/ui/useAutoReplan';
import { memoryStore } from './helpers';

afterEach(cleanup);

const inDays = (n: number) => todayOf(new Date(Date.now() + n * 86_400_000));
const rules = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: 0, end: 1440 }));
const task: Task = {
  id: 't', courseId: null, title: 'Lista', kind: 'assignment', dueDate: inDays(5), dueMinute: 1440, priority: 2,
  estimatedMinutes: 120, status: 'open', createdAt: '2026-11-30T12:00:00.000Z', completedAt: null,
};

function setup(extra: Partial<AppData>) {
  const store = memoryStore(extra);
  let updates = 0;
  const original = store.update.bind(store);
  store.update = (change) => {
    updates++;
    original(change);
  };
  renderHook(() => useAutoReplan(store));
  return { store, updates: () => updates };
}

describe('replanejamento automático', () => {
  it('abrir em um novo dia replaneja uma vez', () => {
    const { store, updates } = setup({ tasks: [task], availabilityRules: rules, lastPlannedOn: '2020-01-01' });
    expect(updates()).toBe(1);
    expect(store.data.blocks.length).toBeGreaterThan(0);
    expect(store.data.lastPlannedOn).toBe(todayOf(new Date()));
  });
  it('abrir no mesmo dia não grava', () => {
    expect(setup({ tasks: [task], availabilityRules: rules, lastPlannedOn: todayOf(new Date()) }).updates()).toBe(0);
  });
  it('sem atividades nem blocos, nada é gravado', () => {
    const { store, updates } = setup({});
    expect(updates()).toBe(0);
    store.update((d) => ({ ...d, availabilityRules: rules }));
    expect(updates()).toBe(1);
  });
  it('salvar uma atividade gera blocos; apagar a disponibilidade os remove', () => {
    const { store, updates } = setup({ availabilityRules: rules });
    const input = { kind: 'assignment' as const, title: 'Lista', courseId: null, dueDate: inDays(5), dueTime: '', estimate: '2', estimateUnit: 'h' as const, priority: 2 as const };
    store.update((d) => saveTask(d, input, null, new Date(), () => crypto.randomUUID()).data);
    expect(store.data.blocks.length).toBeGreaterThan(0);
    expect(updates()).toBe(2); // a mudança e um replanejamento, sem laço
    store.update((d) => ({ ...d, availabilityRules: [] }));
    expect(store.data.blocks).toEqual([]);
    expect(updates()).toBe(4);
  });
  it('voltar à aba em outro dia replaneja', () => {
    const { store, updates } = setup({ tasks: [task], availabilityRules: rules, lastPlannedOn: todayOf(new Date()) });
    store.update((d) => ({ ...d, lastPlannedOn: '2020-01-01' }));
    document.dispatchEvent(new Event('visibilitychange'));
    expect(updates()).toBe(2);
    expect(store.data.lastPlannedOn).toBe(todayOf(new Date()));
  });
});

describe('pendências e virada do dia', () => {
  const yesterday = inDays(-1);
  const pending = { id: 'p', taskId: 't', date: yesterday, start: 480, end: 540, explanation: 'x', status: 'planned' as const, locked: false };
  const old = { tasks: [task], availabilityRules: rules, blocks: [pending], lastPlannedOn: yesterday };
  afterEach(() => vi.useRealTimers());

  it('com pendência, abrir em um novo dia não replaneja', () => {
    expect(setup(old).updates()).toBe(0);
  });
  it('respondida a última, replaneja uma vez', () => {
    const { store, updates } = setup(old);
    act(() => store.update((d) => markDone(d, 'p', new Date(), () => 'log')));
    expect(updates()).toBe(2);
    expect(store.data.lastPlannedOn).toBe(todayOf(new Date()));
    expect(store.data.blocks.length).toBeGreaterThan(1);
  });
  it('mudar uma atividade com pendências replaneja, mas o replanejamento do dia continua esperando', () => {
    const { store, updates } = setup(old);
    act(() => store.update((d) => ({ ...d, tasks: [{ ...task, estimatedMinutes: 180 }] })));
    expect(updates()).toBe(2);
    expect(store.data.blocks.find((b) => b.id === 'p')).toEqual(pending);
    expect(store.data.lastPlannedOn).toBe(yesterday);
  });
  it('com o app aberto, passar da meia-noite replaneja', () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(new Date(2026, 11, 2, 23, 59));
    const due = { ...task, dueDate: '2026-12-09' };
    const { store, updates } = setup({ tasks: [due], availabilityRules: rules, lastPlannedOn: '2026-12-02' });
    expect(updates()).toBe(0);
    act(() => vi.advanceTimersByTime(120_000));
    expect(updates()).toBe(1);
    expect(store.data.lastPlannedOn).toBe('2026-12-03');
  });
});
