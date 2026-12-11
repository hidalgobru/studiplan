// A grade de uma semana com datas: rotina semanal mais os ajustes de cada data.
import { commitmentsOn, subtractWindows, unionWindows, type AvailabilityException, type TimeWindow } from '@studiplan/planner';
import { weekStartOf, type AppData } from '../data/schema';
import { freeWindows, setFree } from './availability';
import { addDays, startOfWeek, weekdayOfDate } from './dates';

export interface SlotChange {
  date: string;
  start: number;
  end: number;
  free: boolean;
}

export const weekDates = (start: string): string[] => Array.from({ length: 7 }, (_, i) => addDays(start, i));

// Como no planner: bloqueio sem horário vale o dia inteiro; extra sem horário não vale nada.
const windowsOf = (e: AvailabilityException): TimeWindow[] => {
  if (Number.isFinite(e.start) && Number.isFinite(e.end)) return [{ start: e.start!, end: e.end! }];
  return e.kind === 'blocked' ? [{ start: 0, end: 1440 }] : [];
};

const exceptionsOn = (data: AppData, date: string, kind: AvailabilityException['kind']): TimeWindow[] =>
  unionWindows(data.availabilityExceptions.filter((e) => e.date === date && e.kind === kind).flatMap(windowsOf));

export function freeOn(data: AppData, date: string): TimeWindow[] {
  const free = unionWindows([...freeWindows(data, weekdayOfDate(date)), ...exceptionsOn(data, date, 'extra')]);
  return subtractWindows(free, exceptionsOn(data, date, 'blocked'));
}

export function busyOn(data: AppData, date: string): TimeWindow[] {
  return unionWindows(commitmentsOn(date, data.commitments).map((c) => ({ start: c.start, end: c.end })));
}

const covers = (windows: TimeWindow[], w: TimeWindow) => windows.some((x) => x.start <= w.start && x.end >= w.end);

const order = (list: AvailabilityException[]) =>
  [...list].sort((a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind) || (a.start ?? 0) - (b.start ?? 0));

const asExceptions = (date: string, kind: AvailabilityException['kind'], windows: TimeWindow[]): AvailabilityException[] =>
  windows.map((w) => ({ date, kind, start: w.start, end: w.end }));

export function saveThisWeek(data: AppData, changes: SlotChange[], today: string): AppData {
  const kept = changes.filter((c) => c.date >= today);
  const dates = [...new Set(kept.map((c) => c.date))];
  if (dates.length === 0) return data;
  const rebuilt = dates.flatMap((date) => {
    const routine = freeWindows(data, weekdayOfDate(date));
    let extra = exceptionsOn(data, date, 'extra');
    let blocked = exceptionsOn(data, date, 'blocked');
    for (const c of kept.filter((k) => k.date === date)) {
      const w = { start: c.start, end: c.end };
      extra = subtractWindows(extra, [w]);
      blocked = subtractWindows(blocked, [w]);
      if (c.free !== covers(routine, w)) {
        if (c.free) extra = unionWindows([...extra, w]);
        else blocked = unionWindows([...blocked, w]);
      }
    }
    return [...asExceptions(date, 'extra', extra), ...asExceptions(date, 'blocked', blocked)];
  });
  const others = data.availabilityExceptions.filter((e) => !dates.includes(e.date));
  return { ...data, availabilityExceptions: order([...others, ...rebuilt]) };
}

export function saveEveryWeek(data: AppData, changes: SlotChange[], today: string): AppData {
  const first = startOfWeek(today, weekStartOf(data));
  let rules = data.availabilityRules;
  let exceptions = data.availabilityExceptions;
  for (const c of changes) {
    const weekday = weekdayOfDate(c.date);
    const w = { start: c.start, end: c.end };
    rules = setFree(rules, weekday, w, c.free);
    exceptions = exceptions.flatMap((e) =>
      e.date < first || weekdayOfDate(e.date) !== weekday
        ? [e]
        : asExceptions(e.date, e.kind, subtractWindows(windowsOf(e), [w])),
    );
  }
  return { ...data, availabilityRules: rules, availabilityExceptions: order(exceptions) };
}

export function hasAdjustments(data: AppData, start: string): boolean {
  const end = addDays(start, 6);
  return data.availabilityExceptions.some((e) => e.date >= start && e.date <= end);
}

export function resetWeek(data: AppData, start: string): AppData {
  const end = addDays(start, 6);
  return { ...data, availabilityExceptions: data.availabilityExceptions.filter((e) => e.date < start || e.date > end) };
}

export function hasStudyTime(data: AppData, today: string): boolean {
  return data.availabilityRules.length > 0 || data.availabilityExceptions.some((e) => e.kind === 'extra' && e.date >= today && windowsOf(e).length > 0);
}
