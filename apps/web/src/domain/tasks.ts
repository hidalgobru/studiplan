// Atividades (trabalhos, provas, seminários). Funções puras: recebem os dados e devolvem os dados novos.
import type { Alternative } from '@studiplan/planner';
import type { AppData, Task } from '../data/schema';
import { parseStart, todayOf } from './clock';

export type TaskKind = Task['kind'];

export const KIND_LABEL: Record<TaskKind, string> = { assignment: 'Trabalho', exam: 'Prova', seminar: 'Seminário', other: 'Outro' };
export const SUGGESTED_HOURS: Record<TaskKind, number> = { assignment: 4, exam: 6, seminar: 3, other: 2 };
export const defaultPriority = (kind: TaskKind): 1 | 2 | 3 => (kind === 'exam' ? 3 : 2);

/** O que o formulário tem: textos como a pessoa digitou. */
export interface TaskInput {
  kind: TaskKind;
  title: string;
  courseId: string | null;
  dueDate: string;
  dueTime: string; // "" = até o fim do dia
  estimateHours: string; // aceita vírgula
  priority: 1 | 2 | 3;
}

export type TaskErrors = Partial<Record<'title' | 'dueDate' | 'dueTime' | 'estimateHours', string>>;

const hoursOf = (text: string): number => Number(text.trim().replace(',', '.') || NaN);
/** A grade do plano é de 15 minutos: a estimativa é arredondada para cima. */
const minutesOf = (text: string): number => Math.ceil(Math.round(hoursOf(text) * 60) / 15) * 15;
const dueMinuteOf = (time: string): number => (time ? (parseStart(time) ?? 1440) : 1440);

export function validateTask(i: TaskInput, now: Date, editing: boolean): TaskErrors {
  const errors: TaskErrors = {};
  if (!i.title.trim()) errors.title = 'Dê um título à atividade.';
  if (!i.dueDate) errors.dueDate = 'Informe o prazo.';
  if (i.kind === 'exam' && !i.dueTime) errors.dueTime = 'Informe a hora da prova.';
  const hours = hoursOf(i.estimateHours);
  if (!(hours >= 0.25 && hours <= 999)) errors.estimateHours = 'Informe quantas horas, entre 0,25 e 999.';
  // Ao editar, um prazo vencido é a própria situação da atividade e não impede salvar.
  if (!editing && i.dueDate) {
    const today = todayOf(now);
    const minute = now.getHours() * 60 + now.getMinutes();
    if (i.dueDate < today || (i.dueDate === today && dueMinuteOf(i.dueTime) <= minute)) errors.dueDate = 'O prazo já passou.';
  }
  return errors;
}

export function saveTask(
  data: AppData,
  i: TaskInput,
  id: string | null,
  now: Date,
  newId: () => string,
): { data: AppData; id: string } {
  const existing = data.tasks.find((t) => t.id === id);
  const task: Task = {
    ...(existing ?? { id: newId(), status: 'open', createdAt: now.toISOString(), completedAt: null }),
    courseId: i.courseId,
    title: i.title.trim(),
    kind: i.kind,
    dueDate: i.dueDate,
    dueMinute: dueMinuteOf(i.dueTime),
    priority: i.priority,
    estimatedMinutes: minutesOf(i.estimateHours),
  };
  const revisions =
    existing?.estimatedMinutes === task.estimatedMinutes
      ? data.estimateRevisions
      : [...data.estimateRevisions, { id: newId(), taskId: task.id, minutes: task.estimatedMinutes, createdAt: now.toISOString() }];
  const tasks = existing ? data.tasks.map((t) => (t.id === task.id ? task : t)) : [...data.tasks, task];
  return { data: { ...data, tasks, estimateRevisions: revisions }, id: task.id };
}

const patch = (data: AppData, id: string, change: Partial<Task>): AppData => ({
  ...data,
  tasks: data.tasks.map((t) => (t.id === id ? { ...t, ...change } : t)),
});

export const completeTask = (data: AppData, id: string, now: Date): AppData =>
  patch(data, id, { status: 'completed', completedAt: now.toISOString() });

export const reopenTask = (data: AppData, id: string): AppData => patch(data, id, { status: 'open', completedAt: null });

/** Com tempo já estudado, a atividade só é descartada: o que foi estudado continua no histórico. */
export function removeTask(data: AppData, id: string): AppData {
  if (doneMinutes(data, id) > 0) {
    return { ...patch(data, id, { status: 'dropped' }), blocks: data.blocks.filter((b) => b.taskId !== id || b.status === 'done') };
  }
  return {
    ...data,
    tasks: data.tasks.filter((t) => t.id !== id),
    blocks: data.blocks.filter((b) => b.taskId !== id),
    executionLogs: data.executionLogs.filter((l) => l.taskId !== id),
    estimateRevisions: data.estimateRevisions.filter((r) => r.taskId !== id),
  };
}

export function doneMinutes(data: AppData, taskId: string): number {
  return data.blocks.filter((b) => b.taskId === taskId && b.status === 'done').reduce((sum, b) => sum + (b.end - b.start), 0);
}

/** Só as alternativas que mudam a atividade; as outras são decisões fora do app. */
export function applyAlternative(data: AppData, alt: Alternative, now: Date, newId: () => string): AppData {
  const task = data.tasks.find((t) => t.id === alt.taskId);
  if (!task) return data;
  if (alt.kind === 'extend-due' && alt.date) return patch(data, task.id, { dueDate: alt.date });
  if (alt.kind !== 'reduce-scope' || alt.minutes === undefined) return data;
  const minutes = doneMinutes(data, task.id) + alt.minutes;
  return {
    ...patch(data, task.id, { estimatedMinutes: minutes }),
    estimateRevisions: [...data.estimateRevisions, { id: newId(), taskId: task.id, minutes, createdAt: now.toISOString() }],
  };
}
