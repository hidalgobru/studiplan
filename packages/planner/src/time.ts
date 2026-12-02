import type { DateStr, Minutes, TimeWindow } from './types';

export function compareDates(a: DateStr, b: DateStr): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

export function windowLength(w: TimeWindow): Minutes {
  return w.end - w.start;
}

/** Subtrai `busy` de `base`. Saída ordenada, sem sobreposição e sem janelas vazias. */
export function subtractWindows(base: TimeWindow[], busy: TimeWindow[]): TimeWindow[] {
  const sortedBusy = [...busy].sort((a, b) => a.start - b.start || a.end - b.end);
  const out: TimeWindow[] = [];
  for (const w of [...base].sort((a, b) => a.start - b.start || a.end - b.end)) {
    let cursor = w.start;
    for (const b of sortedBusy) {
      if (b.end <= cursor || b.start >= w.end) continue;
      if (b.start > cursor) out.push({ start: cursor, end: b.start });
      cursor = Math.max(cursor, b.end);
      if (cursor >= w.end) break;
    }
    if (cursor < w.end) out.push({ start: cursor, end: w.end });
  }
  return out;
}

/** Início arredondado para cima e fim para baixo na grade; null se ficar vazia. */
export function alignWindow(w: TimeWindow, granularity: Minutes): TimeWindow | null {
  const start = Math.ceil(w.start / granularity) * granularity;
  const end = Math.floor(w.end / granularity) * granularity;
  return end > start ? { start, end } : null;
}

/** Soma `n` dias a uma data ISO, em aritmética UTC pura (sem fuso nem horário de verão). */
export function addDays(date: DateStr, n: number): DateStr {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

const WEEKDAYS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

/** 0 = domingo … 6 = sábado. */
export function weekdayOf(date: DateStr): number {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function weekdayName(date: DateStr): string {
  return WEEKDAYS[weekdayOf(date)]!;
}

/** "2026-11-05" → "05/11" */
export function formatDayMonth(date: DateStr): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

/** "terça-feira, 08/12 às 19:15"; prazo no fim do dia (1440) sai sem hora. */
export function formatDue(date: DateStr, minute: Minutes): string {
  return `${weekdayName(date)}, ${formatDayMonth(date)}${formatDueTime(minute)}`;
}

export function formatDueTime(minute: Minutes): string {
  if (minute >= 1440) return '';
  const two = (n: number) => String(n).padStart(2, '0');
  return ` às ${two(Math.floor(minute / 60))}:${two(minute % 60)}`;
}

/** 180 → "3 h", 90 → "1 h 30 min", 45 → "45 min" */
export function formatMinutes(m: Minutes): string {
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} min`;
  return r === 0 ? `${h} h` : `${h} h ${r} min`;
}

/** Data ISO `YYYY-MM-DD` existente no calendário. */
export function isValidDate(s: unknown): s is DateStr {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number) as [number, number, number];
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

/** Quantidade de dias de `a` até `b` (b − a), em aritmética UTC. */
export function daysBetween(a: DateStr, b: DateStr): number {
  const [y1, m1, d1] = a.split('-').map(Number) as [number, number, number];
  const [y2, m2, d2] = b.split('-').map(Number) as [number, number, number];
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000);
}

/** Une janelas sobrepostas ou encostadas; saída ordenada. Assume início < fim em cada janela. */
export function unionWindows(ws: TimeWindow[]): TimeWindow[] {
  const out: TimeWindow[] = [];
  for (const w of [...ws].sort((a, b) => a.start - b.start || a.end - b.end)) {
    const last = out.at(-1);
    if (last && w.start <= last.end) last.end = Math.max(last.end, w.end);
    else out.push({ start: w.start, end: w.end });
  }
  return out;
}

/** Ordenação canônica de blocos: data, início, atividade. */
export function compareBlocks(a: { date: DateStr; start: Minutes; taskId: string }, b: { date: DateStr; start: Minutes; taskId: string }): number {
  return compareDates(a.date, b.date) || a.start - b.start || (a.taskId < b.taskId ? -1 : a.taskId > b.taskId ? 1 : 0);
}
