import type { AppData, Period } from '../data/schema';

export interface PeriodInput {
  name: string;
  startDate: string; // YYYY-MM-DD, como vem do <input type="date">
  endDate: string;
}

export type PeriodErrors = Partial<Record<keyof PeriodInput, string>>;

export function validatePeriod({ name, startDate, endDate }: PeriodInput): PeriodErrors {
  const errors: PeriodErrors = {};
  if (!name.trim()) errors.name = 'Dê um nome ao período.';
  if (!startDate) errors.startDate = 'Informe a data de início.';
  if (!endDate) errors.endDate = 'Informe a data de fim.';
  // Datas YYYY-MM-DD podem ser comparadas como texto.
  else if (startDate && endDate <= startDate) errors.endDate = 'O fim precisa ser depois do início.';
  return errors;
}

/** O período em uso: o de início mais recente. */
export function currentPeriod(data: AppData): Period | undefined {
  return [...data.periods].sort((a, b) => b.startDate.localeCompare(a.startDate))[0];
}

/** Validade das aulas: dentro do período; sem período, sempre. */
export function periodLimits(period: Period | undefined): { from?: string; until?: string } {
  return period ? { from: period.startDate, until: period.endDate } : {};
}

/** Edita o período em uso (ou cria o primeiro) e leva as aulas junto. */
export function savePeriod(data: AppData, input: PeriodInput, newId: () => string): AppData {
  const existing = currentPeriod(data);
  const period: Period = { ...input, name: input.name.trim(), id: existing?.id ?? newId() };
  return {
    ...data,
    periods: existing ? data.periods.map((p) => (p.id === period.id ? period : p)) : [...data.periods, period],
    courses: data.courses.map((c) => (c.periodId ? c : { ...c, periodId: period.id })),
    commitments: data.commitments.map((c) => (c.kind === 'class' ? { ...c, ...periodLimits(period) } : c)),
  };
}
