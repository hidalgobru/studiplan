import { describe, expect, it } from 'vitest';
import { emptyData, type AppData, type StoredBlock, type Task } from '../src/data/schema';
import { completedComparison, courseMark, nextDays, openProgress, weekSummary } from '../src/domain/progress';

const now = new Date(2026, 11, 2, 10, 0); // quarta
const course = (id: string, name: string, color: string) => ({ id, periodId: null, name, color, professor: '', materials: [], archivedAt: null });
const task = (id: string, extra: Partial<Task> = {}): Task => ({
  id, courseId: null, title: id, kind: 'assignment', dueDate: '2026-12-10', dueMinute: 1440, priority: 2,
  estimatedMinutes: 120, status: 'open', createdAt: '2026-11-30T12:00:00.000Z', completedAt: null, ...extra,
});
const block = (id: string, taskId: string, date: string, start: number, minutes: number, status: StoredBlock['status'] = 'planned'): StoredBlock => ({
  id, taskId, date, start, end: start + minutes, explanation: '', status, locked: false,
});
const data = (extra: Partial<AppData>): AppData => ({ ...emptyData(), ...extra });

describe('números do progresso', () => {
  it('semana: estudado, ainda planejado e pendências', () => {
    const d = data({
      tasks: [task('a'), task('x', { status: 'dropped' })],
      blocks: [
        block('1', 'a', '2026-11-30', 600, 60, 'done'),
        block('2', 'a', '2026-11-29', 600, 60, 'done'), // semana anterior
        block('3', 'a', '2026-12-01', 600, 30), // terminou sem resposta
        block('4', 'a', '2026-12-02', 480, 30), // terminou hoje cedo
        block('5', 'a', '2026-12-02', 960, 90),
        block('6', 'a', '2026-12-07', 600, 60), // semana seguinte
        block('7', 'x', '2026-12-03', 600, 60),
      ],
    });
    expect(weekSummary(d, now)).toEqual({ from: '2026-11-30', to: '2026-12-06', studied: 60, planned: 90, pending: 60 });
  });
  it('semana começando no domingo inclui o domingo de hoje', () => {
    const sunday = new Date(2026, 11, 6, 10, 0);
    const d = data({ settings: { ...emptyData().settings, weekStart: 0 } });
    expect(weekSummary(d, sunday)).toMatchObject({ from: '2026-12-06', to: '2026-12-12' });
    expect(weekSummary(data({}), sunday)).toMatchObject({ from: '2026-11-30', to: '2026-12-06' });
  });
  it('abertas, pelo prazo, com o estudado', () => {
    const d = data({
      courses: [course('c', 'SO II', '#0f766e')],
      tasks: [task('b', { dueDate: '2026-12-15' }), task('a', { courseId: 'c', dueDate: '2026-12-08' }), task('f', { status: 'completed' })],
      blocks: [block('1', 'a', '2026-11-30', 600, 90, 'done')],
    });
    expect(openProgress(d).map((t) => t.id)).toEqual(['a', 'b']);
    expect(openProgress(d)[0]).toMatchObject({ studied: 90, estimated: 120, course: { id: 'c', name: 'SO II', color: '#0f766e' } });
  });
  it('matéria inexistente vira Sem matéria; arquivada mantém nome e cor', () => {
    const d = data({ courses: [{ ...course('c', 'Redes', '#be185d'), archivedAt: '2026-11-01T00:00:00.000Z' }] });
    expect(courseMark(d, 'sumiu')).toEqual({ id: null, name: 'Sem matéria', color: 'var(--muted)' });
    expect(courseMark(d, null).name).toBe('Sem matéria');
    expect(courseMark(d, 'c')).toEqual({ id: 'c', name: 'Redes', color: '#be185d' });
  });
  it('próximos 7 dias por matéria, só o que ainda não terminou', () => {
    const d = data({
      courses: [course('s', 'SO II', '#0f766e'), course('b', 'Banco', '#b45309')],
      tasks: [task('a', { courseId: 's' }), task('c', { courseId: 'b' }), task('n')],
      blocks: [
        block('0', 'a', '2026-12-02', 480, 30), // já terminou
        block('1', 'n', '2026-12-02', 900, 30),
        block('2', 'a', '2026-12-02', 960, 30),
        block('3', 'a', '2026-12-02', 1020, 30),
        block('4', 'c', '2026-12-02', 1080, 60),
        block('5', 'a', '2026-12-08', 600, 60),
        block('6', 'a', '2026-12-09', 600, 60), // oitavo dia
        block('7', 'a', '2026-12-03', 600, 60, 'done'),
      ],
    });
    const days = nextDays(d, now);
    expect(days.map((x) => x.date)).toEqual(['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07', '2026-12-08']);
    expect(days.map((x) => x.total)).toEqual([150, 0, 0, 0, 0, 0, 60]);
    expect(days[0]!.parts.map((p) => [p.course.name, p.minutes, p.titles])).toEqual([
      ['Banco', 60, ['c']],
      ['SO II', 60, ['a']],
      ['Sem matéria', 30, ['n']],
    ]);
  });
  it('concluídas: estimativa inicial, estudado, 8 mais recentes', () => {
    const done = Array.from({ length: 9 }, (_, i) => task(`t${i}`, { status: 'completed', completedAt: `2026-11-${String(10 + i)}T12:00:00.000Z` }));
    const d = data({
      tasks: [...done, task('d', { status: 'dropped' })],
      estimateRevisions: [
        { id: 'r2', taskId: 't8', minutes: 60, createdAt: '2026-11-05T00:00:00.000Z' },
        { id: 'r1', taskId: 't8', minutes: 180, createdAt: '2026-11-01T00:00:00.000Z' },
      ],
      blocks: [block('1', 't8', '2026-11-17', 600, 255, 'done')],
    });
    const rows = completedComparison(d);
    expect(rows.map((r) => r.id)).toEqual(['t8', 't7', 't6', 't5', 't4', 't3', 't2', 't1']);
    expect(rows[0]).toMatchObject({ initial: 180, studied: 255 });
    expect(rows[1]).toMatchObject({ initial: 120, studied: 0 });
  });
});
