// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Task } from '../src/data/schema';
import { todayOf } from '../src/domain/clock';
import type { Session } from '../src/session/session';
import { App } from '../src/ui/App';
import { memoryStore } from './helpers';

afterEach(cleanup);

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const text = () => document.body.textContent ?? '';
const task: Task = {
  id: 't', courseId: null, title: 'Prova de SO II', kind: 'exam', dueDate: todayOf(new Date(Date.now() + 6 * 86_400_000)),
  dueMinute: 1440, priority: 2, estimatedMinutes: 60, status: 'open', createdAt: '2026-11-30T12:00:00.000Z', completedAt: null,
};

function open() {
  const store = memoryStore({ onboardingCompletedAt: '2026-11-30T12:00:00.000Z', tasks: [task] });
  const state = { kind: 'ready' as const, store, folderName: 'x' };
  render(<App session={{ state, subscribe: () => () => {} } as unknown as Session} />);
  return store;
}

describe('sem horários marcados', () => {
  it('em Atividades há um aviso só, com o botão', () => {
    open();
    press('Atividades');
    expect(text()).toContain('Você ainda não marcou horários para estudar.');
    expect(text()).not.toMatch(/Falta lugar|O que você pode fazer|Nenhum horário livre/);
    press('Marcar horários');
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Horários para estudar', selected: true }));
  });
  it('no Início também', () => {
    open();
    expect(screen.queryByRole('button', { name: 'Ver alternativas' })).toBeNull();
    press('Marcar horários');
    expect(screen.getByRole('heading', { level: 2, name: 'Configurações' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Horários para estudar', selected: true }));
  });
  it('depois do atalho, a aba escolhida continua ao trocar os dados', () => {
    const session = (store: ReturnType<typeof memoryStore>) =>
      ({ state: { kind: 'ready' as const, store, folderName: 'x' }, subscribe: () => () => {} }) as unknown as Session;
    const data = { onboardingCompletedAt: '2026-11-30T12:00:00.000Z', tasks: [task] };
    const view = render(<App session={session(memoryStore(data))} />);
    press('Marcar horários');
    fireEvent.click(screen.getByRole('tab', { name: 'Seus dados' }));
    view.rerender(<App session={session(memoryStore(data))} />);
    expect(screen.getByRole('tab', { name: 'Seus dados', selected: true })).toBeTruthy();
  });
  it('pelo menu, Configurações abre no topo', () => {
    open();
    press('Configurações');
    expect(screen.getByRole('tab', { name: 'Período', selected: true })).toBeTruthy();
  });
});
