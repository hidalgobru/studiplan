// Horários como o app os guarda (minutos desde 00:00) e como a pessoa os digita ("HH:MM").

/** 0 = a semana começa no domingo; 1 = na segunda (padrão). */
export type WeekStart = 0 | 1;
/** Os dias (0 = domingo) na ordem em que a tela mostra a semana. */
export const weekOrder = (weekStart: WeekStart = 1): number[] => Array.from({ length: 7 }, (_, i) => (i + weekStart) % 7);
export const WEEKDAY_SHORT: readonly string[] = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']; // índice 0 = domingo
export const WEEKDAY_LONG: readonly string[] = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];

export function parseStart(text: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(text);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

/** Como fim, "00:00" é o fim do dia. */
export function parseEnd(text: string): number | null {
  const minutes = parseStart(text);
  return minutes === 0 ? 1440 : minutes;
}

export function formatClock(minutes: number): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(minutes / 60) % 24)}:${two(minutes % 60)}`;
}

/** Mensagens para um par de campos de horário. Nada atravessa a meia-noite. */
export function validateTimes(start: string, end: string): { start?: string; end?: string } {
  const errors: { start?: string; end?: string } = {};
  const from = parseStart(start);
  const to = parseEnd(end);
  if (from === null) errors.start = 'Informe o início.';
  if (to === null) errors.end = 'Informe o fim.';
  else if (from !== null && to <= from) errors.end = 'O fim precisa ser depois do início.';
  return errors;
}

/** A data local (não a de UTC) no formato YYYY-MM-DD. */
export function todayOf(now: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}
