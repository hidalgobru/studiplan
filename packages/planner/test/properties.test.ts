import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { buildCapacity, isOverdue } from '../src/capacity';
import { normalizeInput } from '../src/normalize';
import { expandAvailability } from '../src/availability';
import { isWithinMargin } from '../src/deadline';
import { plan } from '../src/plan';
import { relocateBlocks } from '../src/relocate';
import { addDays } from '../src/time';
import { DEFAULT_SETTINGS, type Block, type PlanInput, type PlanTask, type TimeWindow } from '../src/types';

const TODAY = '2026-11-16';
// Semente fixa por padrão (execução reproduzível em CI); FC_SEED=outro_numero explora outros casos.
const RUNS = { numRuns: Number(process.env.FC_RUNS ?? 200), seed: Number(process.env.FC_SEED ?? 20261114) };

// ---- geradores
// Janelas podem se sobrepor, vir fora de ordem e passar de 0–1440: o planner as normaliza.
const windowsArb = fc
  .array(fc.record({ start: fc.integer({ min: -30, max: 1300 }), len: fc.integer({ min: 10, max: 300 }) }), { maxLength: 3 })
  .map((raw): TimeWindow[] => raw.map((w) => ({ start: w.start, end: w.start + w.len })));

// Datas podem se repetir (o planner une as janelas do mesmo dia).
const daysArb = fc
  .array(fc.record({ offset: fc.integer({ min: 0, max: 15 }), windows: windowsArb }), { minLength: 0, maxLength: 20 })
  .map((ds) => ds.map((d) => ({ date: addDays(TODAY, d.offset), windows: d.windows })));

const taskArb = (id: string): fc.Arbitrary<PlanTask> =>
  fc.record({
    id: fc.constant(id),
    title: fc.constant('Atividade ' + id),
    dueDate: fc.integer({ min: -3, max: 13 }).map((n) => addDays(TODAY, n)), // inclui atrasadas
    dueMinute: fc.oneof(fc.constant(1440), fc.integer({ min: 480, max: 1200 })),
    priority: fc.constantFrom<1 | 2 | 3>(1, 2, 3),
    remainingMinutes: fc.integer({ min: 15, max: 600 }),
    minBlock: fc.integer({ min: 15, max: 60 }),
    maxBlock: fc.integer({ min: 60, max: 180 }),
    marginMinutes: fc.constantFrom(0, 1440, 2880),
    notBefore: fc.option(fc.integer({ min: 0, max: 8 }).map((n) => addDays(TODAY, n)), { nil: undefined }),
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
const norm = (i: PlanInput): PlanInput => {
  const n = normalizeInput(i);
  if ('fatal' in n) throw new Error('o gerador deveria produzir entradas válidas');
  return n.input;
};
// Só blocos travados que ainda não terminaram abatem o esforço (contrato de `locked`).
const lockedMinutes = (i: PlanInput, id: string) =>
  i.locked
    .filter((b) => b.taskId === id && !(b.date < i.today || (b.date === i.today && b.end <= i.nowMinute)))
    .reduce((s, b) => s + b.end - b.start, 0);
const noOverlap = (bs: Array<{ date: string; start: number; end: number }>) => {
  for (let x = 0; x < bs.length; x++)
    for (let y = x + 1; y < bs.length; y++) if (bs[x]!.date === bs[y]!.date) expect(overlaps(bs[x]!, bs[y]!)).toBe(false);
};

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
        const n = norm(i); // janelas já unidas e recortadas em 0–1440
        for (const b of plan(i).blocks) {
          const d = n.days.find((x) => x.date === b.date)!;
          expect(d.windows.some((w) => w.start <= b.start && b.end <= w.end)).toBe(true);
          expect(i.locked.some((l) => l.date === b.date && overlaps(l, b))).toBe(false);
          if (b.date === i.today) expect(b.start).toBeGreaterThanOrEqual(i.nowMinute);
        }
      }),
      RUNS,
    );
  });

  it('nenhum bloco passa do prazo; atrasadas ficam de hoje em diante; notBefore é respeitado', () => {
    fc.assert(
      fc.property(inputArb, (i) => {
        for (const b of plan(i).blocks) {
          const t = i.tasks.find((x) => x.id === b.taskId)!;
          if (isOverdue(t, { today: i.today, nowMinute: i.nowMinute, granularity: 15 })) expect(b.date >= i.today).toBe(true);
          else expect(b.date < t.dueDate || (b.date === t.dueDate && b.end <= t.dueMinute)).toBe(true);
          if (t.notBefore !== undefined) expect(b.date >= t.notBefore).toBe(true);
        }
      }),
      RUNS,
    );
  });

  it('conservação: blocos + déficit + adiado = esforço restante (descontados os travados)', () => {
    fc.assert(
      fc.property(inputArb, (i) => {
        const r = plan(i);
        for (const t of i.tasks) {
          const eff = Math.max(0, t.remainingMinutes - lockedMinutes(i, t.id));
          const placed = r.blocks.filter((b) => b.taskId === t.id).reduce((s, b) => s + b.end - b.start, 0);
          const missing = r.deficits.filter((d) => d.taskId === t.id).reduce((s, d) => s + d.missingMinutes, 0);
          const deferred = r.deferred.filter((d) => d.taskId === t.id).reduce((s, d) => s + d.minutes, 0);
          expect(placed + missing + deferred).toBe(eff);
        }
      }),
      RUNS,
    );
  });

  it('minutos planejados por dia ≤ capacidade líquida do dia', () => {
    fc.assert(
      fc.property(inputArb, (i) => {
        const cap = new Map(buildCapacity(norm(i)).map((d) => [d.date, d.netMinutes]));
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

  it('replanejar depois de mudar a disponibilidade mantém as invariantes e a conservação', () => {
    fc.assert(
      fc.property(inputArb, fc.integer({ min: 0, max: 5 }), (i, k) => {
        const r1 = plan(i);
        const changed: PlanInput = { ...i, days: i.days.filter((_, idx) => idx % 6 !== k) };
        const r2 = plan({ ...changed, previous: r1.blocks });
        const n = norm(changed);
        noOverlap(r2.blocks);
        for (const b of r2.blocks) {
          const d = n.days.find((x) => x.date === b.date);
          expect(d?.windows.some((w) => w.start <= b.start && b.end <= w.end)).toBe(true);
        }
        for (const t of changed.tasks) {
          const eff = Math.max(0, t.remainingMinutes - lockedMinutes(changed, t.id));
          const placed = r2.blocks.filter((b) => b.taskId === t.id).reduce((s, b) => s + b.end - b.start, 0);
          const missing = r2.deficits.filter((d) => d.taskId === t.id).reduce((s, d) => s + d.missingMinutes, 0);
          const deferred = r2.deferred.filter((d) => d.taskId === t.id).reduce((s, d) => s + d.minutes, 0);
          expect(placed + missing + deferred).toBe(eff);
        }
        // tudo que sobrou do plano anterior ou saiu em `removed`, ou está mantido
        expect(r2.diff!.kept.length + r2.diff!.removed.length).toBe(r1.blocks.length);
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

  it('nunca lança com qualquer valor arbitrário (JSON editado à mão)', () => {
    fc.assert(
      fc.property(fc.anything(), (x) => {
        expect(() => plan(x as PlanInput)).not.toThrow();
      }),
      RUNS,
    );
  });

  it('desempenho: 200 atividades e 14 dias em menos de 3 s (folga para CI lenta)', () => {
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
    expect(performance.now() - t0).toBeLessThan(3000);
  });
});

describe('propriedades: folga, realocação e disponibilidade', () => {
  const ctxOf = (i: PlanInput) => ({ today: i.today, nowMinute: i.nowMinute, granularity: 15 });
  const total = (r: ReturnType<typeof plan>) => r.deficits.reduce((s, d) => s + d.missingMinutes, 0);

  it('a folga nunca aumenta o déficit', () => {
    fc.assert(
      fc.property(inputArb, (i) => {
        const semFolga = { ...i, tasks: i.tasks.map((t) => ({ ...t, marginMinutes: 0 })) };
        expect(total(plan(i))).toBeLessThanOrEqual(total(plan(semFolga)));
      }),
      RUNS,
    );
  });

  it('um bloco é "sem folga" se e somente se cai na folga de atividade não atrasada', () => {
    fc.assert(
      fc.property(inputArb, (i) => {
        for (const b of plan(i).blocks) {
          const t = i.tasks.find((x) => x.id === b.taskId)!;
          expect(b.noMargin === true).toBe(!isOverdue(t, ctxOf(i)) && isWithinMargin(b, t));
        }
      }),
      RUNS,
    );
  });

  it('realocar: destinos não se sobrepõem, cabem na disponibilidade e no prazo, e nada se perde', () => {
    fc.assert(
      fc.property(inputArb, (i) => {
        const blocks = plan(i).blocks;
        const first = blocks[0]?.date;
        const move = blocks.filter((b) => b.date === first);
        const others = blocks.filter((b) => b.date !== first);
        const r = relocateBlocks({ input: i, move, others });
        expect(r.moved.length + r.failed.length).toBe(move.length);
        const n = norm(i);
        const destinations = r.moved.map((m) => m.to);
        noOverlap([...destinations, ...others, ...r.failed]);
        for (const to of destinations) {
          expect(n.days.find((d) => d.date === to.date)!.windows.some((w) => w.start <= to.start && to.end <= w.end)).toBe(true);
          expect(n.locked.some((l) => l.date === to.date && overlaps(l, to))).toBe(false);
          const t = i.tasks.find((x) => x.id === to.taskId)!;
          if (!isOverdue(t, ctxOf(i))) expect(to.date < t.dueDate || (to.date === t.dueDate && to.end <= t.dueMinute)).toBe(true);
        }
      }),
      RUNS,
    );
  });

  it('sem déficit, o próximo plano mantém o bloco que acabou de ser realocado', () => {
    fc.assert(
      fc.property(inputArb, fc.nat(), (i, k) => {
        const semFolga = { ...i, locked: [], tasks: i.tasks.map((t) => ({ ...t, marginMinutes: 0 })) };
        const r1 = plan(semFolga);
        fc.pre(r1.deficits.length === 0 && r1.blocks.length > 0);
        const index = k % r1.blocks.length;
        const others = r1.blocks.filter((_, n) => n !== index);
        const r = relocateBlocks({ input: semFolga, move: [r1.blocks[index]!], others });
        for (const m of r.moved) {
          const next = plan({ ...semFolga, previous: [...others, m.to] });
          expect(next.blocks.some((b) => b.taskId === m.to.taskId && b.date === m.to.date && b.start === m.to.start && b.end === m.to.end)).toBe(true);
        }
      }),
      RUNS,
    );
  });

  it('expandAvailability nunca lança e devolve janelas ordenadas, sem sobreposição, em 0–1440', () => {
    const num = fc.oneof(fc.integer({ min: -200, max: 1600 }), fc.constant(Number.NaN));
    const date = fc.integer({ min: -2, max: 10 }).map((n) => addDays(TODAY, n));
    const weekday = fc.integer({ min: 0, max: 6 });
    const rule = fc.record({ weekday, start: num, end: num });
    const commitment = fc.record(
      {
        id: fc.string(), title: fc.string(), kind: fc.constantFrom('class' as const, 'other' as const), start: num, end: num,
        weekdays: fc.array(weekday, { maxLength: 3 }), date, from: date, until: date,
      },
      { requiredKeys: ['id', 'title', 'kind', 'start', 'end'] },
    );
    const exception = fc.record(
      { date, kind: fc.constantFrom('blocked' as const, 'extra' as const), start: num, end: num },
      { requiredKeys: ['date', 'kind'] },
    );
    fc.assert(
      fc.property(fc.array(rule, { maxLength: 8 }), fc.array(commitment, { maxLength: 5 }), fc.array(exception, { maxLength: 5 }), (rules, commitments, exceptions) => {
        const out = expandAvailability({ from: TODAY, days: 8, rules, commitments, exceptions });
        expect(out).toHaveLength(8);
        for (const d of out)
          d.windows.forEach((w, k) => {
            expect(w.start >= 0 && w.end <= 1440 && w.start < w.end).toBe(true);
            if (k > 0) expect(w.start).toBeGreaterThanOrEqual(d.windows[k - 1]!.end);
          });
      }),
      RUNS,
    );
    fc.assert(fc.property(fc.anything(), (x) => { expect(() => expandAvailability(x as never)).not.toThrow(); }), RUNS);
    fc.assert(fc.property(fc.anything(), (x) => { expect(() => relocateBlocks(x as never)).not.toThrow(); }), RUNS);
  });
});
