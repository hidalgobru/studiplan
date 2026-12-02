import { buildAlternatives } from './alternatives';
import { buildCapacity, isOverdue, DEFAULT_HORIZON_DAYS } from './capacity';
import { placeBlocks } from './distribute';
import { allocateByDeadline } from './feasibility';
import { normalizeInput } from './normalize';
import { orderTasks } from './order';
import { compareDates, formatDue, formatMinutes } from './time';
import type { Block, Deficit, Issue, PlanDiff, PlanInput, PlanResult, PlanTask } from './types';
import { validateInput } from './validate';

const due = (t: PlanTask): string => formatDue(t.dueDate, t.dueMinute);

function summarize(taskCount: number, deficits: Deficit[], tasksById: Map<string, PlanTask>): string {
  if (taskCount === 0) return 'Nenhuma atividade pendente para planejar.';
  if (deficits.length === 0) return 'Seu planejamento comporta todas as atividades dentro da sua disponibilidade.';
  const total = deficits.reduce((s, d) => s + d.missingMinutes, 0);
  const lacking = `Falta lugar para ${formatMinutes(total)} de estudo`;
  const affected = deficits.map((d) => tasksById.get(d.taskId)!);
  if (affected.length === 1) return `${lacking} de "${affected[0]!.title}" antes do prazo (${due(affected[0]!)}).`;
  const names = affected.map((t) => `"${t.title}" (${due(t)})`);
  return `${lacking} antes dos prazos de ${names.slice(0, -1).join(', ')} e ${names.at(-1)}.`;
}

function emptyResult(issues: Issue[], summary: string): PlanResult {
  return { blocks: [], deficits: [], alternatives: [], issues, deferred: [], noMargin: [], summary };
}

const blockKey = (b: { taskId: string; date: string; start: number; end: number }): string =>
  `${b.taskId}|${b.date}|${b.start}|${b.end}`;

/**
 * Função pura e determinística. Nunca lança: entradas inválidas viram `issues` (a atividade ou o dado
 * ruim é ignorado) e, no pior caso, devolve um resultado vazio com uma `issue`.
 */
export function plan(raw: PlanInput): PlanResult {
  try {
    return planNormalized(raw);
  } catch {
    return emptyResult(
      [{ code: 'invalid-input', message: 'Não foi possível planejar com os dados recebidos.' }],
      'Não foi possível planejar: os dados recebidos são inválidos.',
    );
  }
}

function planNormalized(raw: PlanInput): PlanResult {
  const normalized = normalizeInput(raw);
  if ('fatal' in normalized) return emptyResult([normalized.fatal], 'Não foi possível planejar: ' + normalized.fatal.message);
  const { input } = normalized;
  const validated = validateInput(input);
  const issues: Issue[] = [...normalized.issues, ...validated.issues];
  const ctx = {
    today: input.today,
    nowMinute: input.nowMinute,
    granularity: input.settings.granularity,
    horizonDays: input.settings.horizonDays ?? DEFAULT_HORIZON_DAYS,
  };

  // Blocos travados que ainda não terminaram já reservam tempo para a atividade e abatem o esforço.
  // (`remainingMinutes` já vem líquido do tempo concluído; travado no passado não é abatido de novo.)
  const reserved = new Map<string, number>();
  for (const b of input.locked) {
    const finished = compareDates(b.date, input.today) < 0 || (b.date === input.today && b.end <= input.nowMinute);
    if (!finished) reserved.set(b.taskId, (reserved.get(b.taskId) ?? 0) + (b.end - b.start));
  }
  const tasks = validated.tasks
    .map((t) => ({ ...t, remainingMinutes: t.remainingMinutes - (reserved.get(t.id) ?? 0) }))
    .filter((t) => t.remainingMinutes > 0);

  const capacity = buildCapacity(input, ctx.horizonDays);
  if (tasks.length > 0 && capacity.every((d) => d.netMinutes === 0)) {
    issues.push({ code: 'no-availability', message: `Nenhum horário livre nos próximos ${ctx.horizonDays} dias.` });
  }

  // Alocação por prazo sobre o problema COMPLETO; os blocos do plano anterior são reivindicados na colocação.
  const ordered = orderTasks(tasks, capacity, ctx);
  const allocations = allocateByDeadline(ordered, capacity, ctx);
  // A folga é preferência e nunca pode custar déficit: se preferi-la deixar mais minutos sem encaixe
  // (fragmentação, limite por dia), vale o resultado sem a preferência (os blocos continuam marcados).
  const place = (preferMargin: boolean, previous: Block[] = input.previous ?? []) =>
    placeBlocks(allocations, capacity, input.settings, ctx, previous, preferMargin);
  const lost = (p: ReturnType<typeof place>) => [...p.unplaced.values()].reduce((s, m) => s + m, 0);
  let placed = place(true);
  if (lost(placed) > 0 && tasks.some((t) => (t.marginMinutes ?? 0) > 0)) {
    const plain = place(false);
    if (lost(plain) < lost(placed)) placed = plain;
  }
  // Blocos dentro da folga saem dela quando há espaço antes. Só vale se for estritamente melhor (menos
  // minutos sem folga, sem perder encaixe) e repete até não haver ganho: o plano resultante é um ponto
  // fixo, então replanejar a mesma entrada não muda nada.
  const inMargin = (p: ReturnType<typeof place>) => p.blocks.reduce((s, b) => s + (b.noMargin ? b.end - b.start : 0), 0);
  while (inMargin(placed) > 0) {
    const better = place(true, placed.blocks.filter((b) => !b.noMargin));
    if (lost(better) > lost(placed) || inMargin(better) >= inMargin(placed)) break;
    placed = better;
  }

  const deficits: Deficit[] = [];
  for (const a of allocations) {
    const fragmented = placed.unplaced.get(a.task.id) ?? 0;
    const missingMinutes = a.missing + fragmented;
    if (missingMinutes <= 0) continue;
    const parts: string[] = [];
    if (a.missing > 0) {
      parts.push(
        isOverdue(a.task, ctx)
          ? 'a atividade está atrasada e não há horas livres suficientes no período planejado'
          : `não há horas livres suficientes até o prazo (${due(a.task)})`,
      );
    }
    if (fragmented > 0) parts.push('parte do tempo não coube nos intervalos livres (blocos curtos ou limite por dia)');
    deficits.push({
      taskId: a.task.id,
      missingMinutes,
      dueDate: a.task.dueDate,
      reason: `Falta lugar para ${formatMinutes(missingMinutes)} de estudo de "${a.task.title}": ${parts.join('; ')}.`,
    });
  }

  let diff: PlanDiff | undefined;
  if (input.previous) {
    const previousKeys = new Set(input.previous.map(blockKey));
    const finalKeys = new Set(placed.blocks.map(blockKey));
    diff = {
      kept: placed.blocks.filter((b) => previousKeys.has(blockKey(b))),
      added: placed.blocks.filter((b) => !previousKeys.has(blockKey(b))),
      removed: input.previous.filter((b) => !finalKeys.has(blockKey(b))),
    };
  }

  const tasksById = new Map(tasks.map((t) => [t.id, t]));
  return {
    blocks: placed.blocks,
    deficits,
    alternatives: buildAlternatives(deficits, allocations, capacity, ctx),
    issues,
    deferred: allocations.filter((a) => a.deferred > 0).map((a) => ({ taskId: a.task.id, minutes: a.deferred })),
    ...(diff ? { diff } : {}),
    noMargin: [...new Set(placed.blocks.filter((b) => b.noMargin).map((b) => b.taskId))].sort(),
    summary: summarize(tasks.length, deficits, tasksById),
  };
}
