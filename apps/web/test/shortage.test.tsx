// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { emptyData, type AppData, type Task } from '../src/data/schema';
import { shortageCause } from '../src/domain/planning';
import type { Session } from '../src/session/session';
import { App } from '../src/ui/App';
import { memoryStore } from './helpers';

const NOW = new Date(2026, 11, 2, 12, 0); // quarta
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const task: Task = {
  id: 't', courseId: null, title: 'Prova de SO II', kind: 'exam', dueDate: '2026-12-08', dueMinute: 1155, priority: 2,
  estimatedMinutes: 15, status: 'open', createdAt: '2026-11-30T12:00:00.000Z', completedAt: null,
};
const wednesday = { weekday: 3, start: 960, end: 1020 };
const work = { id: 'c', title: 'Estágio', kind: 'other' as const, weekdays: [1, 2, 3, 4, 5], start: 510, end: 1050 };
const data = (extra: Partial<AppData>): AppData => ({ ...emptyData(), tasks: [task], ...extra });
const BUSY = 'Seus horários marcados até lá estão ocupados por compromissos.';

describe('motivo da falta de lugar', () => {
  it('nada marcado até o prazo', () => {
    // quarta depois da prova não conta
    const d = data({ availabilityRules: [wednesday], availabilityExceptions: [{ date: '2026-12-02', kind: 'blocked' }] });
    expect(shortageCause(d, 't', NOW)).toBe('Você não marcou horários para estudar até lá.');
  });
  it('marcados, mas cobertos por compromissos', () => {
    expect(shortageCause(data({ availabilityRules: [wednesday], commitments: [work] }), 't', NOW)).toBe(BUSY);
  });
  it('há tempo livre, mas não basta', () => {
    expect(shortageCause(data({ availabilityRules: [wednesday] }), 't', NOW)).toBe(
      'Os horários livres até lá não bastam, considerando o limite diário, a folga e as outras atividades.',
    );
  });
  it('atrasada', () => {
    expect(shortageCause(data({ tasks: [{ ...task, dueDate: '2026-12-01' }] }), 't', NOW)).toBe('A atividade está atrasada.');
  });
  it('Início, Atividades e Alternativas dizem o motivo uma vez só', () => {
    const store = memoryStore({ onboardingCompletedAt: '2026-11-30T12:00:00.000Z', tasks: [task], availabilityRules: [wednesday], commitments: [work] });
    const state = { kind: 'ready' as const, store, folderName: 'x' };
    render(<App session={{ state, subscribe: () => () => {} } as unknown as Session} />);
    const once = () => {
      const t = document.body.textContent ?? '';
      expect(t).toContain(BUSY);
      expect(t.match(/Falta lugar para/g)).toHaveLength(1);
    };
    once();
    fireEvent.click(screen.getByRole('button', { name: 'Ver alternativas' }));
    once();
    fireEvent.click(screen.getByRole('button', { name: 'Atividades' }));
    once();
  });
});
