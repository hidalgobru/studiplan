import { buildCapacity, dayRoom, isOverdue, windowDays, type PlanContext } from './capacity';
import { isWithinMargin, markMargin, shiftDeadline } from './deadline';
import { normalizeBlocks, normalizeInput } from './normalize';
import { compareBlocks, compareDates, formatDayMonth, subtractWindows, unionWindows, weekdayName } from './time';
import type { Block, DateStr, Minutes, PlanInput, PlanTask, PlannedBlock } from './types';
import { validateInput } from './validate';

export interface RelocateInput {
  /** `today`, `nowMinute`, `days`, `tasks`, `settings`; `locked` = tempo que não se move; `previous` é ignorado. */
  input: PlanInput;
  /** Blocos a mudar de lugar. */
  move: Block[];
  /** Demais blocos do plano, que ficam onde estão. */
  others: Block[];
}

export interface RelocateResult {
  moved: Array<{ from: Block; to: PlannedBlock }>;
  /** Sem horário livre antes do prazo: a interface abre o modal. */
  failed: Block[];
}

function findSlot(input: PlanInput, task: PlanTask, from: Block, taken: Block[]): PlannedBlock | null {
  const { today, nowMinute, settings } = input;
  const ctx: PlanContext = { today, nowMinute, granularity: settings.granularity };
  // Mesma conta do plan(): buffer e limite sobre o dia (sem os blocos do plano) e depois se desconta o
  // que já está ocupado. Blocos repetidos ou também presentes em `locked` contam uma vez só.
  const key = (b: Block): string => `${b.taskId}|${b.date}|${b.start}|${b.end}`;
  const lockedKeys = new Set(input.locked.map(key));
  const occupied = [...new Map(taken.map((b) => [key(b), b])).values()].filter(
    (b) => !lockedKeys.has(key(b)) && (compareDates(b.date, today) > 0 || (b.date === today && b.start >= nowMinute)),
  );
  const countOn = (date: DateStr): number => occupied.filter((b) => b.date === date && b.taskId === task.id).length;
  const asWindows = (bs: Block[], date: DateStr) => bs.filter((b) => b.date === date).map((b) => ({ start: b.start, end: b.end }));
  const capacity = buildCapacity(input).map((d) => {
    const lockedDay = unionWindows(asWindows(input.locked, d.date));
    const extra = subtractWindows(unionWindows(asWindows(occupied, d.date)), lockedDay);
    const used = extra.reduce((s, w) => s + (w.end - w.start), 0);
    // blocos ainda ocupando o horário (mesmo antes de "agora") continuam fora das janelas livres
    const free = subtractWindows(d.free, unionWindows(asWindows(taken, d.date)));
    return { ...d, free, netMinutes: Math.max(0, d.netMinutes - used) };
  });
  const size = from.end - from.start;
  const g = settings.granularity;
  const overdue = isOverdue(task, ctx);

  // A busca começa no maior entre "agora" e o fim do bloco original.
  const startDate: DateStr = compareDates(from.date, today) > 0 ? from.date : today;
  let startMinute: Minutes = from.date === startDate ? from.end : 0;
  if (startDate === today) startMinute = Math.max(startMinute, nowMinute);

  const window = windowDays(capacity, task, ctx).filter((wd) => compareDates(wd.day.date, startDate) >= 0);
  const soft = !overdue && (task.marginMinutes ?? 0) > 0 ? shiftDeadline(task.dueDate, task.dueMinute, task.marginMinutes!) : null;
  const softClip = (date: DateStr, clip: Minutes): Minutes => {
    if (!soft || compareDates(date, soft.date) < 0) return clip;
    return date === soft.date ? Math.min(clip, soft.minute) : 0;
  };

  for (const preferMargin of soft ? [true, false] : [false]) {
    for (const wd of window) {
      if (dayRoom(wd, g) < size || countOn(wd.day.date) >= settings.maxBlocksPerTaskPerDay) continue;
      const limit = preferMargin ? softClip(wd.day.date, wd.clip) : wd.clip;
      for (const free of wd.day.free) {
        const earliest = wd.day.date === startDate ? Math.max(free.start, startMinute) : free.start;
        const start = Math.ceil(earliest / g) * g;
        if (start + size > Math.min(free.end, limit)) continue;
        const to: PlannedBlock = {
          taskId: task.id,
          date: wd.day.date,
          start,
          end: start + size,
          explanation: `Movido para ${weekdayName(wd.day.date)} (${formatDayMonth(wd.day.date)}), o próximo horário livre.`,
        };
        return markMargin(to, !overdue && isWithinMargin(to, task));
      }
    }
  }
  return null;
}

/**
 * Leva cada bloco para o próximo horário livre, mesmo tamanho, em ordem de data e início.
 * Pura; nunca lança: o que não der para mover volta em `failed`.
 */
export function relocateBlocks(args: RelocateInput): RelocateResult {
  const requested: Block[] = Array.isArray(args?.move) ? args.move : [];
  try {
    const normalized = normalizeInput(args.input);
    if ('fatal' in normalized) return { moved: [], failed: requested };
    const input = { ...normalized.input, previous: undefined };
    const tasks = new Map(validateInput(input).tasks.map((t) => [t.id, t]));
    const move = normalizeBlocks(args.move, 'move', []).sort(compareBlocks);
    const others = normalizeBlocks(args.others, 'others', []);

    // Quem não consegue sair continua ocupando o próprio horário: quando um bloco falha, refaz tudo
    // tratando o lugar dele como ocupado desde o início (o conjunto só cresce, então termina).
    const stuck = new Set<Block>();
    for (;;) {
      const taken: Block[] = [...others, ...stuck];
      const result: RelocateResult = { moved: [], failed: [] };
      let newlyStuck = false;
      for (const from of move) {
        const task = tasks.get(from.taskId);
        const to = task && !stuck.has(from) ? findSlot(input, task, from, taken) : null;
        if (to) {
          result.moved.push({ from, to });
          taken.push(to);
          continue;
        }
        result.failed.push(from);
        if (!stuck.has(from)) {
          stuck.add(from);
          newlyStuck = true;
          break;
        }
      }
      if (!newlyStuck) return result;
    }
  } catch {
    return { moved: [], failed: requested };
  }
}
