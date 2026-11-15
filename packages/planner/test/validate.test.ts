import { describe, expect, it } from 'vitest';
import { validateInput } from '../src/validate';
import { DEFAULT_SETTINGS, type PlanInput, type PlanTask } from '../src/types';

const task = (over: Partial<PlanTask> = {}): PlanTask => ({
  id: 't1',
  title: 'Trabalho',
  dueDate: '2026-11-20',
  dueMinute: 1440,
  priority: 2,
  remainingMinutes: 120,
  minBlock: 30,
  maxBlock: 120,
  ...over,
});
const input = (tasks: PlanTask[]): PlanInput => ({
  today: '2026-11-16',
  nowMinute: 0,
  days: [],
  tasks,
  locked: [],
  settings: DEFAULT_SETTINGS,
});

describe('validateInput', () => {
  it('mantém tarefas válidas sem issues', () => {
    const r = validateInput(input([task()]));
    expect(r.tasks).toHaveLength(1);
    expect(r.issues).toEqual([]);
  });
  it('remove tarefa concluída (esforço 0) sem emitir issue', () => {
    const r = validateInput(input([task({ remainingMinutes: 0 })]));
    expect(r.tasks).toEqual([]);
    expect(r.issues).toEqual([]);
  });
  it('mantém a primeira de ids duplicados e emite duplicate-id', () => {
    const r = validateInput(input([task({ title: 'A' }), task({ title: 'B' })]));
    expect(r.tasks.map((t) => t.title)).toEqual(['A']);
    expect(r.issues.map((i) => i.code)).toEqual(['duplicate-id']);
  });
  it('remove tarefa com minBlock > maxBlock e emite invalid-block-size', () => {
    const r = validateInput(input([task({ minBlock: 90, maxBlock: 60 })]));
    expect(r.tasks).toEqual([]);
    expect(r.issues.map((i) => i.code)).toEqual(['invalid-block-size']);
  });
  it('remove esforço negativo ou não inteiro e emite invalid-effort', () => {
    const r = validateInput(input([task({ id: 'a', remainingMinutes: -5 }), task({ id: 'b', remainingMinutes: 10.5 })]));
    expect(r.tasks).toEqual([]);
    expect(r.issues.map((i) => i.code)).toEqual(['invalid-effort', 'invalid-effort']);
  });
  it('mantém tarefa vencida e emite overdue', () => {
    const r = validateInput(input([task({ dueDate: '2026-11-10' })]));
    expect(r.tasks).toHaveLength(1);
    expect(r.issues.map((i) => i.code)).toEqual(['overdue']);
  });
  it('não muta a entrada', () => {
    const i = input([task({ remainingMinutes: 0 })]);
    const copy = structuredClone(i);
    validateInput(i);
    expect(i).toEqual(copy);
  });
});
