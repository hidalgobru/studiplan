// Compromissos fixos (estágio, academia, consulta…). As aulas ficam em courses.ts.
import type { AppData, StoredCommitment } from '../data/schema';
import { formatClock, parseEnd, parseStart, validateTimes, weekOrder, WEEKDAY_SHORT, type WeekStart } from './clock';

/** Como vem do formulário: texto vazio nos campos não usados. */
export interface CommitmentInput {
  title: string;
  repeat: 'weekly' | 'once';
  weekdays: number[];
  date: string;
  until: string;
  start: string; // "HH:MM"
  end: string;
}

export type CommitmentErrors = Partial<Record<'title' | 'weekdays' | 'date' | 'until' | 'start' | 'end', string>>;

export function validateCommitment(input: CommitmentInput, today: string): CommitmentErrors {
  const errors: CommitmentErrors = validateTimes(input.start, input.end);
  if (!input.title.trim()) errors.title = 'Dê um nome ao compromisso.';
  if (input.repeat === 'weekly') {
    if (input.weekdays.length === 0) errors.weekdays = 'Marque ao menos um dia.';
    if (input.until && input.until < today) errors.until = 'A data final já passou.';
  } else if (!input.date) {
    errors.date = 'Informe a data.';
  }
  return errors;
}

/** Só chame depois de validateCommitment não apontar erros. */
export function saveCommitment(data: AppData, input: CommitmentInput, id: string | null, newId: () => string): AppData {
  // Campo não usado fica de fora do JSON (nunca "").
  const when =
    input.repeat === 'weekly'
      ? { weekdays: [...input.weekdays].sort(), ...(input.until ? { until: input.until } : {}) }
      : { date: input.date };
  const commitment: StoredCommitment = {
    id: id ?? newId(),
    title: input.title.trim(),
    kind: 'other',
    start: parseStart(input.start)!,
    end: parseEnd(input.end)!,
    ...when,
  };
  const exists = data.commitments.some((c) => c.id === commitment.id);
  return {
    ...data,
    commitments: exists
      ? data.commitments.map((c) => (c.id === commitment.id ? commitment : c))
      : [...data.commitments, commitment],
  };
}

export function removeCommitment(data: AppData, id: string): AppData {
  return { ...data, commitments: data.commitments.filter((c) => c.id !== id) };
}

export function otherCommitments(data: AppData): StoredCommitment[] {
  return data.commitments.filter((c) => c.kind === 'other').sort((a, b) => a.title.localeCompare(b.title, 'pt-BR'));
}

/** "Seg, Qua" na ordem em que a tela mostra a semana. */
export const describeWeekdays = (weekdays: number[], weekStart: WeekStart = 1): string =>
  weekOrder(weekStart).filter((d) => weekdays.includes(d))
    .map((d) => WEEKDAY_SHORT[d])
    .join(', ');

export function describeCommitment(c: StoredCommitment, weekStart: WeekStart = 1): string {
  const time = `${formatClock(c.start)}–${formatClock(c.end)}`;
  const [year, month, day] = (c.date ?? c.until ?? '').split('-');
  if (!c.weekdays?.length) return `${day}/${month}/${year} · ${time}`;
  const until = c.until ? ` · até ${day}/${month}` : '';
  return `${describeWeekdays(c.weekdays, weekStart)} · ${time}${until}`;
}
