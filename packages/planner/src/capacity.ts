import { addDays, alignWindow, compareDates, subtractWindows, windowLength } from './time';
import type { DateStr, Minutes, PlanInput, PlanTask, TimeWindow } from './types';

export interface DayCapacity {
  date: DateStr;
  free: TimeWindow[];
  netMinutes: Minutes;
  rawMinutes: Minutes;
}

const floorToGrid = (x: number, g: number): number => Math.floor(x / g + 1e-9) * g;

export function buildCapacity(input: PlanInput, horizonDays = 14): DayCapacity[] {
  const { today, nowMinute, locked, settings } = input;
  const limit = addDays(today, horizonDays);

  return input.days
    .filter((d) => compareDates(d.date, today) >= 0 && compareDates(d.date, limit) < 0)
    .sort((a, b) => compareDates(a.date, b.date))
    .map((d) => {
      const busy: TimeWindow[] = locked
        .filter((b) => b.date === d.date)
        .map((b) => ({ start: b.start, end: b.end }));
      if (d.date === today) busy.push({ start: 0, end: nowMinute });

      const free = subtractWindows(d.windows, busy)
        .map((w) => alignWindow(w, settings.granularity))
        .filter((w): w is TimeWindow => w !== null);
      const rawMinutes = free.reduce((sum, w) => sum + windowLength(w), 0);
      const netMinutes = floorToGrid(
        Math.min(rawMinutes * (1 - settings.bufferRatio), settings.dailyCapMinutes),
        settings.granularity,
      );
      return { date: d.date, free, netMinutes, rawMinutes };
    });
}

export interface PlanContext {
  today: DateStr;
  granularity: Minutes;
}

/**
 * Capacidade líquida disponível para a tarefa, de hoje (ou `notBefore`) até o prazo.
 * Tarefa vencida usa só hoje. No dia do prazo só conta o que vem antes de `dueMinute`.
 */
export function capacityUntil(capacity: DayCapacity[], task: PlanTask, ctx: PlanContext): Minutes {
  const overdue = compareDates(task.dueDate, ctx.today) < 0;
  const due = overdue ? ctx.today : task.dueDate;
  const dueMinute = overdue ? 1440 : task.dueMinute;
  let total = 0;
  for (const d of capacity) {
    if (compareDates(d.date, due) > 0) continue;
    if (task.notBefore !== undefined && compareDates(d.date, task.notBefore) < 0) continue;
    if (d.date === due && dueMinute < 1440) {
      const before = d.free.reduce((s, w) => s + Math.max(0, Math.min(w.end, dueMinute) - w.start), 0);
      total += Math.min(d.netMinutes, floorToGrid(before, ctx.granularity));
    } else {
      total += d.netMinutes;
    }
  }
  return total;
}
