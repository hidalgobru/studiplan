import { describe, expect, it } from 'vitest';
import type { DayCapacity } from '../src/capacity';
import { allocateByDeadline } from '../src/feasibility';
import type { PlanTask } from '../src/types';

const ctx = { today: '2026-11-16', granularity: 15 };
const cap = (date: string, minutes: number): DayCapacity => ({
  date,
  free: minutes ? [{ start: 480, end: 480 + minutes }] : [],
  rawMinutes: minutes,
  netMinutes: minutes,
});
// seg–qui com 2 h cada; sexta sem disponibilidade
const week = [cap('2026-11-16', 120), cap('2026-11-17', 120), cap('2026-11-18', 120), cap('2026-11-19', 120), cap('2026-11-20', 0)];
const task = (over: Partial<PlanTask>): PlanTask => ({
  id: 'a', title: 'T', dueDate: '2026-11-19', dueMinute: 1440, priority: 2,
  remainingMinutes: 60, minBlock: 30, maxBlock: 120, ...over,
});
const byId = (r: ReturnType<typeof allocateByDeadline>) =>
  Object.fromEntries(r.map((x) => [x.task.id, [x.schedulable, x.missing]]));

describe('allocateByDeadline', () => {
  it('caso 11 h para 8 h: o déficit de 3 h cai na última atividade', () => {
    const tasks = [
      task({ id: 'A', dueDate: '2026-11-18', remainingMinutes: 180, priority: 2 }),
      task({ id: 'B', dueDate: '2026-11-19', remainingMinutes: 240, priority: 3 }),
      task({ id: 'C', dueDate: '2026-11-20', remainingMinutes: 240, priority: 1 }),
    ];
    expect(byId(allocateByDeadline(tasks, week, ctx))).toEqual({ A: [180, 0], B: [240, 0], C: [60, 180] });
  });
  it('mesmo prazo e capacidade insuficiente: a de menor prioridade recebe o déficit', () => {
    const tasks = [
      task({ id: 'hi', priority: 3, remainingMinutes: 100 }),
      task({ id: 'lo', priority: 1, remainingMinutes: 100 }),
    ];
    const ordered = [tasks[0]!, tasks[1]!];
    const w = [cap('2026-11-16', 120), cap('2026-11-17', 0)];
    expect(byId(allocateByDeadline(ordered, w, ctx))).toEqual({ hi: [100, 0], lo: [20, 80] });
  });
  it('tarefa vencida usa a capacidade de todo o horizonte, do dia mais cedo ao mais tarde', () => {
    const r = allocateByDeadline([task({ id: 'v', dueDate: '2026-11-10', remainingMinutes: 200 })], week, ctx);
    expect(byId(r)).toEqual({ v: [200, 0] });
  });
  it('respeita notBefore', () => {
    const r = allocateByDeadline([task({ id: 'n', notBefore: '2026-11-18', dueDate: '2026-11-19', remainingMinutes: 300 })], week, ctx);
    expect(byId(r)).toEqual({ n: [240, 60] });
  });
  it('no dia do prazo só conta o que vem antes de dueMinute', () => {
    const w = [{ date: '2026-11-16', free: [{ start: 480, end: 720 }], rawMinutes: 240, netMinutes: 240 }];
    const r = allocateByDeadline([task({ id: 'd', dueDate: '2026-11-16', dueMinute: 600, remainingMinutes: 240 })], w, ctx);
    expect(byId(r)).toEqual({ d: [120, 120] });
  });
});
