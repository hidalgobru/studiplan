import { describe, expect, it } from 'vitest';
import { plan } from '../src/plan';
import { base, day, elevenForEight, task } from './golden/scenarios';

const mon = '2026-11-16', tue = '2026-11-17', wed = '2026-11-18';
const three = (monWindows: Array<[number, number]> = [[480, 600]]) => [day(mon, ...monWindows), day(tue, [480, 600]), day(wed, [480, 600])];
const taskA = () => task('A', { remainingMinutes: 240, dueDate: wed });

describe('replanejamento estável', () => {
  it('sem mudanças: diff vazio e blocos idênticos (com e sem déficit)', () => {
    for (const input of [elevenForEight(), base({ days: three(), tasks: [taskA()] })]) {
      const r1 = plan(input);
      const r2 = plan({ ...input, previous: r1.blocks });
      expect(r2.diff!.added).toEqual([]);
      expect(r2.diff!.removed).toEqual([]);
      expect(r2.blocks).toEqual(r1.blocks);
      expect(r2.deficits).toEqual(r1.deficits);
    }
  });
  it('sem previous não há diff', () => {
    expect(plan(base({ days: three(), tasks: [taskA()] })).diff).toBeUndefined();
  });
  it('removeu disponibilidade de um dia: só os blocos desse dia saem; o resto fica', () => {
    const r1 = plan(base({ days: three(), tasks: [taskA()] }));
    expect(r1.blocks.map((b) => b.date)).toEqual([mon, tue]);
    const r2 = plan(base({ days: three([]), tasks: [taskA()], previous: r1.blocks }));
    expect(r2.diff!.removed.map((b) => b.date)).toEqual([mon]);
    expect(r2.diff!.kept.map((b) => b.date)).toEqual([tue]);
    expect(r2.diff!.added.map((b) => [b.date, b.end - b.start])).toEqual([[wed, 120]]);
    expect(r2.blocks.map((b) => b.date)).toEqual([tue, wed]);
  });
  it('blocos travados nunca aparecem em added/removed e não são ocupados', () => {
    const locked = [{ taskId: 'A', date: mon, start: 480, end: 540 }];
    const input = base({ days: three(), locked, tasks: [taskA()] });
    const r1 = plan(input);
    const r2 = plan({ ...input, previous: r1.blocks });
    expect(r2.diff!.added).toEqual([]);
    expect(r2.diff!.removed).toEqual([]);
    expect(r2.blocks.some((b) => b.date === mon && b.start < 540)).toBe(false);
  });
  it('atividade concluída (some da lista): seus blocos anteriores vão para removed', () => {
    const r1 = plan(base({ days: three(), tasks: [taskA()] }));
    const r2 = plan(base({ days: three(), tasks: [], previous: r1.blocks }));
    expect(r2.diff!.removed).toHaveLength(r1.blocks.length);
    expect(r2.blocks).toEqual([]);
  });
  it('atividade atrasada com esforço restante entra em added a partir de hoje', () => {
    const r = plan(base({ days: three(), tasks: [task('V', { dueDate: '2026-11-10', remainingMinutes: 60 })], previous: [] }));
    expect(r.diff!.added).toHaveLength(1);
    expect(r.diff!.added[0]!.date).toBe(mon);
  });
  it('blocos do passado ou anteriores a "agora" não são mantidos', () => {
    const r1 = plan(base({ days: three(), tasks: [taskA()] }));
    const r2 = plan(base({ days: three(), tasks: [taskA()], previous: r1.blocks, nowMinute: 600 }));
    expect(r2.diff!.removed.some((b) => b.date === mon)).toBe(true);
    expect(r2.blocks.every((b) => b.date !== mon || b.start >= 600)).toBe(true);
  });
  it('não mantém bloco que ficou depois do novo prazo', () => {
    const r1 = plan(base({ days: three(), tasks: [taskA()] }));
    const r2 = plan(base({ days: three(), tasks: [{ ...taskA(), dueDate: mon, remainingMinutes: 60 }], previous: r1.blocks }));
    expect(r2.diff!.removed.some((b) => b.date === tue)).toBe(true);
  });
  it('regressão: o limite de blocos por atividade por dia vale também para blocos mantidos', () => {
    // contraexemplo mínimo achado pelo fast-check: o 2º passe ignorava o bloco já mantido e criava outro no mesmo dia
    const input = base({
      days: [day(mon, [360, 425])],
      settings: { dailyCapMinutes: 65, bufferRatio: 0, maxBlocksPerTaskPerDay: 1, granularity: 5 },
      tasks: [
        task('t0', { dueDate: mon, remainingMinutes: 15, minBlock: 15, maxBlock: 60, priority: 1 }),
        task('t1', { dueDate: mon, remainingMinutes: 15, minBlock: 15, maxBlock: 60, priority: 1 }),
        task('t2', { dueDate: tue, dueMinute: 480, remainingMinutes: 15, minBlock: 15, maxBlock: 60, priority: 1 }),
        task('t3', { dueDate: mon, remainingMinutes: 61, minBlock: 15, maxBlock: 60, priority: 1 }),
      ],
    });
    const r1 = plan(input);
    const r2 = plan({ ...input, previous: r1.blocks });
    expect(r2.diff!.added).toEqual([]);
    expect(r2.blocks).toEqual(r1.blocks);
    expect(r2.deficits).toEqual(r1.deficits);
  });
  it('regressão: sobra que não coube no 1º plano continua sem caber no replanejamento', () => {
    // contraexemplo do fast-check: o replanejamento re-dividia a sobra e achava um encaixe de 15 min que o 1º plano não tentou
    const input = {"today":"2026-11-16","nowMinute":0,"days":[{"date":"2026-11-16","windows":[]},{"date":"2026-11-17","windows":[{"start":360,"end":385}]},{"date":"2026-11-18","windows":[{"start":360,"end":450}]},{"date":"2026-11-19","windows":[{"start":360,"end":535}]}],"tasks":[{"id":"t0","title":"Atividade t0","dueDate":"2026-11-16","dueMinute":1440,"priority":1,"remainingMinutes":15,"minBlock":15,"maxBlock":60},{"id":"t1","title":"Atividade t1","dueDate":"2026-11-18","dueMinute":480,"priority":1,"remainingMinutes":41,"minBlock":15,"maxBlock":60},{"id":"t2","title":"Atividade t2","dueDate":"2026-11-16","dueMinute":1440,"priority":1,"remainingMinutes":15,"minBlock":15,"maxBlock":60},{"id":"t3","title":"Atividade t3","dueDate":"2026-11-19","dueMinute":480,"priority":1,"remainingMinutes":150,"minBlock":15,"maxBlock":75},{"id":"t4","title":"Atividade t4","dueDate":"2026-11-16","dueMinute":480,"priority":1,"remainingMinutes":15,"minBlock":15,"maxBlock":60},{"id":"t5","title":"Atividade t5","dueDate":"2026-11-16","dueMinute":480,"priority":1,"remainingMinutes":15,"minBlock":15,"maxBlock":60},{"id":"t6","title":"Atividade t6","dueDate":"2026-11-16","dueMinute":480,"priority":1,"remainingMinutes":15,"minBlock":15,"maxBlock":60},{"id":"t7","title":"Atividade t7","dueDate":"2026-11-16","dueMinute":1440,"priority":1,"remainingMinutes":15,"minBlock":15,"maxBlock":60},{"id":"t8","title":"Atividade t8","dueDate":"2026-11-16","dueMinute":1440,"priority":1,"remainingMinutes":15,"minBlock":15,"maxBlock":60},{"id":"t9","title":"Atividade t9","dueDate":"2026-11-16","dueMinute":480,"priority":1,"remainingMinutes":15,"minBlock":15,"maxBlock":60}],"locked":[],"settings":{"dailyCapMinutes":120,"bufferRatio":0.3,"maxBlocksPerTaskPerDay":1,"granularity":5}} as unknown as Parameters<typeof plan>[0];
    const r1 = plan(input);
    const r2 = plan({ ...input, previous: r1.blocks });
    expect(r2.diff!.added).toEqual([]);
    expect(r2.blocks).toEqual(r1.blocks);
  });
});
