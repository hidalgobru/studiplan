import { commitmentsOn, relocateBlocks, type Block } from '@studiplan/planner';
import type { AppData, StoredBlock } from '../data/schema';
import { todayOf } from './clock';
import { addDays } from './dates';
import { buildPlanInput, replan } from './planning';

const minuteOf = (now: Date) => now.getHours() * 60 + now.getMinutes();

export function hasEnded(b: StoredBlock, now: Date): boolean {
  const today = todayOf(now);
  return b.date < today || (b.date === today && b.end <= minuteOf(now));
}

const byTime = (a: StoredBlock, b: StoredBlock) => a.date.localeCompare(b.date) || a.start - b.start;

/** Blocos que já passaram sem a pessoa dizer se estudou. O app não decide por ela. */
export function pendingBlocks(data: AppData, now: Date): StoredBlock[] {
  const open = new Set(data.tasks.filter((t) => t.status === 'open').map((t) => t.id));
  return data.blocks.filter((b) => b.status === 'planned' && open.has(b.taskId) && hasEnded(b, now)).sort(byTime);
}

const setStatus = (data: AppData, blockId: string, status: StoredBlock['status']): AppData => ({
  ...data,
  blocks: data.blocks.map((b) => (b.id === blockId ? { ...b, status } : b)),
});

export function markDone(data: AppData, blockId: string, now: Date, newId: () => string): AppData {
  const block = data.blocks.find((b) => b.id === blockId);
  if (!block || block.status === 'done') return data;
  const log = {
    id: newId(),
    blockId,
    taskId: block.taskId,
    minutes: block.end - block.start,
    loggedAt: now.toISOString(),
    undoneAt: null,
  };
  return { ...setStatus(data, blockId, 'done'), executionLogs: [...data.executionLogs, log] };
}

export function undoDone(data: AppData, blockId: string, now: Date): AppData {
  const block = data.blocks.find((b) => b.id === blockId);
  if (block?.status !== 'done') return data;
  // Voltando a ser pendência, o replanejamento do dia precisa esperar a resposta de novo.
  const reopensDay = hasEnded(block, now) && data.lastPlannedOn === todayOf(now);
  return {
    ...setStatus(data, blockId, 'planned'),
    ...(reopensDay ? { lastPlannedOn: null } : {}),
    executionLogs: data.executionLogs.map((l) => (l.blockId === blockId && !l.undoneAt ? { ...l, undoneAt: now.toISOString() } : l)),
  };
}

export const leavePending = (data: AppData, blockId: string): AppData => setStatus(data, blockId, 'conflict');

export function releaseBlock(data: AppData, blockId: string, now: Date, newId: () => string): AppData {
  return replanKeepingDay({ ...data, blocks: data.blocks.filter((b) => b.id !== blockId) }, now, newId);
}

/** Sem atividade aberta nem bloco não há o que planejar, e nada precisa ser gravado. */
export const hasPlan = (data: AppData) => data.blocks.length > 0 || data.tasks.some((t) => t.status === 'open');

/** Com pendências, o dia continua marcado como não replanejado, para replanejar quando elas acabarem. */
export function replanKeepingDay(data: AppData, now: Date, newId: () => string): AppData {
  const planned = replan(data, now, newId);
  return pendingBlocks(data, now).length > 0 ? { ...planned, lastPlannedOn: data.lastPlannedOn } : planned;
}

/**
 * O replanejamento do novo dia, que só roda depois das pendências. `keep` é o bloco que a pessoa acabou de
 * mover: ele entra como fixado, senão o planner o colocaria em outro lugar e o aviso "Movido para" mentiria.
 */
export function settleNewDay(data: AppData, now: Date, newId: () => string, keep?: string): AppData {
  if (data.lastPlannedOn === todayOf(now) || !hasPlan(data) || pendingBlocks(data, now).length > 0) return data;
  const original = data.blocks.find((b) => b.id === keep);
  if (!original) return replan(data, now, newId);
  const pinned = { ...data, blocks: data.blocks.map((b) => (b.id === keep ? { ...b, locked: true } : b)) };
  const planned = replan(pinned, now, newId);
  return { ...planned, blocks: planned.blocks.map((b) => (b.id === keep ? { ...b, locked: original.locked } : b)) };
}

export type CouldNotDo = { kind: 'moved'; data: AppData; to: StoredBlock } | { kind: 'no-room' };

const plain = ({ taskId, date, start, end }: StoredBlock): Block => ({ taskId, date, start, end });
const same = (a: Block, b: Block) => a.taskId === b.taskId && a.date === b.date && a.start === b.start && a.end === b.end;

const replaceBlock = (data: AppData, block: StoredBlock): AppData => ({
  ...data,
  blocks: data.blocks.map((b) => (b.id === block.id ? block : b)),
});

export function couldNotDo(data: AppData, blockId: string, now: Date, newId: () => string = () => crypto.randomUUID()): CouldNotDo {
  const block = data.blocks.find((b) => b.id === blockId);
  if (!block) return { kind: 'no-room' };
  const input = buildPlanInput(data, now);
  // Em andamento, o próprio bloco está em `locked`; ele precisa sair de lá para poder ir embora.
  input.locked = input.locked.filter((b) => !same(b, plain(block)));
  const today = todayOf(now);
  const others = data.blocks.filter((b) => b.id !== blockId && b.status !== 'done' && b.date >= today).map(plain);
  const result = relocateBlocks({ input, move: [plain(block)], others });
  const to = result.moved[0]?.to;
  if (!to) return { kind: 'no-room' };
  const { noMargin: _old, ...rest } = block;
  const moved: StoredBlock = {
    ...rest,
    date: to.date,
    start: to.start,
    end: to.end,
    explanation: to.explanation,
    ...(to.noMargin ? { noMargin: true } : {}),
    status: 'planned',
  };
  const settled = settleNewDay(replaceBlock(data, moved), now, newId, blockId);
  return { kind: 'moved', data: settled, to: settled.blocks.find((b) => b.id === blockId)! };
}

/** O horário escolhido a mão precisa ser futuro, caber no dia e não bater com compromisso nem com outro estudo. */
function slotError(data: AppData, ignoreBlock: string | null, date: string, start: number, end: number, now: Date): string | null {
  const today = todayOf(now);
  if (date < today || (date === today && start < minuteOf(now))) return 'Escolha um horário que ainda não passou.';
  if (end > 1440) return 'O bloco precisa terminar no mesmo dia.';
  const overlaps = (s: number, e: number) => s < end && start < e;
  const fixed = commitmentsOn(date, data.commitments).find((c) => overlaps(c.start, c.end));
  if (fixed) return `Esse horário bate com ${fixed.title}.`;
  const other = data.blocks.find((b) => b.id !== ignoreBlock && b.date === date && overlaps(b.start, b.end));
  if (other) return `Esse horário bate com ${data.tasks.find((t) => t.id === other.taskId)?.title ?? 'outro bloco'}.`;
  return null;
}

export function placeManually(
  data: AppData,
  blockId: string,
  date: string,
  start: number,
  now: Date,
): { data: AppData } | { error: string } {
  const block = data.blocks.find((b) => b.id === blockId);
  if (!block) return { error: 'Este bloco não existe mais.' };
  const end = start + block.end - block.start;
  const error = slotError(data, blockId, date, start, end, now);
  if (error) return { error };
  const { noMargin: _old, ...rest } = block;
  return {
    data: replaceBlock(data, {
      ...rest,
      date,
      start,
      end,
      explanation: 'Horário escolhido por você.',
      status: 'planned',
      locked: true,
    }),
  };
}

/** Ponto de partida do formulário: o próximo horário cheio, com `minutes` (até 1 h; sem nada a estudar, 30 min). */
export function suggestSlot(minutes: number, now: Date): { date: string; start: number; end: number } {
  const length = minutes > 0 ? Math.min(minutes, 60) : 30;
  const start = Math.floor(minuteOf(now) / 60) * 60 + 60;
  if (start + length > 1440) return { date: addDays(todayOf(now), 1), start: 480, end: 480 + length };
  return { date: todayOf(now), start, end: start + length };
}

/** Estudo que a pessoa marca para uma atividade: entra fixado, e o plano se ajusta em volta dele. */
export function addStudyBlock(
  data: AppData,
  taskId: string,
  date: string,
  start: number,
  end: number,
  now: Date,
  newId: () => string,
): { data: AppData } | { error: string } {
  if (!data.tasks.some((t) => t.id === taskId && t.status === 'open')) return { error: 'Esta atividade não está aberta.' };
  if (end <= start) return { error: 'O fim precisa ser depois do começo.' };
  const error = slotError(data, null, date, start, end, now);
  if (error) return { error };
  const block: StoredBlock = { id: newId(), taskId, date, start, end, explanation: 'Horário escolhido por você.', status: 'planned', locked: true };
  return { data: { ...data, blocks: [...data.blocks, block] } };
}
