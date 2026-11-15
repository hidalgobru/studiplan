import { addDays, alignWindow, compareDates, subtractWindows, windowLength } from './time';
import type { DateStr, Minutes, PlanInput, PlanTask, TimeWindow } from './types';

export interface DayCapacity {
  date: DateStr;
  free: TimeWindow[];
  netMinutes: Minutes;
  rawMinutes: Minutes;
}

export const DEFAULT_HORIZON_DAYS = 14;

export const floorToGrid = (x: number, g: number): number => Math.floor(x / g + 1e-9) * g;

export function buildCapacity(input: PlanInput, horizonDays = input.settings.horizonDays ?? DEFAULT_HORIZON_DAYS): DayCapacity[] {
  const { today, nowMinute, locked, settings } = input;
  const limit = addDays(today, horizonDays);

  return input.days
    .filter((d) => compareDates(d.date, today) >= 0 && compareDates(d.date, limit) < 0)
    .sort((a, b) => compareDates(a.date, b.date))
    .map((d) => {
      const lockedToday = locked.filter((b) => b.date === d.date);
      const busy: TimeWindow[] = lockedToday.map((b) => ({ start: b.start, end: b.end }));
      if (d.date === today) busy.push({ start: 0, end: nowMinute });

      const free = subtractWindows(d.windows, busy)
        .map((w) => alignWindow(w, settings.granularity))
        .filter((w): w is TimeWindow => w !== null);
      const rawMinutes = free.reduce((sum, w) => sum + windowLength(w), 0);
      // O tempo já travado no dia conta para o teto diário.
      const lockedMinutes = lockedToday.reduce((s, b) => s + (b.end - b.start), 0);
      const netMinutes = floorToGrid(
        Math.max(0, Math.min(rawMinutes * (1 - settings.bufferRatio), settings.dailyCapMinutes - lockedMinutes)),
        settings.granularity,
      );
      return { date: d.date, free, netMinutes, rawMinutes };
    });
}

export interface PlanContext {
  today: DateStr;
  /** Minuto atual de hoje (padrão 0). */
  nowMinute?: Minutes;
  granularity: Minutes;
  horizonDays?: number;
}

/** Vencida: prazo em dia anterior a hoje, ou hoje em horário que já passou. */
export function isOverdue(task: PlanTask, ctx: PlanContext): boolean {
  const c = compareDates(task.dueDate, ctx.today);
  return c < 0 || (c === 0 && task.dueMinute <= (ctx.nowMinute ?? 0));
}

export interface WindowDay {
  day: DayCapacity;
  /** Minuto limite no dia (1440 = sem limite). Só o dia do prazo é limitado. */
  clip: Minutes;
}

/**
 * Dias em que a atividade pode ser planejada: de hoje (ou `notBefore`) até o prazo.
 * Atividade vencida pode usar qualquer dia do horizonte, o mais cedo possível.
 */
export function windowDays(capacity: DayCapacity[], task: PlanTask, ctx: PlanContext): WindowDay[] {
  const overdue = isOverdue(task, ctx);
  return capacity
    .filter(
      (d) =>
        (task.notBefore === undefined || compareDates(d.date, task.notBefore) >= 0) &&
        (overdue || compareDates(d.date, task.dueDate) <= 0),
    )
    .map((d) => ({ day: d, clip: !overdue && d.date === task.dueDate ? task.dueMinute : 1440 }));
}

/** Minutos utilizáveis no dia: a capacidade líquida, limitada ao que vem antes do prazo no dia do prazo. */
export function dayRoom(wd: WindowDay, granularity: Minutes): Minutes {
  if (wd.clip >= 1440) return wd.day.netMinutes;
  const before = wd.day.free.reduce((s, w) => s + Math.max(0, Math.min(w.end, wd.clip) - w.start), 0);
  return Math.min(wd.day.netMinutes, floorToGrid(before, granularity));
}

/** Capacidade líquida total na janela da atividade. */
export function capacityInWindow(capacity: DayCapacity[], task: PlanTask, ctx: PlanContext): Minutes {
  return windowDays(capacity, task, ctx).reduce((s, wd) => s + dayRoom(wd, ctx.granularity), 0);
}
