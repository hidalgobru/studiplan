// Os números da aba Progresso. Só leitura: nada aqui muda os dados.
import { weekStartOf, type AppData, type StoredBlock, type Task } from '../data/schema';
import { hasEnded, pendingBlocks } from './blocks';
import { todayOf } from './clock';
import { addDays, startOfWeek } from './dates';
import { doneMinutes } from './tasks';

export interface CourseMark {
  id: string | null;
  name: string;
  color: string;
}

export function courseMark(data: AppData, courseId: string | null): CourseMark {
  const course = data.courses.find((c) => c.id === courseId);
  return course ? { id: course.id, name: course.name, color: course.color } : { id: null, name: 'Sem matéria', color: 'var(--muted)' };
}

const lengthOf = (b: StoredBlock) => b.end - b.start;
const total = (blocks: StoredBlock[]) => blocks.reduce((sum, b) => sum + lengthOf(b), 0);

/** Estudo que ainda vai acontecer: planejado, de atividade aberta e que não terminou. */
function upcoming(data: AppData, now: Date): StoredBlock[] {
  const open = new Set(data.tasks.filter((t) => t.status === 'open').map((t) => t.id));
  return data.blocks.filter((b) => b.status === 'planned' && open.has(b.taskId) && !hasEnded(b, now));
}

export function weekSummary(data: AppData, now: Date) {
  const from = startOfWeek(todayOf(now), weekStartOf(data));
  const to = addDays(from, 6);
  const inWeek = (b: StoredBlock) => b.date >= from && b.date <= to;
  return {
    from,
    to,
    studied: total(data.blocks.filter((b) => b.status === 'done' && inWeek(b))),
    planned: total(upcoming(data, now).filter(inWeek)),
    pending: total(pendingBlocks(data, now)),
  };
}

export interface OpenProgress {
  id: string;
  title: string;
  dueDate: string;
  dueMinute: number;
  course: CourseMark;
  studied: number;
  estimated: number;
}

export function openProgress(data: AppData): OpenProgress[] {
  return data.tasks
    .filter((t) => t.status === 'open')
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.dueMinute - b.dueMinute)
    .map((t) => ({
      id: t.id,
      title: t.title,
      dueDate: t.dueDate,
      dueMinute: t.dueMinute,
      course: courseMark(data, t.courseId),
      studied: doneMinutes(data, t.id),
      estimated: t.estimatedMinutes,
    }));
}

export interface DayPart {
  course: CourseMark;
  minutes: number;
  titles: string[];
}

export interface DayLoad {
  date: string;
  total: number;
  parts: DayPart[];
}

const byCourseName = (a: DayPart, b: DayPart) =>
  Number(a.course.id === null) - Number(b.course.id === null) || a.course.name.localeCompare(b.course.name, 'pt-BR');

export function nextDays(data: AppData, now: Date): DayLoad[] {
  const today = todayOf(now);
  const blocks = upcoming(data, now).sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  const tasks = new Map(data.tasks.map((t) => [t.id, t]));
  return Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i);
    const day = blocks.filter((b) => b.date === date);
    const parts = new Map<string | null, DayPart>();
    for (const b of day) {
      const task = tasks.get(b.taskId)!;
      const course = courseMark(data, task.courseId);
      const part = parts.get(course.id) ?? { course, minutes: 0, titles: [] };
      part.minutes += lengthOf(b);
      if (!part.titles.includes(task.title)) part.titles.push(task.title);
      parts.set(course.id, part);
    }
    return { date, total: total(day), parts: [...parts.values()].sort(byCourseName) };
  });
}

export interface Comparison {
  id: string;
  title: string;
  course: CourseMark;
  initial: number;
  studied: number;
}

/** A primeira estimativa é a que mostra se o tempo foi subestimado; as seguintes já são correções. */
function initialEstimate(data: AppData, task: Task): number {
  const [first] = data.estimateRevisions.filter((r) => r.taskId === task.id).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  return first?.minutes ?? task.estimatedMinutes;
}

export function completedComparison(data: AppData): Comparison[] {
  return data.tasks
    .filter((t) => t.status === 'completed')
    .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''))
    .slice(0, 8)
    .map((t) => ({
      id: t.id,
      title: t.title,
      course: courseMark(data, t.courseId),
      initial: initialEstimate(data, t),
      studied: doneMinutes(data, t.id),
    }));
}
