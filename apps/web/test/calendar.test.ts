// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { emptyData, type AppData, type StoredBlock, type Task } from '../src/data/schema';
import { dayAgenda, dayLoad, hasFreeTime, upcomingEvents } from '../src/domain/calendar';
import { addDays, monthGrid, startOfWeek } from '../src/domain/dates';

const task = (id: string, extra: Partial<Task> = {}): Task => ({
  id, courseId: null, title: id, kind: 'assignment', dueDate: '2026-12-10', dueMinute: 1440, priority: 2,
  estimatedMinutes: 120, status: 'open', createdAt: '2026-11-30T12:00:00.000Z', completedAt: null, ...extra,
});
const block = (id: string, extra: Partial<StoredBlock> = {}): StoredBlock => ({
  id, taskId: 'Lista', date: '2026-12-03', start: 480, end: 540, explanation: 'x', status: 'planned', locked: false, ...extra,
});
const data = (extra: Partial<AppData>): AppData => ({ ...emptyData(), ...extra });

describe('datas do calendário', () => {
  it('semana começa na segunda, inclusive vista de um domingo e na virada do ano', () => {
    expect(startOfWeek('2026-12-06')).toBe('2026-11-30');
    expect(startOfWeek('2026-11-30')).toBe('2026-11-30');
    expect(startOfWeek('2027-01-01')).toBe('2026-12-28');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('mês que começa no domingo', () => {
    const weeks = monthGrid('2026-02-15');
    expect(weeks).toHaveLength(5);
    expect(weeks[0]).toEqual(['2026-01-26', '2026-01-27', '2026-01-28', '2026-01-29', '2026-01-30', '2026-01-31', '2026-02-01']);
    expect(weeks.at(-1)!.at(-1)).toBe('2026-03-01');
  });
  it('semana começando no domingo', () => {
    expect(startOfWeek('2026-12-06', 0)).toBe('2026-12-06');
    expect(startOfWeek('2026-12-12', 0)).toBe('2026-12-06');
    expect(startOfWeek('2027-01-01', 0)).toBe('2026-12-27');
    const weeks = monthGrid('2026-02-15', 0);
    expect(weeks).toHaveLength(4);
    expect(weeks[0]).toEqual(['2026-02-01', '2026-02-02', '2026-02-03', '2026-02-04', '2026-02-05', '2026-02-06', '2026-02-07']);
    expect(weeks.at(-1)!.at(-1)).toBe('2026-02-28');
  });
  it('dezembro de 2026', () => {
    const weeks = monthGrid('2026-12-01');
    expect(weeks[0]![0]).toBe('2026-11-30');
    expect(weeks.at(-1)!.at(-1)).toBe('2027-01-03');
  });
});

describe('o que cada dia mostra', () => {
  const d = data({
    tasks: [task('Lista'), task('P2', { kind: 'exam', dueDate: '2026-12-03', dueMinute: 600 }), task('Resumo', { dueDate: '2026-12-03' }), task('Velha', { status: 'dropped' })],
    commitments: [{ id: 'k', title: 'Aula', kind: 'class', weekdays: [4], start: 420, end: 480 }],
    blocks: [block('b'), block('d', { taskId: 'Velha', start: 900, end: 960, status: 'done' })],
  });
  it('agenda por horário, com o prazo sem hora no fim', () => {
    expect(dayAgenda(d, '2026-12-03').map((i) => (i.kind === 'fixed' ? i.title : i.kind === 'block' ? `bloco ${i.title}` : `prazo ${i.task.title}`))).toEqual([
      'Aula', 'bloco Lista', 'prazo P2', 'prazo Resumo',
    ]);
  });
  it('próximos eventos por prazo, sem concluídas', () => {
    const events = upcomingEvents(data({ tasks: [task('B'), task('A', { dueDate: '2026-12-01' }), task('C', { status: 'completed' })] }));
    expect(events.map((e) => e.title)).toEqual(['A', 'B']);
  });
  it.each([
    [[block('a', { end: 510 })], 'leve'],
    [[block('a', { end: 660 })], 'cheia'],
    [[block('a', { end: 780 })], 'sobrecarregada'],
    [[block('a', { status: 'conflict' })], 'sobrecarregada'],
    [[], null],
  ])('carga do dia', (blocks, load) => {
    expect(dayLoad(data({ tasks: [task('Lista')], blocks }), '2026-12-03')).toBe(load);
  });
  it('dia sem horário livre', () => {
    const rules = [{ weekday: 4, start: 420, end: 480 }];
    expect(hasFreeTime(data({ availabilityRules: rules }), '2026-12-03')).toBe(true);
    expect(hasFreeTime(data({ availabilityRules: rules, commitments: d.commitments }), '2026-12-03')).toBe(false);
  });
});
