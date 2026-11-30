// A grade semanal de horários livres para estudar.
import { subtractWindows, unionWindows, type TimeWindow, type WeeklyRule } from '@studiplan/planner';
import type { AppData } from '../data/schema';

const windowsOf = (rules: WeeklyRule[], weekday: number): TimeWindow[] =>
  unionWindows(rules.filter((r) => r.weekday === weekday).map((r) => ({ start: r.start, end: r.end })));

/** Pinta (free) ou apaga um trecho de um dia da semana. */
export function setFree(rules: WeeklyRule[], weekday: number, window: TimeWindow, free: boolean): WeeklyRule[] {
  const painted = windowsOf(rules, weekday);
  const next = free ? unionWindows([...painted, window]) : subtractWindows(painted, [window]);
  return [...rules.filter((r) => r.weekday !== weekday), ...next.map((w) => ({ weekday, start: w.start, end: w.end }))].sort(
    (a, b) => a.weekday - b.weekday || a.start - b.start,
  );
}

export function freeWindows(data: AppData, weekday: number): TimeWindow[] {
  return windowsOf(data.availabilityRules, weekday);
}

/** Aulas e compromissos semanais que ainda valem (hoje ou no futuro). */
export function busyWindows(data: AppData, weekday: number, today: string): TimeWindow[] {
  return unionWindows(
    data.commitments
      .filter((c) => c.weekdays?.includes(weekday) && (!c.until || c.until >= today))
      .map((c) => ({ start: c.start, end: c.end })),
  );
}

export function weeklyFreeMinutes(data: AppData, today: string): number {
  let total = 0;
  for (let weekday = 0; weekday < 7; weekday++) {
    for (const w of subtractWindows(freeWindows(data, weekday), busyWindows(data, weekday, today))) total += w.end - w.start;
  }
  return total;
}
