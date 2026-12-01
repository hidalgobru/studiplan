// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { emptyData, parseData, serializeData, type AppData, type StoredBlock, type Task } from '../src/data/schema';
import { leavePending, markDone, pendingBlocks, releaseBlock, undoDone } from '../src/domain/blocks';

const now = new Date(2026, 11, 2, 10, 0); // quarta, 10:00
const ids = () => {
  let n = 0;
  return () => `n${++n}`;
};
const task = (extra: Partial<Task> = {}): Task => ({
  id: 't', courseId: null, title: 'Lista', kind: 'assignment', dueDate: '2026-12-10', dueMinute: 1440, priority: 2,
  estimatedMinutes: 120, status: 'open', createdAt: '2026-11-30T12:00:00.000Z', completedAt: null, ...extra,
});
const block = (id: string, extra: Partial<StoredBlock> = {}): StoredBlock => ({
  id, taskId: 't', date: '2026-12-01', start: 480, end: 540, explanation: 'x', status: 'planned', locked: false, ...extra,
});
const everyDay = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: 480, end: 720 }));
const data = (blocks: StoredBlock[], extra: Partial<AppData> = {}): AppData => ({ ...emptyData(), tasks: [task()], blocks, ...extra });
const valid = (d: AppData) => expect(parseData(serializeData(d)).kind).toBe('ok');

describe('feito e desfazer', () => {
  it('feito grava o estado e um registro do tempo', () => {
    const d = markDone(data([block('b')]), 'b', now, ids());
    expect(d.blocks[0]!.status).toBe('done');
    expect(d.executionLogs).toEqual([
      { id: 'n1', blockId: 'b', taskId: 't', minutes: 60, loggedAt: now.toISOString(), undoneAt: null },
    ]);
    valid(d);
  });
  it('feito duas vezes não registra duas vezes', () => {
    const newId = ids();
    const d = markDone(markDone(data([block('b')]), 'b', now, newId), 'b', now, newId);
    expect(d.executionLogs).toHaveLength(1);
  });
  it('desfazer guarda o registro e devolve a pendência', () => {
    const done = markDone(data([block('b')]), 'b', now, ids());
    const undone = undoDone(done, 'b', now);
    expect(undone.blocks[0]!.status).toBe('planned');
    expect(undone.executionLogs[0]!.undoneAt).toBe(now.toISOString());
    expect(pendingBlocks(undone, now).map((b) => b.id)).toEqual(['b']);
    valid(undone);
  });
});

describe('pendências', () => {
  it('só blocos planejados que já terminaram, de atividade aberta, em ordem', () => {
    const d = data(
      [
        block('ontem-tarde', { start: 840, end: 900 }),
        block('ontem'),
        block('feito', { status: 'done' }),
        block('conflito', { status: 'conflict' }),
        block('hoje-cedo', { date: '2026-12-02', start: 480, end: 540 }),
        block('andamento', { date: '2026-12-02', start: 570, end: 630 }),
        block('futuro', { date: '2026-12-03' }),
        block('outra', { taskId: 'x' }),
      ],
      { tasks: [task(), task({ id: 'x', status: 'completed' })] },
    );
    expect(pendingBlocks(d, now).map((b) => b.id)).toEqual(['ontem', 'ontem-tarde', 'hoje-cedo']);
  });
  it('deixar pendente marca o conflito', () => {
    const d = leavePending(data([block('b')]), 'b');
    expect(d.blocks[0]!.status).toBe('conflict');
    valid(d);
  });
  it('liberar apaga o bloco e o tempo volta ao plano', () => {
    const d = releaseBlock(data([block('b', { date: '2026-12-03', status: 'conflict' })], { availabilityRules: everyDay }), 'b', now, ids());
    expect(d.blocks.some((b) => b.id === 'b')).toBe(false);
    expect(d.blocks.reduce((s, b) => s + b.end - b.start, 0)).toBe(120);
    valid(d);
  });
});
