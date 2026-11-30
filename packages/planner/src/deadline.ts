import { addDays, isValidDate } from './time';
import type { Block, DateStr, Minutes, PlanTask, PlannedBlock } from './types';

/** Maior folga aceita (um ano). */
export const MAX_MARGIN: Minutes = 366 * 1440;

export const MARGIN_NOTE = ' Ficou sem a folga de segurança antes do prazo.';

/** Prazo recuado pela folga. `minute` do resultado fica em (0, 1440]. */
export function shiftDeadline(date: DateStr, minute: Minutes, marginMinutes: Minutes): { date: DateStr; minute: Minutes } {
  if (!isValidDate(date) || !Number.isFinite(minute) || !Number.isFinite(marginMinutes)) return { date, minute };
  const total = minute - Math.min(marginMinutes, MAX_MARGIN);
  const daysBack = total <= 0 ? Math.floor(-total / 1440) + 1 : 0;
  return { date: daysBack ? addDays(date, -daysBack) : date, minute: total + daysBack * 1440 };
}

/** O bloco termina depois do prazo com folga? (Não considera atraso: quem chama decide.) */
export function isWithinMargin(block: Block, task: PlanTask): boolean {
  if (!block || !task || !isValidDate(task.dueDate)) return false;
  const margin = task.marginMinutes ?? 0;
  if (margin <= 0) return false;
  const soft = shiftDeadline(task.dueDate, task.dueMinute, margin);
  return block.date > soft.date || (block.date === soft.date && block.end > soft.minute);
}

/** Ajusta a marca e a frase de "sem folga" de um bloco. */
export function markMargin(block: PlannedBlock, noMargin: boolean): PlannedBlock {
  const { noMargin: _previous, ...rest } = block;
  const explanation = rest.explanation.replace(MARGIN_NOTE, '');
  return noMargin ? { ...rest, explanation: explanation + MARGIN_NOTE, noMargin: true } : { ...rest, explanation };
}
