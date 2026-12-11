// A única ponte entre os dados do app e o planner. Nenhuma tela chama o planner por conta própria.
import { expandAvailability, plan, subtractWindows, type Block, type PlanInput, type PlanResult } from '@studiplan/planner';
import type { AppData, StoredBlock } from '../data/schema';
import { todayOf } from './clock';
import { addDays } from './dates';
import { doneMinutes } from './tasks';
import { busyOn, freeOn } from './weekGrid';

const MIN_BLOCK = 30;
const MAX_BLOCK = 120;

interface Moment {
  today: string;
  nowMinute: number;
}

const momentOf = (now: Date): Moment => ({ today: todayOf(now), nowMinute: now.getHours() * 60 + now.getMinutes() });

const ended = (b: Block, m: Moment) => b.date < m.today || (b.date === m.today && b.end <= m.nowMinute);
const started = (b: Block, m: Moment) => b.date < m.today || (b.date === m.today && b.start < m.nowMinute);
const openIds = (data: AppData) => new Set(data.tasks.filter((t) => t.status === 'open').map((t) => t.id));

/**
 * Blocos que o replanejamento não toca: o que já aconteceu ou está acontecendo, e o que a pessoa travou.
 * Os travados ficam mesmo com a atividade concluída (reabrir os traz de volta); só remover a atividade os apaga.
 */
function stays(b: StoredBlock, m: Moment): boolean {
  return b.status === 'done' || started(b, m) || b.locked || b.status === 'conflict';
}

const plain = ({ taskId, date, start, end }: StoredBlock): Block => ({ taskId, date, start, end });

export function buildPlanInput(data: AppData, now: Date): PlanInput {
  const m = momentOf(now);
  const { dailyCapMinutes, bufferRatio, horizonDays, marginMinutes } = data.settings;
  const open = openIds(data);
  const done = data.blocks.filter((b) => b.status === 'done' && b.date >= m.today);
  // Feito antes do horário: o esforço já foi descontado, então só ocupa o horário (não pode contar de novo).
  const doneAhead = done.filter((b) => !ended(b, m));
  const locked = data.blocks.filter((b) => {
    if (b.status === 'done') return b.date >= m.today && ended(b, m); // conta para o limite do dia
    if (!open.has(b.taskId)) return false;
    return b.locked || b.status === 'conflict' || (started(b, m) && !ended(b, m));
  });
  const days = expandAvailability({
    from: m.today,
    days: horizonDays,
    rules: data.availabilityRules,
    commitments: data.commitments,
    exceptions: data.availabilityExceptions,
  }).map((day) => ({
    date: day.date,
    windows: subtractWindows(day.windows, doneAhead.filter((b) => b.date === day.date)),
  }));

  return {
    today: m.today,
    nowMinute: m.nowMinute,
    days,
    tasks: data.tasks
      .filter((t) => t.status === 'open')
      .map((t) => ({ task: t, remaining: t.estimatedMinutes - doneMinutes(data, t.id) }))
      .filter(({ remaining }) => remaining > 0)
      .map(({ task, remaining }) => ({
        id: task.id,
        title: task.title,
        dueDate: task.dueDate,
        dueMinute: task.dueMinute,
        priority: task.priority,
        remainingMinutes: remaining,
        minBlock: Math.min(MIN_BLOCK, remaining),
        maxBlock: MAX_BLOCK,
        ...(task.kind === 'assignment' || task.kind === 'seminar' ? { marginMinutes } : {}),
      })),
    locked: locked.map(plain),
    previous: data.blocks
      .filter((b) => b.status === 'planned' && !b.locked && !started(b, m) && open.has(b.taskId))
      // Com a explicação, o planner a mantém no bloco que ficar onde está.
      .map((b) => ({ ...plain(b), explanation: b.explanation, ...(b.noMargin ? { noMargin: true } : {}) })),
    settings: { dailyCapMinutes, bufferRatio, horizonDays, maxBlocksPerTaskPerDay: 2, granularity: 15 },
  };
}

/** O que o planner diz sobre os dados atuais. Não altera nada. */
export const computePlan = (data: AppData, now: Date): PlanResult => plan(buildPlanInput(data, now));

const keyOf = (b: Block) => `${b.taskId}|${b.date}|${b.start}|${b.end}`;

/** Aplica um plano novo: troca só os blocos que podem mudar. */
export function replan(data: AppData, now: Date, newId: () => string): AppData {
  const m = momentOf(now);
  const kept = data.blocks.filter((b) => stays(b, m));
  const replaced = new Map(data.blocks.filter((b) => !stays(b, m)).map((b) => [keyOf(b), b.id]));
  const planned: StoredBlock[] = computePlan(data, now).blocks.map((b) => ({
    id: replaced.get(keyOf(b)) ?? newId(),
    taskId: b.taskId,
    date: b.date,
    start: b.start,
    end: b.end,
    explanation: b.explanation,
    ...(b.noMargin ? { noMargin: true } : {}),
    status: 'planned',
    locked: false,
  }));
  const blocks = [...kept, ...planned].sort(
    (a, b) => a.date.localeCompare(b.date) || a.start - b.start || a.taskId.localeCompare(b.taskId),
  );
  return { ...data, blocks, lastPlannedOn: m.today };
}

/** Muda só quando muda algo que afeta o plano. Os blocos ficam de fora, senão replanejar chamaria replanejar. */
export function planSignature(data: AppData): string {
  // O começo da semana só muda a tela; o planner trabalha por dia.
  const { weekStart: _, ...settings } = data.settings;
  return JSON.stringify([
    data.tasks.map((t) => [t.id, t.title, t.kind, t.dueDate, t.dueMinute, t.priority, t.estimatedMinutes, t.status]),
    data.commitments,
    data.availabilityRules,
    data.availabilityExceptions,
    settings,
  ]);
}

/** Por que não há lugar até o prazo, olhando só o que a pessoa marcou e os compromissos. */
export function shortageCause(data: AppData, taskId: string, now: Date): string {
  const task = data.tasks.find((t) => t.id === taskId);
  if (!task) return '';
  const { today, nowMinute } = momentOf(now);
  if (task.dueDate < today || (task.dueDate === today && task.dueMinute <= nowMinute)) return 'A atividade está atrasada.';
  let marked = false;
  for (let date = today; date <= task.dueDate; date = addDays(date, 1)) {
    const outside = [
      { start: 0, end: date === today ? nowMinute : 0 },
      { start: date === task.dueDate ? task.dueMinute : 1440, end: 1440 },
    ].filter((w) => w.end > w.start);
    const free = subtractWindows(freeOn(data, date), outside);
    if (free.length === 0) continue;
    marked = true;
    if (subtractWindows(free, busyOn(data, date)).length > 0) {
      return 'Os horários livres até lá não bastam, considerando o limite diário, a folga e as outras atividades.';
    }
  }
  return marked ? 'Seus horários marcados até lá estão ocupados por compromissos.' : 'Você não marcou horários para estudar até lá.';
}

/** O resumo do plano; com uma só atividade afetada, já traz o motivo e dispensa a lista. */
export function shortageText(data: AppData, result: PlanResult, now: Date): { summary: string; lines: PlanResult['deficits'] } {
  const [only, ...rest] = result.deficits;
  if (!only || rest.length > 0) return { summary: result.summary, lines: result.deficits };
  return { summary: `${result.summary} ${shortageCause(data, only.taskId, now)}`, lines: [] };
}
