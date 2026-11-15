import { buildAlternatives } from './alternatives';
import { buildCapacity } from './capacity';
import { placeBlocks } from './distribute';
import { allocateByDeadline } from './feasibility';
import { orderTasks } from './order';
import { formatDayMonth, formatMinutes, weekdayName } from './time';
import type { Deficit, Issue, PlanInput, PlanResult, PlanTask } from './types';
import { validateInput } from './validate';

const when = (t: PlanTask): string => `"${t.title}" (${weekdayName(t.dueDate)}, ${formatDayMonth(t.dueDate)})`;

function summarize(taskCount: number, deficits: Deficit[], tasksById: Map<string, PlanTask>): string {
  if (taskCount === 0) return 'Nenhuma atividade pendente para planejar.';
  if (deficits.length === 0) return 'Seu planejamento comporta todas as atividades dentro da sua disponibilidade.';
  const total = deficits.reduce((s, d) => s + d.missingMinutes, 0);
  const names = deficits.map((d) => when(tasksById.get(d.taskId)!));
  const affected =
    names.length === 1
      ? `A atividade ${names[0]} é a afetada.`
      : `As atividades ${names.slice(0, -1).join(', ')} e ${names.at(-1)} são as afetadas.`;
  return `Faltam ${formatMinutes(total)} para cumprir os prazos. ${affected}`;
}

/** Função pura e determinística. Nunca lança: entradas inválidas viram `issues`. */
export function plan(input: PlanInput): PlanResult {
  const validated = validateInput(input);
  const issues: Issue[] = [...validated.issues];
  const ctx = { today: input.today, granularity: input.settings.granularity };

  // Blocos travados já reservam tempo para a atividade: abatem o esforço a planejar.
  const lockedByTask = new Map<string, number>();
  for (const b of input.locked) lockedByTask.set(b.taskId, (lockedByTask.get(b.taskId) ?? 0) + (b.end - b.start));
  const tasks = validated.tasks
    .map((t) => ({ ...t, remainingMinutes: t.remainingMinutes - (lockedByTask.get(t.id) ?? 0) }))
    .filter((t) => t.remainingMinutes > 0);

  const capacity = buildCapacity(input);
  if (tasks.length > 0 && capacity.every((d) => d.netMinutes === 0)) {
    issues.push({ code: 'no-availability', message: 'Não há nenhum horário disponível no período planejado.' });
  }

  const ordered = orderTasks(tasks, capacity, ctx);
  const allocations = allocateByDeadline(ordered, capacity, ctx);
  const { blocks, unplaced } = placeBlocks(allocations, capacity, input.settings, ctx);

  const deficits: Deficit[] = [];
  for (const a of allocations) {
    const fragmented = unplaced.get(a.task.id) ?? 0;
    const missingMinutes = a.missing + fragmented;
    if (missingMinutes <= 0) continue;
    const parts: string[] = [];
    if (a.missing > 0) parts.push(`não há horas livres suficientes até o prazo (${when(a.task)})`);
    if (fragmented > 0) parts.push('parte do tempo ficou em intervalos curtos demais para caber um bloco');
    deficits.push({
      taskId: a.task.id, missingMinutes, dueDate: a.task.dueDate,
      reason: `Faltam ${formatMinutes(missingMinutes)} para "${a.task.title}": ${parts.join('; ')}.`,
    });
  }

  const tasksById = new Map(tasks.map((t) => [t.id, t]));
  return {
    blocks,
    deficits,
    alternatives: buildAlternatives(deficits, allocations, capacity, ctx),
    issues,
    summary: summarize(tasks.length, deficits, tasksById),
  };
}
