// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { StoredBlock, Task } from '../src/data/schema';
import type { Session } from '../src/session/session';
import { App } from '../src/ui/App';
import { memoryStore } from './helpers';

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 2, 10, 0)); // quarta
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const title = () => screen.getByRole('heading', { level: 3, name: /^(seg|ter|qua|qui|sex|sáb|dom),|de 20/ }).textContent;
const text = () => document.body.textContent ?? '';
const task: Task = {
  id: 't', courseId: null, title: 'Lista', kind: 'assignment', dueDate: '2026-12-09', dueMinute: 1440, priority: 2,
  estimatedMinutes: 240, status: 'open', createdAt: '2026-11-30T12:00:00.000Z', completedAt: null,
};
const exam: Task = { ...task, id: 'e', title: 'P2', kind: 'exam', dueDate: '2026-12-04', dueMinute: 840, estimatedMinutes: 60 };
const block = (id: string, extra: Partial<StoredBlock>): StoredBlock => ({
  id, taskId: 't', date: '2026-12-02', start: 600, end: 660, explanation: 'Agendado porque "Lista" vence logo.', status: 'planned', locked: false, ...extra,
});

function open(weekStart?: 0 | 1) {
  const store = memoryStore({
    settings: { dailyCapMinutes: 240, bufferRatio: 0.2, horizonDays: 14, marginMinutes: 1440, weekStart },
    onboardingCompletedAt: '2026-11-30T12:00:00.000Z',
    tasks: [task, exam],
    commitments: [{ id: 'k', title: 'Aula de Cálculo', kind: 'class', weekdays: [3], start: 420, end: 480 }],
    availabilityRules: [1, 2, 3].map((weekday) => ({ weekday, start: 0, end: 1440 })),
    blocks: [block('b', {}), block('c', { date: '2026-12-03', start: 480, end: 780, status: 'conflict', locked: true })],
    lastPlannedOn: '2026-12-02',
  });
  const state = { kind: 'ready' as const, store, folderName: 'x' };
  render(<App session={{ state, subscribe: () => () => {} } as unknown as Session} />);
  return store;
}

describe('calendário', () => {
  it('Dia mostra a aula como fixa e o bloco com a explicação e as ações', () => {
    open();
    expect(screen.getByRole('button', { name: 'Dia' }).getAttribute('aria-pressed')).toBe('true');
    expect(title()).toBe('qua, 02/12');
    expect(text()).toContain('07:00–08:00 · Aula de Cálculo (fixo)');
    expect(text()).toContain('Agendado porque "Lista" vence logo.');
    expect(screen.getByRole('button', { name: /^Feito: Lista, qua, 02\/12/ })).toBeTruthy();
    press('Próximo');
    expect(title()).toBe('qui, 03/12');
    expect(text()).toContain('⚠ em conflito');
    press('Próximo');
    expect(text()).toContain('Prova: P2 às 14:00');
  });
  it('Semana: colunas, sem horário livre, ⚠ e navegação', () => {
    open();
    press('Semana');
    expect(title()).toBe('seg, 30/11 – dom, 06/12');
    const thursday = screen.getByRole('region', { name: 'qui, 03/12' });
    expect(thursday.textContent).toContain('sem horário livre');
    expect(thursday.textContent).toContain('⚠');
    expect(screen.getByRole('region', { name: 'sex, 04/12' }).textContent).toContain('Prova: P2');
    press('Próximo');
    expect(title()).toBe('seg, 07/12 – dom, 13/12');
    press('Hoje');
    expect(title()).toBe('seg, 30/11 – dom, 06/12');
    press('Abrir qua, 02/12');
    expect(title()).toBe('qua, 02/12');
  });
  it('com a semana começando no domingo, Semana e Mês começam no domingo', () => {
    open(0);
    press('Semana');
    expect(title()).toBe('dom, 29/11 – sáb, 05/12');
    press('Mês');
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']);
    const grid = screen.getByRole('grid', { name: 'dezembro de 2026' });
    expect(within(grid).getAllByRole('row')[1]!.querySelector('button')!.getAttribute('aria-label')).toMatch(/^dom, 29\/11/);
  });
  it('Mês: carga escrita, ⚠, prova, e clicar abre o dia', () => {
    open();
    press('Mês');
    expect(title()).toBe('dezembro de 2026');
    const grid = screen.getByRole('grid', { name: 'dezembro de 2026' });
    expect(within(grid).getByRole('button', { name: 'qua, 02/12, carga leve' })).toBeTruthy();
    expect(within(grid).getByRole('button', { name: 'qui, 03/12, carga sobrecarregada, em conflito' }).textContent).toContain('⚠');
    expect(within(grid).getByRole('button', { name: 'sex, 04/12, Prova' })).toBeTruthy();
    press('Próximo');
    expect(title()).toBe('janeiro de 2027');
    press('Anterior');
    press('qui, 03/12, carga sobrecarregada, em conflito');
    expect(title()).toBe('qui, 03/12');
    expect(screen.getByRole('button', { name: 'Dia' }).getAttribute('aria-pressed')).toBe('true');
  });
});
