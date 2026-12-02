// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyData, type AppData, type StoredBlock, type Task } from '../src/data/schema';
import { todayOf } from '../src/domain/clock';
import { applyAlternative } from '../src/domain/tasks';
import type { Session } from '../src/session/session';
import { App } from '../src/ui/App';
import { memoryStore } from './helpers';

afterEach(cleanup);

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const text = () => document.body.textContent ?? '';
const inDays = (n: number) => todayOf(new Date(Date.now() + n * 86_400_000));
const allDay = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: 0, end: 1440 }));
const task = (extra: Partial<Task> = {}): Task => ({
  id: 't', courseId: null, title: 'Projeto', kind: 'assignment', dueDate: inDays(1), dueMinute: 1440, priority: 2,
  estimatedMinutes: 6000, status: 'open', createdAt: '2026-11-30T12:00:00.000Z', completedAt: null, ...extra,
});

function open(extra: Partial<AppData> = {}) {
  const store = memoryStore({ onboardingCompletedAt: '2026-11-30T12:00:00.000Z', tasks: [task()], availabilityRules: allDay, ...extra });
  const state = { kind: 'ready' as const, store, folderName: 'x' };
  render(<App session={{ state, subscribe: () => () => {} } as unknown as Session} />);
  return store;
}

describe('aplicar uma alternativa', () => {
  const done: StoredBlock = { id: 'b', taskId: 't', date: inDays(-1), start: 480, end: 540, explanation: 'x', status: 'done', locked: false };
  it('reduzir soma o que já foi estudado e registra a revisão', () => {
    const data = { ...emptyData(), tasks: [task()], blocks: [done] };
    const result = applyAlternative(data, { kind: 'reduce-scope', taskId: 't', minutes: 120, description: '' }, new Date(), () => 'r');
    expect(result.tasks[0]!.estimatedMinutes).toBe(180);
    expect(result.estimateRevisions).toEqual([{ id: 'r', taskId: 't', minutes: 180, createdAt: expect.any(String) }]);
  });
  it('novo prazo muda só a data', () => {
    const result = applyAlternative({ ...emptyData(), tasks: [task()] }, { kind: 'extend-due', taskId: 't', date: '2030-01-10', description: '' }, new Date(), () => 'r');
    expect(result.tasks[0]).toMatchObject({ dueDate: '2030-01-10', dueMinute: 1440 });
  });
});

describe('tela de alternativas', () => {
  it('aplicar a redução resolve a falta de tempo', () => {
    const store = open();
    press('Ver alternativas');
    expect(screen.getByRole('heading', { level: 3, name: 'Alternativas' })).toBeTruthy();
    expect(text()).toMatch(/Falta lugar para .* de estudo de "Projeto"/);
    expect(screen.queryByRole('button', { name: /Entregar só parte/ })).toBeNull();
    press('Aplicar redução de Projeto');
    expect(store.data.tasks[0]!.estimatedMinutes).toBeLessThan(6000);
    expect(text()).toContain('Tudo cabe na sua disponibilidade.');
  });
  it('aplicar o novo prazo muda a data da atividade', () => {
    const store = open({ tasks: [task({ estimatedMinutes: 900 })] });
    press('Ver alternativas');
    press('Aplicar novo prazo de Projeto');
    expect(store.data.tasks[0]!.dueDate > inDays(1)).toBe(true);
  });
  it('liberar tempo leva a Configurações', () => {
    open();
    press('Ver alternativas');
    press('Ajustar horários em Configurações');
    expect(screen.getByRole('heading', { level: 2, name: 'Configurações' })).toBeTruthy();
  });
  it('o modal do Não consegui leva às alternativas', () => {
    const pending: StoredBlock = { id: 'p', taskId: 't', date: inDays(-1), start: 480, end: 540, explanation: 'x', status: 'planned', locked: false };
    open({ availabilityRules: [], blocks: [pending], lastPlannedOn: inDays(-1) });
    press(/^Não consegui: Projeto/);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Ver alternativas' }));
    expect(screen.getAllByRole('heading', { level: 3, name: 'Alternativas' })).toHaveLength(1);
    press('Voltar ao início');
    expect(screen.getByRole('region', { name: 'Próximos eventos' })).toBeTruthy();
  });
});
