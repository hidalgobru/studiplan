import { addDays, alignWindow, compareDates, subtractWindows, windowLength } from './time';
import type { DateStr, Minutes, PlanInput, TimeWindow } from './types';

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
