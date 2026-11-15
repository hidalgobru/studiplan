import { buildAlternatives } from './alternatives';
import { buildCapacity } from './capacity';
import { placeBlocks } from './distribute';
import { allocateByDeadline } from './feasibility';
import { orderTasks } from './order';
import type { Deficit, Issue, PlanDiff, PlanInput, PlanResult, PlanTask, PlannedBlock } from './types';
import { keepValidBlocks } from './replan';
import { compareDates, formatDayMonth, formatMinutes, weekdayName } from './time';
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

  // A alocação por prazo é calculada sobre o problema COMPLETO, igual no plano e no replanejamento.
  // A ordem também vem das atividades completas, para não mudar entre um passe e outro.
  const ordered = orderTasks(tasks, capacity, ctx);
  const allocations = allocateByDeadline(ordered, capacity, ctx);

  // Replanejamento: reaproveita blocos anteriores ainda válidos; só o que falta é distribuído.
  const reuse = input.previous ? keepValidBlocks(input.previous, input, tasks, capacity, ctx) : null;
  const kept = reuse ? reuse.kept : [];
  const toPlace = allocations.map((a) => {
    const keptMin = reuse?.keptMinutes.get(a.task.id) ?? 0;
    const schedulable = Math.max(0, a.schedulable - keptMin);
    return { task: a.task, schedulable, missing: a.task.remainingMinutes - keptMin - schedulable };
  });
  const placed = placeBlocks(toPlace, reuse ? reuse.capacity : capacity, input.settings, ctx, kept);
  const unplaced = placed.unplaced;
  const blocks: PlannedBlock[] = [...kept, ...placed.blocks].sort(
    (a, b) => compareDates(a.date, b.date) || a.start - b.start || (a.taskId < b.taskId ? -1 : a.taskId > b.taskId ? 1 : 0),
  );

  const deficits: Deficit[] = [];
  for (const a of toPlace) {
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
  let diff: PlanDiff | undefined;
  if (input.previous) {
    const keptKeys = new Set(kept.map((b) => b.taskId + '|' + b.date + '|' + b.start + '|' + b.end));
    diff = {
      kept,
      added: placed.blocks,
      removed: input.previous.filter((b) => !keptKeys.has(b.taskId + '|' + b.date + '|' + b.start + '|' + b.end)),
    };
  }

  return {
    blocks,
    deficits,
    alternatives: buildAlternatives(deficits, allocations, capacity, ctx),
    issues,
    ...(diff ? { diff } : {}),
    summary: summarize(tasks.length, deficits, tasksById),
  };
}
