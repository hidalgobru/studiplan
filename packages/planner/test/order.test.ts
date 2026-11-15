import { describe, expect, it } from 'vitest';
import type { DayCapacity } from '../src/capacity';
import { orderTasks } from '../src/order';
import type { PlanTask } from '../src/types';

const ctx = { today: '2026-11-16', granularity: 15 };
const cap = (date: string, minutes: number): DayCapacity => ({
  date,
  free: [{ start: 480, end: 480 + minutes }],
  rawMinutes: minutes,
  netMinutes: minutes,
});
const capacity = [cap('2026-11-16', 120), cap('2026-11-17', 120), cap('2026-11-18', 120), cap('2026-11-19', 120)];
const task = (over: Partial<PlanTask>): PlanTask => ({
  id: 'a', title: 'T', dueDate: '2026-11-19', dueMinute: 1440, priority: 2,
  remainingMinutes: 60, minBlock: 30, maxBlock: 120, ...over,
});

describe('orderTasks', () => {
  it('prazo mais cedo vem primeiro', () => {
    const r = orderTasks([task({ id: 'b', dueDate: '2026-11-19' }), task({ id: 'a', dueDate: '2026-11-17' })], capacity, ctx);
    expect(r.map((t) => t.id)).toEqual(['a', 'b']);
  });
  it('mesmo prazo: prioridade maior vem primeiro', () => {
    const r = orderTasks([task({ id: 'a', priority: 1 }), task({ id: 'b', priority: 3 })], capacity, ctx);
    expect(r.map((t) => t.id)).toEqual(['b', 'a']);
  });
  it('mesmo prazo e prioridade: menor folga primeiro', () => {
    const r = orderTasks([task({ id: 'a', remainingMinutes: 60 }), task({ id: 'b', remainingMinutes: 300 })], capacity, ctx);
    expect(r.map((t) => t.id)).toEqual(['b', 'a']);
  });
  it('empate total: id crescente', () => {
    const r = orderTasks([task({ id: 'b' }), task({ id: 'a' })], capacity, ctx);
    expect(r.map((t) => t.id)).toEqual(['a', 'b']);
  });
  it('não muta a entrada', () => {
    const input = [task({ id: 'b', dueDate: '2026-11-19' }), task({ id: 'a', dueDate: '2026-11-17' })];
    const copy = structuredClone(input);
    orderTasks(input, capacity, ctx);
    expect(input).toEqual(copy);
  });
});
