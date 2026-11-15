import { describe, expect, it } from 'vitest';
import { buildCapacity, type DayCapacity } from '../src/capacity';
import { placeBlocks } from '../src/distribute';
import type { Allocation } from '../src/feasibility';
import { DEFAULT_SETTINGS, type PlanInput, type PlanTask, type PlannerSettings } from '../src/types';

const settings: PlannerSettings = { ...DEFAULT_SETTINGS, bufferRatio: 0 };
const ctx = { today: '2026-11-16', granularity: 15 };
const cap = (date: string, ...w: Array<[number, number]>): DayCapacity => {
  const free = w.map(([start, end]) => ({ start, end }));
  const raw = free.reduce((s, x) => s + x.end - x.start, 0);
  return { date, free, rawMinutes: raw, netMinutes: raw };
};
const task = (over: Partial<PlanTask> = {}): PlanTask => ({
  id: 'a', title: 'Seminário', dueDate: '2026-11-17', dueMinute: 1440, priority: 2,
  remainingMinutes: 180, minBlock: 30, maxBlock: 120, ...over,
});
const alloc = (t: PlanTask, schedulable = t.remainingMinutes): Allocation => ({ task: t, schedulable, missing: t.remainingMinutes - schedulable, deferred: 0 });
const sum = (bs: Array<{ start: number; end: number }>) => bs.reduce((s, b) => s + b.end - b.start, 0);

describe('placeBlocks', () => {
  it('espalha 180 min em dois blocos de 90, em dias diferentes', () => {
    const r = placeBlocks([alloc(task())], [cap('2026-11-16', [480, 600]), cap('2026-11-17', [480, 600])], settings, ctx);
    expect(r.blocks.map((b) => [b.date, b.end - b.start])).toEqual([['2026-11-16', 90], ['2026-11-17', 90]]);
    expect(r.unplaced.size).toBe(0);
  });
  it('não excede a capacidade do dia, nem o prazo, nem sobrepõe blocos', () => {
    const t = [task({ id: 'a', remainingMinutes: 240 }), task({ id: 'b', remainingMinutes: 120, dueDate: '2026-11-16' })];
    const r = placeBlocks(t.map((x) => alloc(x)), [cap('2026-11-16', [480, 720]), cap('2026-11-17', [480, 720])], settings, ctx);
    for (const d of ['2026-11-16', '2026-11-17']) {
      const day = r.blocks.filter((b) => b.date === d).sort((x, y) => x.start - y.start);
      expect(sum(day)).toBeLessThanOrEqual(240);
      day.slice(1).forEach((b, i) => expect(b.start).toBeGreaterThanOrEqual(day[i]!.end));
    }
    expect(r.blocks.filter((b) => b.taskId === 'b').every((b) => b.date === '2026-11-16')).toBe(true);
  });
  it('esforço menor que o bloco mínimo vira um único bloco do tamanho exato', () => {
    const r = placeBlocks([alloc(task({ remainingMinutes: 20 }))], [cap('2026-11-16', [480, 600])], settings, ctx);
    expect(r.blocks).toHaveLength(1);
    expect(r.blocks[0]!.end - r.blocks[0]!.start).toBe(20);
  });
  it('janela fora da grade começa na grade (08:10 → 08:15)', () => {
    const input: PlanInput = { today: '2026-11-16', nowMinute: 0, days: [{ date: '2026-11-16', windows: [{ start: 490, end: 700 }] }], tasks: [], locked: [], settings };
    const r = placeBlocks([alloc(task({ remainingMinutes: 60 }))], buildCapacity(input), settings, ctx);
    expect(r.blocks[0]!.start).toBe(495);
  });
  it('cada bloco tem explicação com o título da atividade', () => {
    const r = placeBlocks([alloc(task())], [cap('2026-11-16', [480, 600]), cap('2026-11-17', [480, 600])], settings, ctx);
    for (const b of r.blocks) expect(b.explanation).toContain('Seminário');
    expect(r.blocks[0]!.explanation).toContain('segunda-feira');
  });
  it('capacidade fragmentada: divide o bloco ou registra unplaced, sem violar janelas', () => {
    const t = task({ remainingMinutes: 60, minBlock: 15, dueDate: '2026-11-16' });
    const r = placeBlocks([alloc(t)], [cap('2026-11-16', [480, 510], [600, 630])], settings, ctx);
    expect(sum(r.blocks)).toBe(60);
    for (const b of r.blocks) expect((b.start >= 480 && b.end <= 510) || (b.start >= 600 && b.end <= 630)).toBe(true);
  });
  it('respeita o máximo de blocos da atividade por dia (o resto vira unplaced)', () => {
    const s = { ...settings, maxBlocksPerTaskPerDay: 1 };
    const r = placeBlocks([alloc(task({ dueDate: '2026-11-16' }))], [cap('2026-11-16', [480, 720])], s, ctx);
    expect(r.blocks).toHaveLength(1);
    expect(r.unplaced.get('a')).toBe(90);
  });
  it('tarefa vencida é planejada o quanto antes, a partir de hoje', () => {
    const r = placeBlocks([alloc(task({ dueDate: '2026-11-10', remainingMinutes: 60 }))], [cap('2026-11-16', [480, 600]), cap('2026-11-17', [480, 600])], settings, ctx);
    expect(r.blocks.every((b) => b.date === '2026-11-16')).toBe(true);
    expect(sum(r.blocks)).toBe(60);
  });
  it('quando o bloco não cabe, ocupa o maior espaço disponível e registra só a sobra', () => {
    // 40 min com maxBlock 40 e só 30 min livres: coloca 30 e deixa 10 (menor que o bloco mínimo) como unplaced
    const t = task({ remainingMinutes: 40, minBlock: 15, maxBlock: 40, dueDate: '2026-11-16' });
    const r = placeBlocks([alloc(t)], [cap('2026-11-16', [480, 510])], settings, ctx);
    expect(sum(r.blocks)).toBe(30);
    expect(r.unplaced.get('a')).toBe(10);
  });
});
