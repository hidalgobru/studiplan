import type { DayCapacity, PlanContext } from './capacity';
import type { Allocation } from './feasibility';
import { compareDates, formatDayMonth, subtractWindows, weekdayName } from './time';
import type { DateStr, Minutes, PlanTask, PlannedBlock, PlannerSettings, TimeWindow } from './types';

interface DayState {
  date: DateStr;
  free: TimeWindow[];
  net: Minutes;
  used: Minutes;
  counts: Map<string, number>;
}

/** Divide `m` minutos em blocos ≤ maxBlock, em múltiplos da grade, com a sobra (< grade) no último. */
function splitSizes(m: Minutes, task: PlanTask, g: Minutes): Minutes[] {
  const gridMax = Math.max(g, Math.floor(task.maxBlock / g) * g);
  const units = Math.floor(m / g);
  const leftover = m - units * g;
  if (units === 0) return [m];
  const wanted = Math.ceil(m / gridMax);
  const n = Math.min(wanted, units);
  const base = Math.floor(units / n);
  const extra = units % n;
  const sizes = Array.from({ length: n }, (_, i) => (base + (i < extra ? 1 : 0)) * g);
  if (leftover > 0) {
    if (wanted > units) sizes.push(leftover); // só ocorre com maxBlock = 1 grade
    else sizes[n - 1]! += leftover;
  }
  return sizes;
}

function explain(task: PlanTask, date: DateStr, ratio: number, overdue: boolean): string {
  const when = `${weekdayName(date)} (${formatDayMonth(date)})`;
  if (overdue) return `Agendado em ${when} o quanto antes porque "${task.title}" está atrasada.`;
  const due = `${weekdayName(task.dueDate)} (${formatDayMonth(task.dueDate)})`;
  return `Agendado em ${when} porque "${task.title}" vence em ${due} e esse dia estava com ${Math.round(ratio * 100)}% de ocupação.`;
}

export function placeBlocks(
  allocations: Allocation[],
  capacity: DayCapacity[],
  settings: PlannerSettings,
  ctx: PlanContext,
): { blocks: PlannedBlock[]; unplaced: Map<string, Minutes> } {
  const g = settings.granularity;
  const days: DayState[] = capacity.map((d) => ({
    date: d.date, free: d.free.map((w) => ({ ...w })), net: d.netMinutes, used: 0, counts: new Map(),
  }));
  const blocks: PlannedBlock[] = [];
  const unplaced = new Map<string, Minutes>();

  for (const { task, schedulable } of allocations) {
    if (schedulable <= 0) continue;
    const overdue = compareDates(task.dueDate, ctx.today) < 0;
    const effDue = overdue ? ctx.today : task.dueDate;
    const clip = overdue ? 1440 : task.dueMinute;
    const candidates = days.filter(
      (d) => compareDates(d.date, effDue) <= 0 && (task.notBefore === undefined || compareDates(d.date, task.notBefore) >= 0),
    );
    const lowerBound = Math.max(g, task.minBlock);
    const queue = splitSizes(schedulable, task, g);

    while (queue.length > 0) {
      const size = queue.shift()!;
      let best: { day: DayState; gap: TimeWindow; ratio: number } | null = null;
      for (const d of candidates) {
        if (d.net - d.used < size) continue;
        if ((d.counts.get(task.id) ?? 0) >= settings.maxBlocksPerTaskPerDay) continue;
        const limit = d.date === effDue ? clip : 1440;
        const gap = d.free.find((w) => Math.min(w.end, limit) - w.start >= size);
        if (!gap) continue;
        const ratio = d.net === 0 ? 1 : d.used / d.net;
        if (best === null || ratio < best.ratio - 1e-9) best = { day: d, gap, ratio };
      }

      if (best) {
        const { day, gap, ratio } = best;
        const block: PlannedBlock = {
          taskId: task.id, date: day.date, start: gap.start, end: gap.start + size,
          explanation: explain(task, day.date, ratio, overdue),
        };
        blocks.push(block);
        day.free = subtractWindows(day.free, [{ start: block.start, end: block.end }]);
        day.used += size;
        day.counts.set(task.id, (day.counts.get(task.id) ?? 0) + 1);
        continue;
      }

      const half = Math.floor(size / 2 / g) * g;
      if (half >= lowerBound && size - half >= lowerBound) queue.unshift(half, size - half);
      else unplaced.set(task.id, (unplaced.get(task.id) ?? 0) + size);
    }
  }

  blocks.sort((a, b) => compareDates(a.date, b.date) || a.start - b.start || (a.taskId < b.taskId ? -1 : 1));
  return { blocks, unplaced };
}
