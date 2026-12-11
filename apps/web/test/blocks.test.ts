// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { emptyData, parseData, serializeData, type AppData, type StoredBlock, type Task } from '../src/data/schema';
import { addStudyBlock, couldNotDo, leavePending, markDone, pendingBlocks, placeManually, releaseBlock, suggestSlot, undoDone } from '../src/domain/blocks';
import { replan } from '../src/domain/planning';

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

describe('não consegui', () => {
  const plan = (blocks: StoredBlock[], extra: Partial<AppData> = {}) => data(blocks, { availabilityRules: everyDay, ...extra });
  const moved = (r: ReturnType<typeof couldNotDo>) => {
    if (r.kind !== 'moved') throw new Error('não moveu');
    return r.to;
  };
  it('vai para o próximo horário livre depois do fim, com o mesmo tamanho', () => {
    const r = couldNotDo(plan([block('b', { date: '2026-12-03' })]), 'b', now);
    expect(moved(r)).toMatchObject({ id: 'b', date: '2026-12-03', start: 540, end: 600, status: 'planned', locked: false });
    expect(moved(r).explanation).toContain('próximo horário livre');
    if (r.kind === 'moved') valid(r.data);
  });
  it('não cai sobre compromisso nem sobre outro bloco', () => {
    const r = couldNotDo(
      plan([block('b', { date: '2026-12-03' }), block('c', { date: '2026-12-03', start: 600, end: 660 })], {
        commitments: [{ id: 'k', title: 'Aula', kind: 'class', weekdays: [4], start: 540, end: 600 }],
      }),
      'b',
      now,
    );
    expect(moved(r)).toMatchObject({ date: '2026-12-03', start: 660, end: 720 });
  });
  it('o bloco em andamento também pode sair', () => {
    const r = couldNotDo(plan([block('b', { date: '2026-12-02', start: 570, end: 630 })]), 'b', now);
    expect(moved(r)).toMatchObject({ date: '2026-12-02', start: 630, end: 690 });
  });
  it('a pendência de ontem vai para hoje, depois de agora', () => {
    expect(moved(couldNotDo(plan([block('b')]), 'b', now))).toMatchObject({ date: '2026-12-02', start: 600, end: 660 });
  });
  it('sem lugar antes do prazo, nada muda', () => {
    const d = data([block('b')], {
      tasks: [task({ dueDate: '2026-12-02' })],
      availabilityRules: [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({ weekday, start: 480, end: 600 })),
    });
    expect(couldNotDo(d, 'b', now)).toEqual({ kind: 'no-room' });
  });
});

describe('horário escolhido', () => {
  const d = data([block('b'), block('c', { date: '2026-12-05', start: 600, end: 660 })], {
    availabilityRules: everyDay,
    commitments: [{ id: 'k', title: 'Aula', kind: 'class', weekdays: [4], start: 480, end: 600 }],
  });
  const error = (r: ReturnType<typeof placeManually>) => ('error' in r ? r.error : null);
  it.each([
    ['2026-12-01', 600, 'Escolha um horário que ainda não passou.'],
    ['2026-12-02', 540, 'Escolha um horário que ainda não passou.'],
    ['2026-12-05', 1410, 'O bloco precisa terminar no mesmo dia.'],
    ['2026-12-03', 540, 'Esse horário bate com Aula.'],
    ['2026-12-05', 630, 'Esse horário bate com Lista.'],
  ])('%s às %i é recusado', (date, start, message) => {
    expect(error(placeManually(d, 'b', date, start, now))).toBe(message);
  });
  it('fora dos horários livres é aceito, fica fixado e o replanejamento não mexe', () => {
    const r = placeManually(d, 'b', '2026-12-05', 1200, now);
    if ('error' in r) throw new Error(r.error);
    const placed = r.data.blocks.find((b) => b.id === 'b')!;
    expect(placed).toMatchObject({ date: '2026-12-05', start: 1200, end: 1260, locked: true, status: 'planned' });
    expect(replan(r.data, now, ids()).blocks).toContainEqual(placed);
    valid(r.data);
  });
});

describe('horário escolhido para uma atividade', () => {
  const d = data([block('c', { date: '2026-12-05', start: 600, end: 660 })], {
    availabilityRules: everyDay,
    commitments: [{ id: 'k', title: 'Aula', kind: 'class', weekdays: [4], start: 480, end: 600 }],
  });
  const add = (date: string, start: number, end: number, taskId = 't') => addStudyBlock(d, taskId, date, start, end, now, ids());
  const error = (r: ReturnType<typeof add>) => ('error' in r ? r.error : null);
  it.each([
    ['2026-12-01', 600, 660, 'Escolha um horário que ainda não passou.'],
    ['2026-12-02', 540, 600, 'Escolha um horário que ainda não passou.'],
    ['2026-12-05', 1410, 1470, 'O bloco precisa terminar no mesmo dia.'],
    ['2026-12-05', 900, 900, 'O fim precisa ser depois do começo.'],
    ['2026-12-03', 540, 600, 'Esse horário bate com Aula.'],
    ['2026-12-05', 630, 690, 'Esse horário bate com Lista.'],
  ])('%s das %i às %i é recusado', (date, start, end, message) => {
    expect(error(add(date, start, end))).toBe(message);
  });
  it('atividade que não existe ou já foi entregue é recusada', () => {
    expect(error(add('2026-12-05', 900, 960, 'nada'))).toBe('Esta atividade não está aberta.');
    const closed = { ...d, tasks: [task({ status: 'completed', completedAt: '2026-12-01T12:00:00.000Z' })] };
    expect(error(addStudyBlock(closed, 't', '2026-12-05', 900, 960, now, ids()))).toBe('Esta atividade não está aberta.');
  });
  it('fora dos horários livres é aceito, entra fixado e o replanejamento não mexe', () => {
    const r = add('2026-12-05', 1200, 1260);
    if ('error' in r) throw new Error(r.error);
    expect(r.data.blocks).toHaveLength(2);
    const placed = r.data.blocks.find((b) => b.id === 'n1')!;
    expect(placed).toMatchObject({ taskId: 't', date: '2026-12-05', start: 1200, end: 1260, locked: true, status: 'planned', explanation: 'Horário escolhido por você.' });
    expect(replan(r.data, now, ids()).blocks).toContainEqual(placed);
    valid(r.data);
  });
});

describe('horário sugerido', () => {
  it('é o próximo horário cheio, com o tempo que falta até 1 h', () => {
    expect(suggestSlot(120, now)).toEqual({ date: '2026-12-02', start: 660, end: 720 });
    expect(suggestSlot(30, now)).toEqual({ date: '2026-12-02', start: 660, end: 690 });
    expect(suggestSlot(0, now)).toEqual({ date: '2026-12-02', start: 660, end: 690 });
  });
  it('perto da meia-noite vai para as 8h do dia seguinte', () => {
    expect(suggestSlot(60, new Date(2026, 11, 2, 23, 30))).toEqual({ date: '2026-12-03', start: 480, end: 540 });
  });
});
