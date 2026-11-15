import type { DayCapacity, PlanContext } from './capacity';
import { compareDates, subtractWindows } from './time';
import type { Block, Minutes, PlanInput, PlanTask, PlannedBlock } from './types';

export interface KeptResult {
  kept: PlannedBlock[];
  /** Capacidade que sobra depois de descontar os blocos mantidos. */
  capacity: DayCapacity[];
  /** Minutos mantidos por atividade. */
  keptMinutes: Map<string, Minutes>;
}

/**
 * Mantém os blocos do plano anterior que continuam válidos e devolve a capacidade que sobra e os
 * minutos mantidos por atividade. Um bloco é mantido se: não está no passado (nem antes de "agora"),
 * a atividade segue pendente, cabe numa janela livre atual dentro da capacidade do dia, termina
 * antes do prazo (e respeita notBefore), não sobrepõe outro bloco mantido e não excede o esforço.
 */
export function keepValidBlocks(
  previous: Block[],
  input: Pick<PlanInput, 'nowMinute'>,
  tasks: PlanTask[],
  capacity: DayCapacity[],
  ctx: PlanContext,
): KeptResult {
  const taskById = new Map(tasks.map((t) => [t.id, t]));
  const days = new Map(capacity.map((d) => [d.date, { free: d.free.map((w) => ({ ...w })), room: d.netMinutes, kept: 0 }]));
  const keptByTask = new Map<string, Minutes>();
  const kept: PlannedBlock[] = [];

  const ordered = [...previous].sort(
    (a, b) => compareDates(a.date, b.date) || a.start - b.start || (a.taskId < b.taskId ? -1 : a.taskId > b.taskId ? 1 : 0),
  );
  for (const b of ordered) {
    const task = taskById.get(b.taskId);
    const day = days.get(b.date);
    if (!task || !day) continue;
    if (compareDates(b.date, ctx.today) < 0 || (b.date === ctx.today && b.start < input.nowMinute)) continue;

    const overdue = compareDates(task.dueDate, ctx.today) < 0;
    const effDue = overdue ? ctx.today : task.dueDate;
    const dueMinute = overdue ? 1440 : task.dueMinute;
    if (compareDates(b.date, effDue) > 0 || (b.date === effDue && b.end > dueMinute)) continue;
    if (task.notBefore !== undefined && compareDates(b.date, task.notBefore) < 0) continue;

    const size = b.end - b.start;
    if (size > day.room) continue;
    if (!day.free.some((w) => w.start <= b.start && b.end <= w.end)) continue;
    if ((keptByTask.get(task.id) ?? 0) + size > task.remainingMinutes) continue;

    day.free = subtractWindows(day.free, [{ start: b.start, end: b.end }]);
    day.room -= size;
    day.kept += size;
    keptByTask.set(task.id, (keptByTask.get(task.id) ?? 0) + size);
    kept.push({
      taskId: b.taskId, date: b.date, start: b.start, end: b.end,
      explanation: (b as Partial<PlannedBlock>).explanation ?? `Mantido do plano anterior: "${task.title}".`,
    });
  }

  return {
    kept,
    capacity: capacity.map((d) => {
      const s = days.get(d.date)!;
      return { date: d.date, free: s.free, netMinutes: s.room, rawMinutes: d.rawMinutes - s.kept };
    }),
    keptMinutes: keptByTask,
  };
}
