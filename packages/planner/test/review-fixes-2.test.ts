import { describe, expect, it } from 'vitest';
import { expandAvailability } from '../src/availability';
import { isWithinMargin, shiftDeadline } from '../src/deadline';
import { plan } from '../src/plan';
import { relocateBlocks } from '../src/relocate';
import type { Block } from '../src/types';
import { base, day, task } from './golden/scenarios';

const mon = '2026-11-16';
const tue = '2026-11-17';
const wed = '2026-11-18';
const blk = (taskId: string, date: string, start: number, end: number): Block => ({ taskId, date, start, end });
const key = (b: Block) => `${b.taskId}|${b.date}|${b.start}|${b.end}`;

describe('R1 — o próximo plano mantém o bloco realocado', () => {
  it('o buffer vale sobre o dia inteiro, como no plan(): dia já cheio não recebe mais um bloco', () => {
    const input = base({
      nowMinute: 720,
      days: [day(mon, [480, 720]), day(tue, [480, 720])],
      tasks: [task('A', { dueDate: tue }), task('B', { dueDate: tue }), task('C', { dueDate: tue }), task('M', { dueDate: tue, remainingMinutes: 45 })],
      settings: { ...base().settings, bufferRatio: 0.2 },
    });
    const others = [blk('A', tue, 480, 540), blk('B', tue, 540, 600), blk('C', tue, 600, 660)];
    const r = relocateBlocks({ input, move: [blk('M', mon, 480, 525)], others });
    expect(r.moved).toEqual([]);
    expect(r.failed).toHaveLength(1);
  });
  it('respeita o máximo de blocos da atividade por dia', () => {
    const input = base({ days: [day(mon, [480, 540]), day(tue, [480, 720]), day(wed, [480, 720])], tasks: [task('A', { dueDate: wed, remainingMinutes: 180 })] });
    const others = [blk('A', tue, 600, 660), blk('A', tue, 660, 720)];
    const r = relocateBlocks({ input, move: [blk('A', mon, 480, 540)], others });
    expect(r.moved[0]!.to.date).toBe(wed);
    const next = plan({ ...input, previous: [...others, r.moved[0]!.to] });
    expect(next.blocks.map(key)).toContain(key(r.moved[0]!.to));
  });
});

describe('R2 — bloco presente em locked e em others conta uma vez só', () => {
  it('não gera falha falsa por limite diário', () => {
    const X = blk('X', mon, 480, 600);
    const input = base({
      days: [day(mon, [480, 720])],
      locked: [X],
      tasks: [task('X', { dueDate: mon, remainingMinutes: 120 }), task('T', { dueDate: mon, remainingMinutes: 60 })],
      settings: { ...base().settings, dailyCapMinutes: 180 },
    });
    const r = relocateBlocks({ input, move: [blk('T', mon, 480, 540)], others: [X] });
    expect(r.failed).toEqual([]);
    expect(r.moved[0]!.to).toMatchObject({ date: mon, start: 600 });
  });
});

describe('R3 — formatos que a interface realmente salva', () => {
  const rules = [{ weekday: 1, start: 480, end: 720 }];
  const run = (commitments: unknown[], exceptions: unknown[] = []) =>
    expandAvailability({ from: mon, days: 1, rules, commitments: commitments as never, exceptions: exceptions as never })[0]!.windows;
  const base_ = { id: 'c', title: 'Consulta', kind: 'other', start: 540, end: 600 };
  const split = [{ start: 480, end: 540 }, { start: 600, end: 720 }];

  it('pontual com weekdays vazio ou null usa a data', () => {
    expect(run([{ ...base_, weekdays: [], date: mon }])).toEqual(split);
    expect(run([{ ...base_, weekdays: null, date: mon }])).toEqual(split);
  });
  it('from/until vazios são ignorados, não escondem o compromisso', () => {
    expect(run([{ ...base_, weekdays: [1], from: '', until: '' }])).toEqual(split);
    expect(run([{ ...base_, weekdays: [1], from: null, until: null }])).toEqual(split);
  });
  it('indisponível com horários null (ou só um deles) bloqueia o dia inteiro', () => {
    expect(run([], [{ date: mon, kind: 'blocked', start: null, end: null }])).toEqual([]);
    expect(run([], [{ date: mon, kind: 'blocked', start: 540 }])).toEqual([]);
  });
});

describe('R4 — bloco na folga sai dela quando aparece espaço', () => {
  it('ao abrir horário antes da folga, o replanejamento tira o "sem folga"', () => {
    const days = [mon, tue, wed].map((d) => day(d, [480, 600]));
    const input = base({ days, tasks: [task('W', { dueDate: wed, remainingMinutes: 360, marginMinutes: 1440 })] });
    const r1 = plan(input);
    expect(r1.noMargin).toEqual(['W']);
    const more = [day(mon, [480, 600], [840, 960]), days[1]!, days[2]!];
    const r2 = plan({ ...input, days: more, previous: r1.blocks });
    expect(r2.noMargin).toEqual([]);
    expect(r2.blocks.every((b) => b.date < wed)).toBe(true);
    expect(r2.deficits).toEqual([]);
  });
});

describe('R5 — funções públicas não lançam', () => {
  it('shiftDeadline e isWithinMargin com lixo', () => {
    expect(() => shiftDeadline('x', 0, 1440)).not.toThrow();
    expect(() => shiftDeadline(mon, 0, 1e15)).not.toThrow();
    expect(isWithinMargin(null as never, task('T'))).toBe(false);
    expect(isWithinMargin(blk('T', mon, 0, 60), null as never)).toBe(false);
  });
});
