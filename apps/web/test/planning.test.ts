// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { emptyData, parseData, serializeData, type AppData, type StoredBlock, type Task } from '../src/data/schema';
import { countdown, formatDay, formatDuration } from '../src/domain/dates';
import { buildPlanInput, computePlan, planSignature, replan } from '../src/domain/planning';
import { completeTask } from '../src/domain/tasks';

const now = new Date(2026, 11, 1, 10, 0); // terça
const ids = () => {
  let n = 0;
  return () => `n${++n}`;
};
const task = (extra: Partial<Task> = {}): Task => ({
  id: 't', courseId: null, title: 'Lista', kind: 'assignment', dueDate: '2026-12-10', dueMinute: 1440, priority: 2,
  estimatedMinutes: 120, status: 'open', createdAt: '2026-11-30T12:00:00.000Z', completedAt: null, ...extra,
});
/** Livre todos os dias das 08:00 às 12:00. */
const everyDay = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: 480, end: 720 }));
const data = (extra: Partial<AppData> = {}): AppData => ({ ...emptyData(), tasks: [task()], availabilityRules: everyDay, ...extra });
const block = (id: string, extra: Partial<StoredBlock> = {}): StoredBlock => ({
  id, taskId: 't', date: '2026-12-02', start: 480, end: 540, explanation: 'x', status: 'planned', locked: false, ...extra,
});
const minutes = (blocks: Array<{ start: number; end: number }>) => blocks.reduce((s, b) => s + b.end - b.start, 0);

describe('replanejar', () => {
  it('gera blocos planejados dentro do horário livre', () => {
    const result = replan(data(), now, ids());
    expect(minutes(result.blocks)).toBe(120);
    for (const b of result.blocks) {
      expect(b).toMatchObject({ taskId: 't', status: 'planned', locked: false });
      expect(b.start).toBeGreaterThanOrEqual(b.date === '2026-12-01' ? 600 : 480);
      expect(b.end).toBeLessThanOrEqual(720);
    }
    expect(result.lastPlannedOn).toBe('2026-12-01');
    expect(parseData(serializeData(result)).kind).toBe('ok');
  });
  it('replanejar de novo não muda nada', () => {
    const newId = ids();
    const once = replan(data(), now, newId);
    expect(replan(once, now, newId)).toEqual(once);
  });
  it('passado, feito, travado, em conflito e em andamento continuam iguais', () => {
    const fixed = [
      block('passado', { date: '2026-11-30' }),
      block('feito', { date: '2026-12-01', start: 480, end: 540, status: 'done' }),
      block('andamento', { date: '2026-12-01', start: 570, end: 630 }),
      block('travado', { date: '2026-12-03', locked: true }),
      block('conflito', { date: '2026-12-04', status: 'conflict' }),
    ];
    const result = replan(data({ tasks: [task({ estimatedMinutes: 600 })], blocks: fixed }), now, ids());
    for (const b of fixed) expect(result.blocks).toContainEqual(b);
    // nada novo em cima do que ficou, nem travado repetido
    const added = result.blocks.filter((b) => !fixed.some((f) => f.id === b.id));
    for (const a of added) {
      for (const f of fixed) expect(a.date === f.date && a.start < f.end && f.start < a.end).toBe(false);
    }
    // 600 − 60 feitos − 60 em andamento − 60 travado − 60 em conflito
    expect(minutes(added)).toBe(360);
  });
  it('o que já foi estudado hoje conta para o limite do dia', () => {
    const done = block('feito', { date: '2026-12-01', start: 480, end: 540, status: 'done' });
    const input = buildPlanInput(data({ blocks: [done] }), now);
    expect(input.locked).toContainEqual({ taskId: 't', date: '2026-12-01', start: 480, end: 540 });
    expect(input.tasks[0]!.remainingMinutes).toBe(60);
  });
  it('um feito marcado antes da hora só ocupa o horário', () => {
    const done = block('feito', { status: 'done' });
    const input = buildPlanInput(data({ blocks: [done] }), now);
    expect(input.locked).toEqual([]);
    expect(input.days[1]!.windows).toEqual([{ start: 540, end: 720 }]);
  });
  it('concluir tira os blocos planejados e mantém os passados e os travados', () => {
    const past = block('passado', { date: '2026-11-30' });
    const locked = block('travado', { locked: true });
    const planned = replan(data({ blocks: [past, locked], tasks: [task({ estimatedMinutes: 240 })] }), now, ids());
    expect(planned.blocks.length).toBeGreaterThan(2);
    expect(replan(completeTask(planned, 't', now), now, ids()).blocks).toEqual([past, locked]);
  });
  it('prova não tem folga; trabalho e seminário têm 24 h', () => {
    const tasks = (['exam', 'assignment', 'seminar', 'other'] as const).map((kind) => task({ id: kind, kind }));
    expect(buildPlanInput(data({ tasks }), now).tasks.map((t) => t.marginMinutes)).toEqual([undefined, 1440, 1440, undefined]);
  });
  it('compromisso e exceção tiram o horário', () => {
    const input = buildPlanInput(
      data({
        commitments: [{ id: 'c', title: 'Aula', kind: 'class', weekdays: [3], start: 480, end: 600 }],
        availabilityExceptions: [{ date: '2026-12-03', kind: 'blocked' }],
      }),
      now,
    );
    expect(input.days[1]!.windows).toEqual([{ start: 600, end: 720 }]);
    expect(input.days[2]!.windows).toEqual([]);
  });
  it('o que não cabe aparece como déficit', () => {
    const result = computePlan(data({ tasks: [task({ estimatedMinutes: 6000, dueDate: '2026-12-03' })] }), now);
    expect(result.deficits[0]!.missingMinutes).toBeGreaterThan(0);
  });
  it('a assinatura muda com o que afeta o plano, não com os blocos', () => {
    const before = data();
    const after = replan(before, now, ids());
    expect(planSignature(after)).toBe(planSignature(before));
    expect(planSignature(data({ tasks: [task({ estimatedMinutes: 180 })] }))).not.toBe(planSignature(before));
    expect(planSignature(data({ availabilityRules: [] }))).not.toBe(planSignature(before));
  });
  it('o começo da semana não muda a assinatura: o plano não depende de semanas', () => {
    const before = data();
    for (const weekStart of [0, 1] as const) {
      expect(planSignature({ ...before, settings: { ...before.settings, weekStart } })).toBe(planSignature(before));
    }
  });
});

describe('datas por extenso', () => {
  it('contagem regressiva', () => {
    const count = (due: string) => countdown(due, '2026-12-01');
    expect(['2026-12-01', '2026-12-02', '2026-12-04', '2026-11-30', '2026-11-29'].map(count)).toEqual([
      'hoje', 'amanhã', 'em 3 dias', 'atrasada há 1 dia', 'atrasada há 2 dias',
    ]);
  });
  it('dia e duração', () => {
    expect(formatDay('2026-12-02')).toBe('qua, 02/12');
    expect([30, 120, 90, 65].map(formatDuration)).toEqual(['30 min', '2 h', '1 h 30', '1 h 05']);
  });
});
