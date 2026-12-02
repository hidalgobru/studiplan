// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AppData, StoredBlock, Task } from '../src/data/schema';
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

const text = () => document.body.textContent ?? '';
const course = (id: string, name: string) => ({ id, periodId: null, name, color: '#0f766e', professor: '', materials: [], archivedAt: null });
const task = (id: string, title: string, extra: Partial<Task> = {}): Task => ({
  id, courseId: null, title, kind: 'assignment', dueDate: '2026-12-08', dueMinute: 1440, priority: 2,
  estimatedMinutes: 120, status: 'open', createdAt: '2026-11-30T12:00:00.000Z', completedAt: null, ...extra,
});
const block = (id: string, taskId: string, date: string, start: number, minutes: number, status: StoredBlock['status'] = 'planned'): StoredBlock => ({
  id, taskId, date, start, end: start + minutes, explanation: '', status, locked: true,
});

function open(extra: Partial<AppData> = {}) {
  // lastPlannedOn de hoje: o replanejamento automático não mexe nos blocos do teste.
  const store = memoryStore({ onboardingCompletedAt: '2026-11-30T12:00:00.000Z', lastPlannedOn: '2026-12-02', ...extra });
  const state = { kind: 'ready' as const, store, folderName: 'x' };
  render(<App session={{ state, subscribe: () => () => {} } as unknown as Session} />);
  fireEvent.click(screen.getByRole('button', { name: 'Progresso' }));
  return store;
}

const filled = (): Partial<AppData> => ({
  courses: [course('s', 'SO II'), course('b', 'Banco')],
  tasks: [
    task('a', 'Prova de SO II', { courseId: 's' }),
    task('c', 'Modelo ER', { courseId: 'b', estimatedMinutes: 60 }),
    task('f', 'Seminário', { status: 'completed', completedAt: '2026-11-30T12:00:00.000Z', estimatedMinutes: 180 }),
  ],
  blocks: [
    block('1', 'a', '2026-11-30', 600, 90, 'done'),
    block('2', 'c', '2026-11-30', 720, 120, 'done'),
    block('3', 'a', '2026-12-02', 960, 60),
    block('4', 'c', '2026-12-04', 480, 360),
  ],
});

describe('aba Progresso', () => {
  it('sem dados, quatro seções com frases curtas', () => {
    open();
    expect(screen.getByRole('heading', { level: 3, name: 'Esta semana (30/11 – 06/12)' })).toBeTruthy();
    expect(text()).toContain('Nenhuma atividade aberta.');
    expect(text()).toContain('Nenhum estudo planejado para os próximos 7 dias.');
    expect(text()).toContain('Nenhuma atividade concluída ainda.');
    expect(screen.queryByRole('img')).toBeNull();
    expect(text()).not.toContain('Em construção');
  });
  it('semana e barras de progresso, inclusive acima da estimativa', () => {
    open(filled());
    expect(text()).toContain('3 h 30estudadas');
    expect(text()).toContain('1 h 30 de 2 h (75%)');
    expect(text()).toContain('2 h de 1 h · passou 1 h da estimativa');
    expect(screen.getByRole('progressbar', { name: 'Prova de SO II' }).getAttribute('aria-valuenow')).toBe('75');
    expect(screen.getByRole('progressbar', { name: 'Modelo ER' }).getAttribute('aria-valuenow')).toBe('100');
  });
  it('colunas descritas, legenda por nome mesmo com a mesma cor, e tabela', () => {
    open(filled());
    expect(screen.getAllByRole('img')).toHaveLength(7);
    expect(screen.getByRole('img', { name: 'qua, 02/12: 1 h. SO II: 1 h (Prova de SO II)' })).toBeTruthy();
    expect(screen.getByRole('img', { name: 'qui, 03/12: nada planejado' })).toBeTruthy();
    const legend = screen.getByRole('list', { name: 'Matérias no gráfico' });
    expect([...legend.querySelectorAll('li')].map((li) => li.textContent)).toEqual(['Banco', 'SO II']);
    expect(screen.getByText('Ver em tabela')).toBeTruthy();
    expect(screen.getByRole('table').textContent).toContain('Modelo ER');
  });
  it('dia acima do limite diário cresce a escala sem estourar', () => {
    open(filled()); // limite 4 h, sexta com 6 h
    const bar = screen.getByRole('img', { name: /^sex, 04\/12: 6 h/ });
    expect(bar.querySelector<HTMLElement>('.progress-part')!.style.height).toBe('100%');
    expect(text()).toContain('limite diário 4 h');
  });
  it('concluídas: estimativa e estudado', () => {
    open(filled());
    expect(text()).toContain('estimativa: 3 h');
    expect(text()).toContain('estudado: nada registrado');
  });
  it('avisa sobre pendências', () => {
    open({ tasks: [task('a', 'x')], blocks: [block('1', 'a', '2026-12-01', 600, 60)] });
    expect(text()).toContain('1 h esperando resposta em Pendências, no Início.');
  });
});
