import { capacityUntil, type DayCapacity, type PlanContext } from './capacity';
import type { Minutes, PlanTask } from './types';

export interface Allocation {
  task: PlanTask;
  schedulable: Minutes;
  missing: Minutes;
}

/**
 * Teste de viabilidade por prazo (EDF). Para cada tarefa, na ordem recebida:
 * schedulable = min(restante, max(0, capacidade até o prazo − Σ schedulable anteriores)).
 */
export function allocateByDeadline(ordered: PlanTask[], capacity: DayCapacity[], ctx: PlanContext): Allocation[] {
  let committed = 0;
  return ordered.map((task) => {
    const room = Math.max(0, capacityUntil(capacity, task, ctx) - committed);
    const schedulable = Math.min(task.remainingMinutes, room);
    committed += schedulable;
    return { task, schedulable, missing: task.remainingMinutes - schedulable };
  });
}
