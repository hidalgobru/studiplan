// Datas e durações como aparecem na tela.
import { WEEKDAY_SHORT, type WeekStart } from './clock';

/** Meia-noite em UTC: assim a conta de dias não sofre com horário de verão. */
const utc = (date: string): number => Date.parse(`${date}T00:00:00Z`);

export function countdown(dueDate: string, today: string): string {
  const days = Math.round((utc(dueDate) - utc(today)) / 86_400_000);
  if (days === 0) return 'hoje';
  if (days === 1) return 'amanhã';
  if (days > 1) return `em ${days} dias`;
  return days === -1 ? 'atrasada há 1 dia' : `atrasada há ${-days} dias`;
}

/** "2026-12-02" → "qua, 02/12" */
export function formatDay(date: string): string {
  const weekday = WEEKDAY_SHORT[new Date(utc(date)).getUTCDay()]!.toLowerCase();
  return `${weekday}, ${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

/** 30 → "30 min", 120 → "2 h", 90 → "1 h 30" */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${String(rest).padStart(2, '0')}` : `${hours} h`;
}

/** 0 = domingo. */
export const weekdayOfDate = (date: string): number => new Date(utc(date)).getUTCDay();

export const addDays =(date: string, n: number): string => new Date(utc(date) + n * 86_400_000).toISOString().slice(0, 10);

export function startOfWeek(date: string, weekStart: WeekStart = 1): string {
  const weekday = new Date(utc(date)).getUTCDay();
  return addDays(date, -((weekday - weekStart + 7) % 7));
}

export function monthGrid(date: string, weekStart: WeekStart = 1): string[][] {
  const first = `${date.slice(0, 8)}01`;
  const month = first.slice(0, 7);
  const weeks: string[][] = [];
  for (let start = startOfWeek(first, weekStart); start.slice(0, 7) <= month; start = addDays(start, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(start, i)));
  }
  return weeks;
}
