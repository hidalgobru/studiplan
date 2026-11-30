import { isOverdue } from './capacity';
import { MAX_MARGIN } from './deadline';
import { isValidDate } from './time';
import type { Issue, PlanInput, PlanTask } from './types';

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;

/**
 * Valida atividade por atividade, sem lançar e sem mutar a entrada. Atividade inválida é ignorada com
 * `issue`; campos opcionais ou de apresentação inválidos recebem um padrão seguro.
 */
export function validateInput(input: PlanInput): { tasks: PlanTask[]; issues: Issue[] } {
  const tasks: PlanTask[] = [];
  const issues: Issue[] = [];
  const seen = new Set<string>();
  const ctx = { today: input.today, nowMinute: input.nowMinute, granularity: input.settings.granularity };

  for (const raw of Array.isArray(input.tasks) ? (input.tasks as unknown[]) : []) {
    if (!isObj(raw) || typeof raw.id !== 'string' || raw.id === '') {
      issues.push({ code: 'invalid-input', message: 'Uma atividade sem identificador válido foi ignorada.' });
      continue;
    }
    const t = raw as unknown as PlanTask;
    const title = typeof t.title === 'string' && t.title !== '' ? t.title : t.id;

    if (seen.has(t.id)) {
      issues.push({ code: 'duplicate-id', taskId: t.id, message: `Há mais de uma atividade com o id "${t.id}"; só a primeira foi usada.` });
      continue;
    }
    seen.add(t.id);

    if (typeof t.remainingMinutes !== 'number' || !Number.isInteger(t.remainingMinutes) || t.remainingMinutes < 0) {
      issues.push({ code: 'invalid-effort', taskId: t.id, message: `O esforço de "${title}" é inválido e a atividade foi ignorada.` });
      continue;
    }
    if (t.remainingMinutes === 0) continue; // concluída: sem ruído

    if (!Number.isFinite(t.minBlock) || !Number.isFinite(t.maxBlock) || !(t.minBlock > 0) || t.minBlock > t.maxBlock) {
      issues.push({ code: 'invalid-block-size', taskId: t.id, message: `O tamanho de bloco de "${title}" é inválido e a atividade foi ignorada.` });
      continue;
    }
    if (!isValidDate(t.dueDate)) {
      issues.push({ code: 'invalid-input', taskId: t.id, message: `O prazo de "${title}" não é uma data válida (AAAA-MM-DD) e a atividade foi ignorada.` });
      continue;
    }

    let notBefore = t.notBefore;
    if (notBefore !== undefined && !isValidDate(notBefore)) {
      issues.push({ code: 'invalid-input', taskId: t.id, message: `A data inicial de "${title}" é inválida e foi ignorada.` });
      notBefore = undefined;
    }
    const task: PlanTask = {
      ...t,
      title,
      dueMinute: Number.isFinite(t.dueMinute) ? Math.min(1440, Math.max(0, t.dueMinute)) : 1440,
      priority: t.priority === 1 || t.priority === 2 || t.priority === 3 ? t.priority : 2,
    };
    if (t.marginMinutes !== undefined) {
      task.marginMinutes = Number.isFinite(t.marginMinutes) && t.marginMinutes > 0 ? Math.min(t.marginMinutes, MAX_MARGIN) : 0;
    }
    if (notBefore === undefined) delete task.notBefore;
    else task.notBefore = notBefore;

    if (isOverdue(task, ctx)) {
      issues.push({ code: 'overdue', taskId: t.id, message: `"${title}" está atrasada; será planejada a partir de hoje.` });
    }
    tasks.push(task);
  }
  return { tasks, issues };
}
