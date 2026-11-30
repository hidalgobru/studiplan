import { addDays, compareDates, isValidDate, subtractWindows, unionWindows, weekdayOf } from './time';
import type { DateStr, DayAvailability, Minutes, TimeWindow } from './types';

/** Horário LIVRE para estudar, pintado na grade semanal. */
export interface WeeklyRule {
  weekday: number; // 0 = domingo
  start: Minutes;
  end: Minutes;
}

/** Aula ou outro compromisso fixo: ocupa o horário e aparece no calendário. */
export interface Commitment {
  id: string;
  title: string;
  kind: 'class' | 'other';
  start: Minutes;
  end: Minutes;
  /** Semanal. */
  weekdays?: number[];
  /** Pontual (usado quando não há `weekdays`). */
  date?: DateStr;
  /** Validade do semanal, inclusive (aulas: início e fim do período). */
  from?: DateStr;
  until?: DateStr;
}

/** Ajuste de um dia atípico. "Voltar ao padrão" é remover a exceção. */
export interface AvailabilityException {
  date: DateStr;
  kind: 'blocked' | 'extra';
  start?: Minutes;
  end?: Minutes;
}

export interface ExpandInput {
  from: DateStr;
  days: number;
  rules: WeeklyRule[];
  commitments: Commitment[];
  exceptions: AvailabilityException[];
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;
const list = <T>(x: T[] | undefined): T[] => (Array.isArray(x) ? x.filter((i) => isObj(i)) : []);

/** Janela recortada em 0–1440, ou null se os números forem inválidos ou ela ficar vazia. */
function toWindow(start: unknown, end: unknown): TimeWindow | null {
  if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
  const s = Math.max(0, start as number);
  const e = Math.min(1440, end as number);
  return e > s ? { start: s, end: e } : null;
}

const windowsOf = (items: Array<{ start?: Minutes; end?: Minutes }>): TimeWindow[] =>
  items.map((i) => toWindow(i.start, i.end)).filter((w): w is TimeWindow => w !== null);

/** Compromissos válidos que acontecem na data, ordenados por início e id. */
export function commitmentsOn(date: DateStr, commitments: Commitment[]): Commitment[] {
  if (!isValidDate(date)) return [];
  const weekday = weekdayOf(date);
  return list(commitments)
    .filter((c) => {
      if (toWindow(c.start, c.end) === null) return false;
      if (c.weekdays === undefined) return c.date === date;
      if (!Array.isArray(c.weekdays) || !c.weekdays.includes(weekday)) return false;
      if (c.from !== undefined && compareDates(date, c.from) < 0) return false;
      return c.until === undefined || compareDates(date, c.until) <= 0;
    })
    .sort((a, b) => a.start - b.start || String(a.id).localeCompare(String(b.id)));
}

/**
 * Disponibilidade líquida de cada dia: união(grade do dia da semana, extras) − bloqueios − compromissos.
 * Pura; dados inválidos são ignorados.
 */
export function expandAvailability(input: ExpandInput): DayAvailability[] {
  if (!isObj(input) || !isValidDate(input.from) || !Number.isFinite(input.days)) return [];
  const count = Math.min(366, Math.max(0, Math.floor(input.days)));
  const rules = list(input.rules);
  const exceptions = list(input.exceptions);

  return Array.from({ length: count }, (_, i) => {
    const date = addDays(input.from, i);
    const weekday = weekdayOf(date);
    const today = exceptions.filter((e) => e.date === date);
    const free = unionWindows([
      ...windowsOf(rules.filter((r) => r.weekday === weekday)),
      ...windowsOf(today.filter((e) => e.kind === 'extra')),
    ]);
    const blocked = today
      .filter((e) => e.kind === 'blocked')
      .map((e) => (e.start === undefined && e.end === undefined ? { start: 0, end: 1440 } : toWindow(e.start, e.end)))
      .filter((w): w is TimeWindow => w !== null);
    const busy = [...blocked, ...windowsOf(commitmentsOn(date, input.commitments))];
    return { date, windows: subtractWindows(free, busy) };
  });
}
