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
  describe('escolher horário no cartão', () => {
    const choose = (title: string) => userEvent.click(within(item(title)).getByRole('button', { name: /^Escolher horário/ }));
    const fillSlot = (date: string, start: string, end: string) => {
      fill('Data', date);
      fill('Começa às', start);
      fill('Termina às', end);
    };
    it('marca um estudo fixado para a atividade', async () => {
      const store = await open();
      await choose('Atividade B');
      expect(field('Data').value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(field('Começa às').value).toMatch(/^\d{2}:00$/);
      expect(field('Termina às').value > field('Começa às').value).toBe(true);
      fillSlot(inDays(5), '20:00', '20:30');
      await click('Salvar horário');
      expect(store.data.blocks.some((b) => b.taskId === 'B' && b.date === inDays(5) && b.start === 1200 && b.end === 1230 && b.locked)).toBe(true);
      expect(item('Atividade B').textContent).toContain('20:00–20:30');
      expect(within(item('Atividade B')).getByText('fixado')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Salvar horário' })).toBeNull();
    });
    it('recusa um horário inválido e mantém o formulário aberto', async () => {
      const store = await open();
      const before = store.data.blocks.length;
      await choose('Atividade B');
      fillSlot(inDays(5), '20:30', '20:00');
      await click('Salvar horário');
      expect(screen.getByText('O fim precisa ser depois do começo.')).toBeTruthy();
      expect(field('Começa às').value).toBe('20:30');
      expect(store.data.blocks).toHaveLength(before);
      await click('Cancelar');
      expect(screen.queryByRole('button', { name: 'Salvar horário' })).toBeNull();
    });
    it('o foco vai para a data ao abrir e volta ao botão ao fechar', async () => {
      await open();
      await choose('Atividade B');
      expect(document.activeElement).toBe(field('Data'));
      await click('Cancelar');
      expect(document.activeElement).toBe(within(item('Atividade B')).getByRole('button', { name: /^Escolher horário/ }));
      await choose('Atividade B');
      fillSlot(inDays(5), '20:00', '20:30');
      await click('Salvar horário');
      expect(document.activeElement).toBe(within(item('Atividade B')).getByRole('button', { name: /^Escolher horário/ }));
    });
    it('sem horários livres também dá para escolher, e o cartão não tem o atalho de marcar horários', async () => {
      await open({ availabilityRules: [] });
      expect(within(item('Atividade B')).queryByRole('button', { name: 'Marcar horários' })).toBeNull();
      await choose('Atividade B');
      expect(screen.getByRole('button', { name: 'Salvar horário' })).toBeTruthy();
    });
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
