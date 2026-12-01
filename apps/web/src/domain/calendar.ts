import { commitmentsOn, expandAvailability } from '@studiplan/planner';
import type { AppData, StoredBlock, Task } from '../data/schema';
import type { TaskKind } from './tasks';

export interface UpcomingEvent {
  taskId: string;
  title: string;
  kind: TaskKind;
  dueDate: string;
  dueMinute: number;
  courseName?: string;
}

const byDue = (a: Task, b: Task) => a.dueDate.localeCompare(b.dueDate) || a.dueMinute - b.dueMinute || a.title.localeCompare(b.title, 'pt-BR');

export function upcomingEvents(data: AppData): UpcomingEvent[] {
  return data.tasks
    .filter((t) => t.status === 'open')
    .sort(byDue)
    .map((t) => {
      const courseName = data.courses.find((c) => c.id === t.courseId)?.name;
      return { taskId: t.id, title: t.title, kind: t.kind, dueDate: t.dueDate, dueMinute: t.dueMinute, ...(courseName ? { courseName } : {}) };
    });
}

export type AgendaItem =
  | { kind: 'fixed'; start: number; end: number; title: string }
  | { kind: 'block'; block: StoredBlock; title: string }
  | { kind: 'due'; minute: number; task: Task };

const startOf = (i: AgendaItem) => (i.kind === 'due' ? i.minute : i.kind === 'block' ? i.block.start : i.start);
const ORDER = { fixed: 0, block: 1, due: 2 };

/** Blocos de atividade removida ficam fora; os de atividade concluída continuam (foram estudados). */
export function blocksOn(data: AppData, date: string): Array<{ block: StoredBlock; title: string }> {
  const tasks = new Map(data.tasks.filter((t) => t.status !== 'dropped').map((t) => [t.id, t]));
  return data.blocks.filter((b) => b.date === date && tasks.has(b.taskId)).map((block) => ({ block, title: tasks.get(block.taskId)!.title }));
}

export function dayAgenda(data: AppData, date: string): AgendaItem[] {
  const items: AgendaItem[] = [
    ...commitmentsOn(date, data.commitments).map((c) => ({ kind: 'fixed' as const, start: c.start, end: c.end, title: c.title })),
    ...blocksOn(data, date).map((b) => ({ kind: 'block' as const, ...b })),
    ...data.tasks.filter((t) => t.status === 'open' && t.dueDate === date).map((task) => ({ kind: 'due' as const, minute: task.dueMinute, task })),
  ];
  return items.sort((a, b) => startOf(a) - startOf(b) || ORDER[a.kind] - ORDER[b.kind]);
}

export type Load = 'leve' | 'cheia' | 'sobrecarregada';

export function dayLoad(data: AppData, date: string): Load | null {
  const blocks = blocksOn(data, date).map((b) => b.block);
  if (blocks.length === 0) return null;
  const ratio = blocks.reduce((s, b) => s + b.end - b.start, 0) / data.settings.dailyCapMinutes;
  if (ratio > 1 || blocks.some((b) => b.status === 'conflict')) return 'sobrecarregada';
  return ratio > 0.5 ? 'cheia' : 'leve';
}

export function hasFreeTime(data: AppData, date: string): boolean {
  const [day] = expandAvailability({
    from: date,
    days: 1,
    rules: data.availabilityRules,
    commitments: data.commitments,
    exceptions: data.availabilityExceptions,
  });
  return (day?.windows.length ?? 0) > 0;
}
