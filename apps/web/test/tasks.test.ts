// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { emptyData, parseData, serializeData, type AppData, type StoredBlock } from '../src/data/schema';
import {
  completeTask,
  defaultPriority,
  doneMinutes,
  KIND_LABEL,
  removeTask,
  reopenTask,
  saveTask,
  SUGGESTED_HOURS,
  validateTask,
  type TaskInput,
} from '../src/domain/tasks';

const now = new Date(2026, 11, 1, 10, 0);
const ids = () => {
  let n = 0;
  return () => `id${++n}`;
};
const valid = (data: AppData) => expect(parseData(serializeData(data)).kind).toBe('ok');
const input = (extra: Partial<TaskInput> = {}): TaskInput => ({
  kind: 'assignment',
  title: ' Lista 1 ',
  courseId: null,
  dueDate: '2026-12-10',
  dueTime: '',
  estimateHours: '4',
  priority: 2,
  ...extra,
});
const block = (id: string, status: StoredBlock['status'], taskId: string): StoredBlock => ({
  id, taskId, date: '2026-12-02', start: 480, end: 570, explanation: 'x', status, locked: false,
});

describe('regras de atividades', () => {
  it('rótulos, estimativas sugeridas e prioridade padrão', () => {
    expect(KIND_LABEL).toEqual({ assignment: 'Trabalho', exam: 'Prova', seminar: 'Seminário', other: 'Outro' });
    expect(SUGGESTED_HOURS).toEqual({ assignment: 4, exam: 6, seminar: 3, other: 2 });
    expect(['assignment', 'exam', 'seminar', 'other'].map((k) => defaultPriority(k as TaskInput['kind']))).toEqual([2, 3, 2, 2]);
  });
  it('campos obrigatórios', () => {
    expect(validateTask(input(), now, false)).toEqual({});
    expect(validateTask(input({ title: '  ' }), now, false).title).toBe('Dê um título à atividade.');
    expect(validateTask(input({ dueDate: '' }), now, false).dueDate).toBe('Informe o prazo.');
    expect(validateTask(input({ kind: 'exam' }), now, false).dueTime).toBe('Informe a hora da prova.');
  });
  it('prazo passado só é recusado em atividade nova', () => {
    for (const late of [input({ dueDate: '2026-11-30' }), input({ dueDate: '2026-12-01', dueTime: '10:00' })]) {
      expect(validateTask(late, now, false).dueDate).toBe('O prazo já passou.');
      expect(validateTask(late, now, true)).toEqual({});
    }
    expect(validateTask(input({ dueDate: '2026-12-01' }), now, false)).toEqual({});
  });
  it.each(['', '0', '1000', 'abc', '-2'])('estimativa "%s" é recusada', (estimateHours) => {
    expect(validateTask(input({ estimateHours }), now, false).estimateHours).toBe('Informe quantas horas, entre 0,25 e 999.');
  });
  it('salvar converte hora e horas', () => {
    const { data, id } = saveTask(emptyData(), input({ estimateHours: '1,5' }), null, now, ids());
    expect(data.tasks).toEqual([
      {
        id, courseId: null, title: 'Lista 1', kind: 'assignment', dueDate: '2026-12-10', dueMinute: 1440,
        priority: 2, estimatedMinutes: 90, status: 'open', createdAt: now.toISOString(), completedAt: null,
      },
    ]);
    const timed = saveTask(emptyData(), input({ dueTime: '14:00', estimateHours: '1.5' }), null, now, ids()).data.tasks[0]!;
    expect([timed.dueMinute, timed.estimatedMinutes]).toEqual([840, 90]);
    valid(data);
  });
  it('a estimativa é arredondada para a grade de 15 minutos', () => {
    expect(saveTask(emptyData(), input({ estimateHours: '1,1' }), null, now, ids()).data.tasks[0]!.estimatedMinutes).toBe(75);
  });
  it('a revisão da estimativa só entra quando ela muda', () => {
    const newId = ids();
    const first = saveTask(emptyData(), input(), null, now, newId);
    expect(first.data.estimateRevisions.map((r) => r.minutes)).toEqual([240]);
    const renamed = saveTask(first.data, input({ title: 'Outra' }), first.id, now, newId);
    expect(renamed.id).toBe(first.id);
    expect(renamed.data.tasks).toHaveLength(1);
    expect(renamed.data.estimateRevisions).toHaveLength(1);
    const bigger = saveTask(renamed.data, input({ estimateHours: '6' }), first.id, now, newId);
    expect(bigger.data.estimateRevisions.map((r) => r.minutes)).toEqual([240, 360]);
    valid(bigger.data);
  });
  it('concluir grava a hora e reabrir limpa', () => {
    const { data, id } = saveTask(emptyData(), input(), null, now, ids());
    const completed = completeTask(data, id, now);
    expect(completed.tasks[0]).toMatchObject({ status: 'completed', completedAt: now.toISOString() });
    expect(reopenTask(completed, id).tasks[0]).toMatchObject({ status: 'open', completedAt: null });
    valid(completed);
  });
  it('remover sem tempo estudado apaga tudo', () => {
    const saved = saveTask(emptyData(), input(), null, now, ids());
    const data = removeTask({ ...saved.data, blocks: [block('b', 'planned', saved.id)] }, saved.id);
    expect([data.tasks, data.blocks, data.estimateRevisions]).toEqual([[], [], []]);
    valid(data);
  });
  it('remover com tempo estudado descarta e guarda o histórico', () => {
    const saved = saveTask(emptyData(), input(), null, now, ids());
    const withBlocks = { ...saved.data, blocks: [block('a', 'done', saved.id), block('b', 'planned', saved.id), block('c', 'conflict', saved.id)] };
    expect(doneMinutes(withBlocks, saved.id)).toBe(90);
    const data = removeTask(withBlocks, saved.id);
    expect(data.tasks[0]!.status).toBe('dropped');
    expect(data.blocks.map((b) => b.id)).toEqual(['a']);
    expect(data.estimateRevisions).toHaveLength(1);
    valid(data);
  });
});
