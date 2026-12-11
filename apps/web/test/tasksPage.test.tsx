// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import type { AppData, Task } from '../src/data/schema';
import { todayOf } from '../src/domain/clock';
import type { Session } from '../src/session/session';
import { App } from '../src/ui/App';
import { memoryStore } from './helpers';

afterEach(cleanup);

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const field = (label: string) => screen.getByLabelText<HTMLInputElement>(label);
const titles = () => screen.queryAllByRole('heading', { level: 4 }).map((h) => h.textContent).filter((t) => t?.startsWith('Atividade'));

const inDays = (n: number) => todayOf(new Date(Date.now() + n * 86_400_000));
const rules = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: 0, end: 1440 }));
const course = { id: 'c', periodId: null, name: 'Cálculo', color: '#5b3cc4', professor: '', materials: [], archivedAt: null };
const task = (id: string, days: number, extra: Partial<Task> = {}): Task => ({
  id, courseId: null, title: `Atividade ${id}`, kind: 'assignment', dueDate: inDays(days), dueMinute: 1440, priority: 2,
  estimatedMinutes: 90, status: 'open', createdAt: '2026-11-30T12:00:00.000Z', completedAt: null, ...extra,
});

async function open(extra: Partial<AppData> = {}) {
  const store = memoryStore({
    onboardingCompletedAt: '2026-11-30T12:00:00.000Z',
    courses: [course],
    availabilityRules: rules,
    tasks: [task('B', 9), task('A', 3, { courseId: 'c', kind: 'exam', dueMinute: 840 })],
    ...extra,
  });
  const state = { kind: 'ready' as const, store, folderName: 'x' };
  render(<App session={{ state, subscribe: () => () => {} } as unknown as Session} />);
  await click('Atividades');
  return store;
}

const item = (title: string) => screen.getByRole('heading', { level: 4, name: title }).closest('li')!;

describe('tela Atividades', () => {
  it('lista por prazo, com tipo, matéria, prazo e contagem', async () => {
    await open();
    expect(titles()).toEqual(['Atividade A', 'Atividade B']);
    expect(item('Atividade A').textContent).toContain('Prova');
    expect(item('Atividade A').textContent).toContain('Cálculo');
    expect(item('Atividade A').textContent).toContain('às 14:00 · em 3 dias');
    expect(item('Atividade A').textContent).toContain('tempo de estudo 1 h 30');
    expect(item('Atividade B').textContent).toContain('Trabalho');
    expect(within(item('Atividade B')).getByText('Quando estudar')).toBeTruthy();
    expect(within(item('Atividade B')).getAllByRole('listitem').length).toBeGreaterThan(0);
  });
  it('cartão sem horário leva aos horários para estudar', async () => {
    // Só há horário livre daqui a 3 dias: C, que vence hoje, fica sem horário; B, não.
    const weekday = new Date(Date.now() + 3 * 86_400_000).getDay();
    await open({ availabilityRules: [{ weekday, start: 480, end: 720 }], tasks: [task('B', 9), task('C', 0)] });
    expect(within(item('Atividade C')).getByText('Nenhum horário marcado.')).toBeTruthy();
    expect(within(item('Atividade B')).queryByRole('button', { name: 'Marcar horários' })).toBeNull();
    await userEvent.click(within(item('Atividade C')).getByRole('button', { name: 'Marcar horários' }));
    expect(screen.getByRole('tab', { name: 'Horários para estudar' }).getAttribute('aria-selected')).toBe('true');
  });
  it('as atividades ficam numa grade', async () => {
    await open();
    const grid = screen.getByRole('list', { name: 'Atividades' });
    expect(grid.classList.contains('task-grid')).toBe(true);
    expect(within(grid).getAllByRole('heading', { level: 4 })).toHaveLength(2);
  });
  it('filtra por matéria e por situação', async () => {
    await open({ tasks: [task('A', 3, { courseId: 'c' }), task('B', 9), task('C', 2, { status: 'completed' }), task('D', 2, { status: 'dropped' })] });
    expect(titles()).toEqual(['Atividade A', 'Atividade B']);
    fill('Filtrar por matéria', 'c');
    expect(titles()).toEqual(['Atividade A']);
    fill('Filtrar por matéria', '');
    fill('Situação', 'completed');
    expect(titles()).toEqual(['Atividade C']);
    fill('Filtrar por matéria', 'c');
    expect(document.body.textContent).toContain('Nenhuma atividade com esses filtros.');
  });
  it('concluir tira o plano e reabrir devolve', async () => {
    const store = await open();
    expect(store.data.blocks.some((b) => b.taskId === 'A')).toBe(true);
    await click('Marcar Atividade A como feita');
    expect(titles()).toEqual(['Atividade B']);
    expect(store.data.blocks.some((b) => b.taskId === 'A')).toBe(false);
    expect(screen.getByRole('button', { name: 'Marcar Atividade B como entregue' })).toBeTruthy();
    fill('Situação', 'completed');
    await click('Reabrir Atividade A');
    fill('Situação', 'open');
    expect(titles()).toEqual(['Atividade A', 'Atividade B']);
    expect(store.data.blocks.some((b) => b.taskId === 'A')).toBe(true);
  });
  it('editar vem preenchido e remover pede confirmação', async () => {
    const store = await open();
    await click('Editar Atividade A');
    expect(field('Título').value).toBe('Atividade A');
    expect(field('Matéria').value).toBe('c');
    expect(field('Hora da prova').value).toBe('14:00');
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Outro valor' }).checked).toBe(true);
    expect(field('Tempo').value).toBe('90');
    expect(screen.getByLabelText<HTMLSelectElement>('Unidade').value).toBe('min');
    await click('Salvar e planejar');
    expect(store.data.tasks.find((t) => t.id === 'A')!.estimatedMinutes).toBe(90);
    await click('Ver todas as atividades');
    await click('Remover Atividade A');
    expect(store.data.tasks).toHaveLength(2);
    await click('Confirmar remoção');
    expect(store.data.tasks.map((t) => t.id)).toEqual(['B']);
    expect(store.data.blocks.some((b) => b.taskId === 'A')).toBe(false);
  });
  it('lista vazia explica o que fazer', async () => {
    await open({ tasks: [] });
    expect(document.body.textContent).toContain('Nenhuma atividade ainda. Use "+ Nova atividade" para cadastrar a primeira.');
  });
});
