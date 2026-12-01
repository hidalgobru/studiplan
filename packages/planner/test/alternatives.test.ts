import { describe, expect, it } from 'vitest';
import { buildAlternatives } from '../src/alternatives';
import { plan } from '../src/plan';
import type { DayCapacity } from '../src/capacity';
import type { Allocation } from '../src/feasibility';
import type { Deficit, PlanTask } from '../src/types';

const ctx = { today: '2026-11-16', granularity: 15 };
const cap = (date: string, net: number, raw = net): DayCapacity => ({
  date, free: net ? [{ start: 480, end: 480 + raw }] : [], rawMinutes: raw, netMinutes: net,
});
const task = (id: string, due: string, remaining: number, title = id): PlanTask => ({
  id, title, dueDate: due, dueMinute: 1440, priority: 2, remainingMinutes: remaining, minBlock: 30, maxBlock: 120,
});
const A = task('A', '2026-11-18', 180);
const B = task('B', '2026-11-19', 240);
const C = task('C', '2026-11-20', 240, 'Lista');
const allocations: Allocation[] = [
  { task: A, schedulable: 180, missing: 0, deferred: 0 },
  { task: B, schedulable: 240, missing: 0, deferred: 0 },
  { task: C, schedulable: 60, missing: 180, deferred: 0 },
];
const deficits: Deficit[] = [{ taskId: 'C', missingMinutes: 180, dueDate: '2026-11-20', reason: 'x' }];
const week = (raw = 120) => [
  cap('2026-11-16', 120, raw), cap('2026-11-17', 120, raw), cap('2026-11-18', 120, raw), cap('2026-11-19', 120, raw), cap('2026-11-20', 0),
];

describe('buildAlternatives', () => {
  it('sem déficits não há alternativas', () => {
    expect(buildAlternatives([], allocations, week(), ctx)).toEqual([]);
  });
  it('déficit de 180 min: liberar tempo, reduzir escopo e entrega parcial', () => {
    const r = buildAlternatives(deficits, allocations, week(), ctx);
    expect(r).toContainEqual(expect.objectContaining({ kind: 'free-time', minutes: 180 }));
    expect(r).toContainEqual(expect.objectContaining({ kind: 'reduce-scope', taskId: 'C', minutes: 60 }));
    expect(r).toContainEqual(expect.objectContaining({ kind: 'partial-delivery', taskId: 'C', minutes: 60 }));
    expect(r.every((a) => a.description.length > 0)).toBe(true);
  });
  it('use-reserve só aparece quando a reserva cobre o déficit total', () => {
    expect(buildAlternatives(deficits, allocations, week(120), ctx).some((a) => a.kind === 'use-reserve')).toBe(false);
    const r = buildAlternatives(deficits, allocations, week(180), ctx); // 4 dias × 60 min de reserva = 240 ≥ 180
    expect(r).toContainEqual(expect.objectContaining({ kind: 'use-reserve', minutes: 180 }));
  });
  it('extend-due só aparece quando a capacidade futura cobre a atividade', () => {
    expect(buildAlternatives(deficits, allocations, week(), ctx).some((a) => a.kind === 'extend-due')).toBe(false);
    const more = [...week(), cap('2026-11-23', 240), cap('2026-11-24', 240)];
    const r = buildAlternatives(deficits, allocations, more, ctx);
    expect(r).toContainEqual(expect.objectContaining({ kind: 'extend-due', taskId: 'C', date: '2026-11-23' }));
  });
  it('é determinística', () => {
    expect(buildAlternatives(deficits, allocations, week(180), ctx)).toEqual(buildAlternatives(deficits, allocations, week(180), ctx));
  });
});

describe('alternativas quando o tempo livre vem picado', () => {
  const input = (days: number) => ({
    today: '2026-11-16',
    nowMinute: 0,
    days: Array.from({ length: days }, (_, i) => ({ date: `2026-11-${16 + i}`, windows: [{ start: 480, end: 510 }] })),
    tasks: [task('A', `2026-11-${15 + days}`, 120)],
    locked: [],
    settings: { dailyCapMinutes: 240, bufferRatio: 0.2, maxBlocksPerTaskPerDay: 2, granularity: 15 },
  });
  it('não sugere reduzir para um tempo que também não caberia', () => {
    const r = plan(input(3));
    expect(r.blocks).toEqual([]);
    expect(r.alternatives.filter((a) => a.kind === 'reduce-scope' || a.kind === 'partial-delivery')).toEqual([]);
  });
  it('sugere o que de fato foi colocado', () => {
    const r = plan(input(1));
    const placed = r.blocks.reduce((s, b) => s + b.end - b.start, 0);
    for (const a of r.alternatives.filter((x) => x.kind === 'reduce-scope' || x.kind === 'partial-delivery')) {
      expect(a.minutes).toBe(placed);
    }
  });
});
