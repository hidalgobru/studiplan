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
});
