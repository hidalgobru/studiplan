import { windowDays, type DayCapacity, type PlanContext, isOverdue } from './capacity';
import { isWithinMargin, markMargin, shiftDeadline } from './deadline';
import type { Allocation } from './feasibility';
import { compareBlocks, compareDates, formatDayMonth, subtractWindows, weekdayName } from './time';
import type { Block, DateStr, Minutes, PlanTask, PlannedBlock, PlannerSettings, TimeWindow } from './types';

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

/** Maior bloco contíguo que cabe no dia para a atividade (0 se o limite de blocos por dia já foi atingido). */
function roomFor(d: DayState, taskId: string, clip: Minutes, settings: PlannerSettings): Minutes {
  if ((d.counts.get(taskId) ?? 0) >= settings.maxBlocksPerTaskPerDay) return 0;
  const gap = d.free.reduce((m, w) => Math.max(m, Math.min(w.end, clip) - w.start), 0);
  return Math.max(0, Math.min(d.net - d.used, gap));
}

function occupy(day: DayState, taskId: string, start: Minutes, end: Minutes): void {
  day.free = subtractWindows(day.free, [{ start, end }]);
  day.used += end - start;
  day.counts.set(taskId, (day.counts.get(taskId) ?? 0) + 1);
}

export interface Placement {
  /** Todos os blocos do plano (mantidos + novos), ordenados. */
  blocks: PlannedBlock[];
  /** Blocos do plano anterior que continuam valendo. */
  kept: PlannedBlock[];
  added: PlannedBlock[];
  /** Minutos prometidos pela alocação que não couberam (limite de blocos por dia, fragmentação). */
  unplaced: Map<string, Minutes>;
}

/**
 * Coloca os blocos, atividade por atividade, na ordem recebida (urgência). Para cada atividade,
 * primeiro reivindica os blocos do plano anterior que ainda são válidos (replanejamento estável) e só
 * então distribui o restante. Como as atividades mais urgentes são tratadas primeiro, um bloco antigo
 * de quem vence depois nunca ocupa o lugar de quem vence antes.
 */
export function placeBlocks(
  allocations: Allocation[],
  capacity: DayCapacity[],
  settings: PlannerSettings,
  ctx: PlanContext,
  previous: Block[] = [],
  preferMargin = true,
): Placement {
  const g = settings.granularity;
  const now = ctx.nowMinute ?? 0;
  const days = new Map<string, DayState>(
    capacity.map((d) => [d.date, { date: d.date, free: d.free.map((w) => ({ ...w })), net: d.netMinutes, used: 0, counts: new Map() }]),
  );
  const kept: PlannedBlock[] = [];
  const added: PlannedBlock[] = [];
  const unplaced = new Map<string, Minutes>();

  for (const { task, schedulable } of allocations) {
    if (schedulable <= 0) continue;
    const overdue = isOverdue(task, ctx);
    const window = windowDays(capacity, task, ctx);
    const clipOf = new Map(window.map((w) => [w.day.date, w.clip]));
    const candidates = window.map((w) => days.get(w.day.date)!);

    // Folga: primeiro tenta até o prazo recuado; só se não couber, até o prazo real.
    const soft = preferMargin && !overdue && (task.marginMinutes ?? 0) > 0 ? shiftDeadline(task.dueDate, task.dueMinute, task.marginMinutes!) : null;
    const softClipOf = (date: DateStr): Minutes => {
      if (!soft || date < soft.date) return clipOf.get(date)!;
      return date === soft.date ? Math.min(clipOf.get(date)!, soft.minute) : 0;
    };
    const passes = soft ? [softClipOf, (date: DateStr) => clipOf.get(date)!] : [(date: DateStr) => clipOf.get(date)!];
    const mark = (b: PlannedBlock): PlannedBlock => markMargin(b, !overdue && isWithinMargin(b, task));

    /** Dia de menor ocupação (e, nele, a primeira lacuna) que comporta o tamanho, respeitando o limite. */
    const findBest = (size: Minutes, clipFor: (date: DateStr) => Minutes) => {
      let best: { day: DayState; gap: TimeWindow; ratio: number } | null = null;
      for (const d of candidates) {
        const clip = clipFor(d.date);
        if (d.net - d.used < size) continue;
        if ((d.counts.get(task.id) ?? 0) >= settings.maxBlocksPerTaskPerDay) continue;
        const gap = d.free.find((w) => Math.min(w.end, clip) - w.start >= size);
        if (!gap) continue;
        const ratio = d.net === 0 ? 1 : d.used / d.net;
        if (best === null || ratio < best.ratio - 1e-9) best = { day: d, gap, ratio };
      }
      return best;
    };
    const place = (size: Minutes, best: NonNullable<ReturnType<typeof findBest>>): void => {
      const { day, gap, ratio } = best;
      added.push(mark({
        taskId: task.id, date: day.date, start: gap.start, end: gap.start + size,
        explanation: explain(task, day.date, ratio, overdue),
      }));
      occupy(day, task.id, gap.start, gap.start + size);
    };

    // 1) reivindica blocos anteriores ainda válidos, sem passar do que a alocação permite
    let claimed = 0;
    for (const b of previous.filter((p) => p.taskId === task.id).sort(compareBlocks)) {
      const day = days.get(b.date);
      const clip = clipOf.get(b.date);
      const size = b.end - b.start;
      if (!day || clip === undefined) continue;
      if (compareDates(b.date, ctx.today) < 0 || (b.date === ctx.today && b.start < now)) continue;
      if (b.end > clip || claimed + size > schedulable || size > day.net - day.used) continue;
      if ((day.counts.get(task.id) ?? 0) >= settings.maxBlocksPerTaskPerDay) continue;
      if (!day.free.some((w) => w.start <= b.start && b.end <= w.end)) continue;
      occupy(day, task.id, b.start, b.end);
      claimed += size;
      kept.push(mark({
        taskId: b.taskId, date: b.date, start: b.start, end: b.end,
        explanation: (b as Partial<PlannedBlock>).explanation ?? `Mantido do plano anterior: "${task.title}".`,
      }));
    }

    // 2) distribui o restante
    const lowerBound = Math.max(g, task.minBlock);
    const queue = schedulable - claimed > 0 ? splitSizes(schedulable - claimed, task, g) : [];
    while (queue.length > 0) {
      const size = queue.shift()!;
      let best: ReturnType<typeof findBest> = null;
      for (const clipFor of passes) {
        best = findBest(size, clipFor);
        if (best) break;
      }
      if (best) {
        place(size, best);
        continue;
      }

      // Não coube inteiro: ocupa o maior espaço disponível (≥ bloco mínimo) e tenta o resto.
      // Se nem isso cabe, a sobra fica como unplaced; um replanejamento da mesma entrada não a reencaixa.
      // O maior espaço respeitando a folga vem antes do maior espaço até o prazo real.
      let chunk = 0;
      for (const clipFor of passes) {
        const maxRoom = Math.max(0, ...candidates.map((d) => roomFor(d, task.id, clipFor(d.date), settings)));
        chunk = Math.floor(maxRoom / g) * g;
        if (chunk >= lowerBound) break;
      }
      if (size >= lowerBound && chunk >= lowerBound && chunk < size) queue.unshift(chunk, size - chunk);
      else unplaced.set(task.id, (unplaced.get(task.id) ?? 0) + size);
    }
  }

  kept.sort(compareBlocks);
  added.sort(compareBlocks);
  return { blocks: [...kept, ...added].sort(compareBlocks), kept, added, unplaced };
}
