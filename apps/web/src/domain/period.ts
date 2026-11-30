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
