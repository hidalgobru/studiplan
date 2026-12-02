import type { DayCapacity, PlanContext } from './capacity';
import type { Allocation } from './feasibility';
import { compareDates, formatDayMonth, formatDueTime, formatMinutes, weekdayName } from './time';
import type { Alternative, DateStr, Deficit } from './types';

const byId = <T extends { taskId: string }>(a: T, b: T): number => (a.taskId < b.taskId ? -1 : a.taskId > b.taskId ? 1 : 0);
const label = (d: DateStr): string => `${weekdayName(d)} (${formatDayMonth(d)})`;

/** Alternativas para sobrecarga. Nunca escolhe pelo usuário; a ordem é determinística. */
export function buildAlternatives(
  deficits: Deficit[],
  allocations: Allocation[],
  capacity: DayCapacity[],
  ctx: PlanContext,
): Alternative[] {
  if (deficits.length === 0) return [];
  const out: Alternative[] = [];
  const total = deficits.reduce((s, d) => s + d.missingMinutes, 0);
  const effDue = (d: DateStr): DateStr => (compareDates(d, ctx.today) < 0 ? ctx.today : d);
  const lastDue = deficits.map((d) => effDue(d.dueDate)).sort(compareDates).at(-1)!;

  // Prazo já vencido virou "hoje" em lastDue e não leva horário.
  const lastMinutes = allocations
    .filter((a) => a.task.dueDate === lastDue && deficits.some((d) => d.taskId === a.task.id))
    .map((a) => a.task.dueMinute);
  const until = `${label(lastDue)}${lastMinutes.length ? formatDueTime(Math.max(...lastMinutes)) : ''}`;

  const reserve = capacity
    .filter((d) => compareDates(d.date, lastDue) <= 0)
    .reduce((s, d) => s + (d.rawMinutes - d.netMinutes), 0);
  if (reserve >= total) {
    out.push({
      kind: 'use-reserve', minutes: total,
      description: `Usar a folga de segurança: há ${formatMinutes(reserve)} livres até ${label(lastDue)} que o intervalo de descanso e o limite diário estão protegendo. Isso cobriria ${formatMinutes(total)}, mas reduz o seu descanso.`,
    });
  }
  out.push({
    kind: 'free-time', minutes: total,
    description: `Liberar mais ${formatMinutes(total)} na sua agenda até ${until}.`,
  });

  for (const d of [...deficits].sort(byId)) {
    const idx = allocations.findIndex((a) => a.task.id === d.taskId);
    const alloc = allocations[idx];
    if (!alloc) continue;
    const { task, schedulable } = alloc;

    // O que de fato virou bloco: com o tempo livre picado, parte do que cabia na conta não encontra lugar.
    const placed = schedulable - (d.missingMinutes - alloc.missing);
    if (placed > 0) {
      out.push({
        kind: 'reduce-scope', taskId: task.id, minutes: placed,
        description: `Reduzir a estimativa de "${task.title}" para ${formatMinutes(placed)} (hoje faltam ${formatMinutes(d.missingMinutes)}).`,
      });
    }

    const needed = allocations.slice(0, idx).reduce((s, a) => s + a.schedulable, 0) + task.remainingMinutes;
    let cumulative = 0;
    const newDue = capacity.find((c) => {
      cumulative += c.netMinutes;
      return compareDates(c.date, task.dueDate) > 0 && cumulative >= needed;
    });
    if (newDue) {
      out.push({
        kind: 'extend-due', taskId: task.id, date: newDue.date,
        description: `Pedir novo prazo para "${task.title}": com a sua disponibilidade, ${label(newDue.date)} comporta tudo.`,
      });
    }

    if (placed > 0) {
      out.push({
        kind: 'partial-delivery', taskId: task.id, minutes: placed,
        description: `Entregar só parte de "${task.title}" (${formatMinutes(placed)} de ${formatMinutes(task.remainingMinutes)}) e combinar o restante depois.`,
      });
    }
  }
  return out;
}
