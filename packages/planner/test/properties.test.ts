import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildCapacity } from '../src/capacity';
import { plan } from '../src/plan';
import { addDays } from '../src/time';
import { DEFAULT_SETTINGS, type Block, type PlanInput, type PlanTask, type TimeWindow } from '../src/types';

const TODAY = '2026-11-16';
const RUNS = { numRuns: 200 };

// ---- geradores
const windowsArb = fc
  .array(fc.record({ start: fc.integer({ min: 360, max: 1200 }), len: fc.integer({ min: 10, max: 300 }) }), { maxLength: 3 })
  .map((raw): TimeWindow[] => {
    const out: TimeWindow[] = [];
    let cursor = 0;
    for (const w of [...raw].sort((a, b) => a.start - b.start)) {
      const start = Math.max(w.start, cursor);
      const end = Math.min(1440, w.start + w.len);
      if (end > start) {
        out.push({ start, end });
        cursor = end;
      }
    }
    return out;
  });

const daysArb = fc
  .array(windowsArb, { minLength: 0, maxLength: 16 })
  .map((ws) => ws.map((windows, i) => ({ date: addDays(TODAY, i), windows })));

const taskArb = (id: string): fc.Arbitrary<PlanTask> =>
  fc.record({
    id: fc.constant(id),
    title: fc.constant('Atividade ' + id),
    dueDate: fc.integer({ min: 0, max: 13 }).map((n) => addDays(TODAY, n)),
    dueMinute: fc.oneof(fc.constant(1440), fc.integer({ min: 480, max: 1200 })),
    priority: fc.constantFrom<1 | 2 | 3>(1, 2, 3),
    remainingMinutes: fc.integer({ min: 15, max: 600 }),
    minBlock: fc.integer({ min: 15, max: 60 }),
    maxBlock: fc.integer({ min: 60, max: 180 }),
  });

const tasksArb = fc
  .integer({ min: 0, max: 12 })
  .chain((n) => fc.tuple(...Array.from({ length: n }, (_, i) => taskArb('t' + i))));

const lockedArb: fc.Arbitrary<Block[]> = fc.array(
  fc
    .record({
      taskId: fc.constantFrom('t0', 't1', 't2'),
      date: fc.integer({ min: 0, max: 6 }).map((n) => addDays(TODAY, n)),
      start: fc.integer({ min: 360, max: 1100 }),
      len: fc.integer({ min: 15, max: 120 }),
    })
    .map((b) => ({ taskId: b.taskId, date: b.date, start: b.start, end: b.start + b.len })),
  { maxLength: 3 },
);

const inputArb: fc.Arbitrary<PlanInput> = fc.record({
  today: fc.constant(TODAY),
  nowMinute: fc.integer({ min: 0, max: 900 }),
  days: daysArb,
  tasks: tasksArb,
  locked: lockedArb,
  settings: fc.record({
    dailyCapMinutes: fc.integer({ min: 60, max: 600 }),
    bufferRatio: fc.constantFrom(0, 0.1, 0.2, 0.3),
    maxBlocksPerTaskPerDay: fc.integer({ min: 1, max: 3 }),
    granularity: fc.constantFrom(5, 15, 30),
  }),
});

// entradas possivelmente inválidas
const dirtyTaskArb: fc.Arbitrary<PlanTask> = fc.record({
  id: fc.constantFrom('a', 'b', 'c'),
  title: fc.constant('x'),
  dueDate: fc.integer({ min: -5, max: 20 }).map((n) => addDays(TODAY, n)),
  dueMinute: fc.integer({ min: 0, max: 1440 }),
  priority: fc.constantFrom<1 | 2 | 3>(1, 2, 3),
  remainingMinutes: fc.integer({ min: -50, max: 600 }),
  minBlock: fc.integer({ min: -10, max: 200 }),
  maxBlock: fc.integer({ min: -10, max: 200 }),
});
const dirtyInputArb: fc.Arbitrary<PlanInput> = fc
  .tuple(inputArb, fc.array(dirtyTaskArb, { maxLength: 8 }))
  .map(([i, tasks]) => ({ ...i, tasks }));

// ---- auxiliares
const overlaps = (a: { start: number; end: number }, b: { start: number; end: number }) =>
  a.start < b.end && b.start < a.end;
const lockedMinutes = (i: PlanInput, id: string) =>
  i.locked.filter((b) => b.taskId === id).reduce((s, b) => s + b.end - b.start, 0);

describe('propriedades do planner', () => {
  it('nenhum par de blocos se sobrepõe na mesma data', () => {
    fc.assert(
      fc.property(inputArb, (i) => {
        const bs = plan(i).blocks;
        for (let x = 0; x < bs.length; x++)
          for (let y = x + 1; y < bs.length; y++)
            if (bs[x]!.date === bs[y]!.date) expect(overlaps(bs[x]!, bs[y]!)).toBe(false);
      }),
      RUNS,
    );
  });

  it('todo bloco está numa janela de disponibilidade, fora de blocos travados e depois de "agora"', () => {
    fc.assert(
      fc.property(inputArb, (i) => {
        for (const b of plan(i).blocks) {
          const d = i.days.find((x) => x.date === b.date)!;
          expect(d.windows.some((w) => w.start <= b.start && b.end <= w.end)).toBe(true);
          expect(i.locked.some((l) => l.date === b.date && overlaps(l, b))).toBe(false);
          if (b.date === i.today) expect(b.start).toBeGreaterThanOrEqual(i.nowMinute);
        }
      }),
      RUNS,
    );
  });

  it('nenhum bloco termina depois do prazo (vencidas só hoje)', () => {
    fc.assert(
      fc.property(inputArb, (i) => {
        for (const b of plan(i).blocks) {
          const t = i.tasks.find((x) => x.id === b.taskId)!;
          if (t.dueDate < i.today) expect(b.date).toBe(i.today);
          else expect(b.date < t.dueDate || (b.date === t.dueDate && b.end <= t.dueMinute)).toBe(true);
        }
      }),
      RUNS,
    );
  });

  it('conservação: blocos + déficit = esforço restante (descontados os travados)', () => {
    fc.assert(
      fc.property(inputArb, (i) => {
        const r = plan(i);
        for (const t of i.tasks) {
          const eff = Math.max(0, t.remainingMinutes - lockedMinutes(i, t.id));
          const placed = r.blocks.filter((b) => b.taskId === t.id).reduce((s, b) => s + b.end - b.start, 0);
          const missing = r.deficits.filter((d) => d.taskId === t.id).reduce((s, d) => s + d.missingMinutes, 0);
          expect(placed + missing).toBe(eff);
        }
      }),
      RUNS,
    );
  });

  it('minutos planejados por dia ≤ capacidade líquida do dia', () => {
    fc.assert(
      fc.property(inputArb, (i) => {
        const cap = new Map(buildCapacity(i).map((d) => [d.date, d.netMinutes]));
        const used = new Map<string, number>();
        for (const b of plan(i).blocks) used.set(b.date, (used.get(b.date) ?? 0) + b.end - b.start);
        for (const [date, m] of used) expect(m).toBeLessThanOrEqual(cap.get(date) ?? 0);
      }),
      RUNS,
    );
  });

  it('blocos não excedem maxBlock da atividade', () => {
    fc.assert(
      fc.property(inputArb, (i) => {
        for (const b of plan(i).blocks) {
          const t = i.tasks.find((x) => x.id === b.taskId)!;
          expect(b.end - b.start).toBeLessThanOrEqual(t.maxBlock);
        }
      }),
      RUNS,
    );
  });

  it('determinismo: mesma entrada → mesma saída, sem mutar a entrada', () => {
    fc.assert(
      fc.property(inputArb, (i) => {
        const copy = structuredClone(i);
        const r1 = plan(i);
        expect(i).toEqual(copy);
        expect(plan(structuredClone(i))).toEqual(r1);
      }),
      RUNS,
    );
  });

  it('estabilidade: replanejar sem mudanças não altera nada', () => {
    fc.assert(
      fc.property(inputArb, (i) => {
        const r1 = plan(i);
        const r2 = plan({ ...i, previous: r1.blocks });
        expect(r2.diff!.added).toEqual([]);
        expect(r2.diff!.removed).toEqual([]);
        expect(r2.blocks).toEqual(r1.blocks);
      }),
      RUNS,
    );
  });

  it('nunca lança, mesmo com entradas inválidas', () => {
    fc.assert(
      fc.property(dirtyInputArb, (i) => {
        expect(() => plan(i)).not.toThrow();
      }),
      RUNS,
    );
  });

  it('desempenho: 200 atividades e 60 dias em menos de 1 s', () => {
    const days = Array.from({ length: 60 }, (_, n) => ({
      date: addDays(TODAY, n),
      windows: [
        { start: 480, end: 720 },
        { start: 840, end: 1080 },
      ],
    }));
    const tasks: PlanTask[] = Array.from({ length: 200 }, (_, n) => ({
      id: 't' + String(n).padStart(3, '0'),
      title: 'T' + n,
      dueDate: addDays(TODAY, n % 14),
      dueMinute: 1440,
      priority: ((n % 3) + 1) as 1 | 2 | 3,
      remainingMinutes: 30 + (n % 8) * 15,
      minBlock: 30,
      maxBlock: 120,
    }));
    const input: PlanInput = { today: TODAY, nowMinute: 0, days, tasks, locked: [], settings: DEFAULT_SETTINGS };
    const t0 = performance.now();
    plan(input);
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});
