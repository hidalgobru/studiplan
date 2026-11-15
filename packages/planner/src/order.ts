import { capacityInWindow, type DayCapacity, type PlanContext } from './capacity';
import type { PlanTask } from './types';

/** Prazo → prioridade (maior primeiro) → folga (menor primeiro) → id. Não muta a entrada. */
export function orderTasks(tasks: PlanTask[], capacity: DayCapacity[], ctx: PlanContext): PlanTask[] {
  const slack = new Map(tasks.map((t) => [t.id, capacityInWindow(capacity, t, ctx) - t.remainingMinutes]));
  return [...tasks].sort(
    (a, b) =>
      (a.dueDate < b.dueDate ? -1 : a.dueDate > b.dueDate ? 1 : 0) ||
      a.dueMinute - b.dueMinute ||
      b.priority - a.priority ||
      slack.get(a.id)! - slack.get(b.id)! ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
  );
}
