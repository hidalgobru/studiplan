import type { AppData, StoredBlock } from '../data/schema';
import { todayOf } from './clock';
import { replan } from './planning';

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
