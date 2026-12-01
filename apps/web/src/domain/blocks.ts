import { commitmentsOn, relocateBlocks, type Block } from '@studiplan/planner';
import type { AppData, StoredBlock } from '../data/schema';
import { todayOf } from './clock';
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
  if (data.blocks.find((b) => b.id === blockId)?.status !== 'done') return data;
  return {
    ...setStatus(data, blockId, 'planned'),
    executionLogs: data.executionLogs.map((l) => (l.blockId === blockId && !l.undoneAt ? { ...l, undoneAt: now.toISOString() } : l)),
  };
}

export const leavePending = (data: AppData, blockId: string): AppData => setStatus(data, blockId, 'conflict');

export function releaseBlock(data: AppData, blockId: string, now: Date, newId: () => string): AppData {
  return replan({ ...data, blocks: data.blocks.filter((b) => b.id !== blockId) }, now, newId);
}

export type CouldNotDo = { kind: 'moved'; data: AppData; to: StoredBlock } | { kind: 'no-room' };

const plain = ({ taskId, date, start, end }: StoredBlock): Block => ({ taskId, date, start, end });
const same = (a: Block, b: Block) => a.taskId === b.taskId && a.date === b.date && a.start === b.start && a.end === b.end;

const replaceBlock = (data: AppData, block: StoredBlock): AppData => ({
  ...data,
  blocks: data.blocks.map((b) => (b.id === block.id ? block : b)),
});

export function couldNotDo(data: AppData, blockId: string, now: Date): CouldNotDo {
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
  return { kind: 'moved', data: replaceBlock(data, moved), to: moved };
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
  const today = todayOf(now);
  if (date < today || (date === today && start < minuteOf(now))) return { error: 'Escolha um horário que ainda não passou.' };
  if (end > 1440) return { error: 'O bloco precisa terminar no mesmo dia.' };
  const overlaps = (s: number, e: number) => s < end && start < e;
  const fixed = commitmentsOn(date, data.commitments).find((c) => overlaps(c.start, c.end));
  if (fixed) return { error: `Esse horário bate com ${fixed.title}.` };
  const other = data.blocks.find((b) => b.id !== blockId && b.date === date && overlaps(b.start, b.end));
  if (other) return { error: `Esse horário bate com ${data.tasks.find((t) => t.id === other.taskId)?.title ?? 'outro bloco'}.` };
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
