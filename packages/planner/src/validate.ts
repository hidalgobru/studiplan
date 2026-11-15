import { compareDates } from './time';
import type { Issue, PlanInput, PlanTask } from './types';

/** Filtra tarefas inválidas sem lançar e sem mutar a entrada. */
export function validateInput(input: PlanInput): { tasks: PlanTask[]; issues: Issue[] } {
  const tasks: PlanTask[] = [];
  const issues: Issue[] = [];
  const seen = new Set<string>();

  for (const t of input.tasks) {
    if (seen.has(t.id)) {
      issues.push({ code: 'duplicate-id', taskId: t.id, message: `Há mais de uma atividade com o id "${t.id}"; só a primeira foi usada.` });
      continue;
    }
    seen.add(t.id);

    if (!Number.isInteger(t.remainingMinutes) || t.remainingMinutes < 0) {
      issues.push({ code: 'invalid-effort', taskId: t.id, message: `O esforço de "${t.title}" é inválido e a atividade foi ignorada.` });
      continue;
    }
    if (t.remainingMinutes === 0) continue; // concluída: sem ruído

    if (!(t.minBlock > 0) || t.minBlock > t.maxBlock) {
      issues.push({ code: 'invalid-block-size', taskId: t.id, message: `O tamanho de bloco de "${t.title}" é inválido e a atividade foi ignorada.` });
      continue;
    }
    if (compareDates(t.dueDate, input.today) < 0) {
      issues.push({ code: 'overdue', taskId: t.id, message: `"${t.title}" está atrasada; será planejada a partir de hoje.` });
    }
    tasks.push(t);
  }
  return { tasks, issues };
}
