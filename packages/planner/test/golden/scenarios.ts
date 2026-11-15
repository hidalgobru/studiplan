import { DEFAULT_SETTINGS, type DayAvailability, type PlanInput, type PlanTask } from '../../src/types';

export const TODAY = '2026-11-16'; // segunda-feira
export const DAYS = ['2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-11-20'];

export const day = (date: string, ...w: Array<[number, number]>): DayAvailability => ({
  date,
  windows: w.map(([start, end]) => ({ start, end })),
});
export const task = (id: string, over: Partial<PlanTask> = {}): PlanTask => ({
  id, title: id, dueDate: '2026-11-19', dueMinute: 1440, priority: 2,
  remainingMinutes: 60, minBlock: 30, maxBlock: 120, ...over,
});
export const base = (over: Partial<PlanInput> = {}): PlanInput => ({
  today: TODAY,
  nowMinute: 0,
  days: [],
  tasks: [],
  locked: [],
  settings: { ...DEFAULT_SETTINGS, bufferRatio: 0 },
  ...over,
});

/** 11 h de trabalho para 8 h disponíveis (seg–qui, 2 h por dia; sexta sem disponibilidade). */
export const elevenForEight = (): PlanInput =>
  base({
    days: [day('2026-11-16', [480, 600]), day('2026-11-17', [480, 600]), day('2026-11-18', [480, 600]), day('2026-11-19', [480, 600]), day('2026-11-20')],
    tasks: [
      task('Seminário', { dueDate: '2026-11-18', remainingMinutes: 180, priority: 2 }),
      task('Trabalho', { dueDate: '2026-11-19', remainingMinutes: 240, priority: 3 }),
      task('Lista', { dueDate: '2026-11-20', remainingMinutes: 240, priority: 1 }),
    ],
  });
