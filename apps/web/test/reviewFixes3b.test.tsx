// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { emptyData, type AppData, type Task } from '../src/data/schema';
import { todayOf } from '../src/domain/clock';
import { replan } from '../src/domain/planning';
import { LARGE_FILE } from '../src/domain/materials';
import { completeTask, reopenTask } from '../src/domain/tasks';
import type { Session } from '../src/session/session';
import { MemoryFolder } from '../src/storage/folder';
import { App } from '../src/ui/App';
import { CoursesPage } from '../src/ui/CoursesPage';
import { memoryStore } from './helpers';

afterEach(cleanup);

const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const inDays = (n: number) => todayOf(new Date(Date.now() + n * 86_400_000));
const task: Task = {
  id: 't', courseId: null, title: 'Lista', kind: 'assignment', dueDate: inDays(9), dueMinute: 1440, priority: 2,
  estimatedMinutes: 120, status: 'open', createdAt: '2026-11-30T12:00:00.000Z', completedAt: null,
};

describe('concluir e reabrir', () => {
  it('não perde os blocos travados nem os em conflito', () => {
    const base = { taskId: 't', start: 480, end: 540, explanation: 'x' };
    const fixed = [
      { ...base, id: 'l', date: inDays(2), status: 'planned' as const, locked: true },
      { ...base, id: 'c', date: inDays(3), status: 'conflict' as const, locked: false },
    ];
    const data: AppData = { ...emptyData(), tasks: [task], blocks: fixed };
    const completed = replan(completeTask(data, 't', new Date()), new Date(), () => crypto.randomUUID());
    expect(completed.blocks).toEqual(fixed);
    const reopened = replan(reopenTask(completed, 't'), new Date(), () => crypto.randomUUID());
    for (const b of fixed) expect(reopened.blocks).toContainEqual(b);
  });
});

describe('cópia de arquivo grande', () => {
  it('não dá para confirmar enquanto outro arquivo ainda está sendo copiado', async () => {
    const course = { id: 'c', periodId: null, name: 'Física', color: '#5b3cc4', professor: '', materials: [], archivedAt: null };
    const store = memoryStore({ courses: [course] });
    const folder = store.folder as MemoryFolder;
    let release = () => {};
    const write = folder.writeFile.bind(folder);
    folder.writeFile = async (path, content) => {
      await new Promise<void>((done) => (release = done));
      await write(path, content);
    };
    render(<CoursesPage store={store} />);
    await click('Materiais de Física (0)');
    const big = new File(['x'], 'aula.mp4');
    Object.defineProperty(big, 'size', { value: LARGE_FILE + 1 });
    await userEvent.upload(screen.getByLabelText('Anexar arquivo'), [new File(['a'], 'a.pdf'), big]);
    const confirm = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Copiar mesmo assim' });
    expect(confirm().disabled).toBe(true);
    release();
    await waitFor(() => expect(confirm().disabled).toBe(false));
  });
});

describe('boas-vindas sem horários marcados', () => {
  it('diz para voltar um passo, não para abrir Configurações', async () => {
    const store = memoryStore();
    const state = { kind: 'ready' as const, store, folderName: 'x' };
    render(<App session={{ state, subscribe: () => () => {} } as unknown as Session} />);
    for (let step = 2; step <= 4; step++) await click('Pular');
    store.update((d) => ({ ...d, tasks: [task] }));
    await waitFor(() => expect(document.body.textContent).toContain('Volte ao passo anterior para marcar.'));
    expect(document.body.textContent).not.toContain('Marque em Configurações.');
  });
});
