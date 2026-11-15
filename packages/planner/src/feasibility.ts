import { DEFAULT_HORIZON_DAYS, dayRoom, isOverdue, windowDays, type DayCapacity, type PlanContext } from './capacity';
import { addDays, compareDates, daysBetween } from './time';
import type { Minutes, PlanTask } from './types';

export interface Allocation {
  task: PlanTask;
  /** Minutos que cabem na janela da atividade, dado o que as anteriores já consumiram. */
  schedulable: Minutes;
  /** Minutos que deveriam caber (dentro do horizonte) e não cabem: déficit. */
  missing: Minutes;
  /** Esforço de prazo além do horizonte, ainda não planejado (não é déficit). */
  deferred: Minutes;
}

/**
 * Teste de viabilidade por prazo (EDF), com contabilidade dia a dia: cada atividade, na ordem recebida,
 * consome a capacidade restante dos dias da sua janela, do mais cedo para o mais tarde. Assim janelas
 * que não são aninhadas (`notBefore`, atrasadas) não geram déficit falso.
 * Prazo além do horizonte: planeja só uma fração proporcional (dias do horizonte / dias até o prazo).
 */
export function allocateByDeadline(ordered: PlanTask[], capacity: DayCapacity[], ctx: PlanContext): Allocation[] {
  const g = ctx.granularity;
  const horizon = ctx.horizonDays ?? DEFAULT_HORIZON_DAYS;
  const horizonEnd = addDays(ctx.today, horizon - 1);
  const left = new Map(capacity.map((d) => [d.date, d.netMinutes]));

  return ordered.map((task) => {
    let target = task.remainingMinutes;
    if (!isOverdue(task, ctx) && compareDates(task.dueDate, horizonEnd) > 0) {
      const spanDays = daysBetween(ctx.today, task.dueDate) + 1;
      target = Math.min(task.remainingMinutes, Math.ceil((task.remainingMinutes * horizon) / spanDays / g) * g);
    }

    let need = target;
    for (const wd of windowDays(capacity, task, ctx)) {
      if (need <= 0) break;
      const room = Math.min(dayRoom(wd, g), left.get(wd.day.date) ?? 0);
      const take = Math.min(room, need);
      left.set(wd.day.date, (left.get(wd.day.date) ?? 0) - take);
      need -= take;
    }
    return { task, schedulable: target - need, missing: need, deferred: task.remainingMinutes - target };
  });
}
