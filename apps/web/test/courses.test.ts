// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { emptyData, parseData, serializeData, type AppData, type Task } from '../src/data/schema';
import { activeCourses, classTimesOf, COURSE_COLORS, removeCourse, saveCourse, validateCourse, type CourseInput } from '../src/domain/courses';
import { currentPeriod, savePeriod } from '../src/domain/period';

const ids = () => {
  let n = 0;
  return () => `id${++n}`;
};
const valid = (data: AppData) => expect(parseData(serializeData(data)).kind).toBe('ok');
const calculo: CourseInput = { name: ' Cálculo ', professor: ' Ana ', color: COURSE_COLORS[0]!, classes: [{ weekdays: [1, 3], start: 480, end: 600 }] };
const term = { name: '2026.2', startDate: '2026-08-03', endDate: '2026-12-18' };
const task = (courseId: string): Task => ({
  id: 't', courseId, title: 'Lista', kind: 'assignment', dueDate: '2026-12-01', dueMinute: 1440, priority: 2,
  estimatedMinutes: 60, status: 'open', createdAt: '2026-11-30T12:00:00.000Z', completedAt: null,
});

describe('período', () => {
  it('o período em uso é o de início mais recente', () => {
    const data = { ...emptyData(), periods: [{ id: 'b', ...term }, { id: 'a', name: '2026.1', startDate: '2026-02-02', endDate: '2026-07-01' }] };
    expect(currentPeriod(data)?.id).toBe('b');
    expect(currentPeriod(emptyData())).toBeUndefined();
  });
  it('salvar cria e depois edita o mesmo, levando as aulas junto', () => {
    const newId = ids();
    let data = saveCourse(emptyData(), calculo, null, newId);
    data = savePeriod(data, term, newId);
    const id = currentPeriod(data)!.id;
    expect(data.commitments[0]).toMatchObject({ from: '2026-08-03', until: '2026-12-18' });
    expect(data.courses[0]!.periodId).toBe(id);
    data = savePeriod(data, { ...term, name: ' Segundo ', endDate: '2026-12-22' }, newId);
    expect(data.periods).toEqual([{ id, name: 'Segundo', startDate: '2026-08-03', endDate: '2026-12-22' }]);
    expect(data.commitments[0]).toMatchObject({ from: '2026-08-03', until: '2026-12-22' });
    valid(data);
  });
});

describe('matérias', () => {
  it('cria a matéria com as aulas; sem período, sem validade', () => {
    const data = saveCourse(emptyData(), calculo, null, ids());
    expect(data.courses[0]).toMatchObject({ name: 'Cálculo', professor: 'Ana', periodId: null, materials: [], archivedAt: null });
    expect(data.commitments).toEqual([
      { id: expect.any(String), title: 'Cálculo', kind: 'class', courseId: data.courses[0]!.id, weekdays: [1, 3], start: 480, end: 600 },
    ]);
    expect(classTimesOf(data, data.courses[0]!.id)).toEqual(calculo.classes);
    valid(data);
  });
  it('editar troca as aulas e o título, mantendo os materiais', () => {
    const newId = ids();
    let data = saveCourse(emptyData(), calculo, null, newId);
    const id = data.courses[0]!.id;
    const materials = [{ kind: 'link' as const, id: 'm', title: 'Livro', url: 'https://exemplo.org' }];
    data = { ...data, courses: [{ ...data.courses[0]!, materials }] };
    data = saveCourse(data, { ...calculo, name: 'Cálculo II', classes: [{ weekdays: [5], start: 600, end: 700 }] }, id, newId);
    expect(data.courses).toHaveLength(1);
    expect(data.courses[0]).toMatchObject({ id, name: 'Cálculo II', materials });
    expect(data.commitments).toEqual([expect.objectContaining({ title: 'Cálculo II', weekdays: [5] })]);
    valid(data);
  });
  it('remover sem atividades apaga matéria e aulas', () => {
    const data = saveCourse(emptyData(), calculo, null, ids());
    const after = removeCourse(data, data.courses[0]!.id, new Date());
    expect(after.courses).toEqual([]);
    expect(after.commitments).toEqual([]);
  });
  it('remover com atividades arquiva', () => {
    let data = saveCourse(emptyData(), calculo, null, ids());
    const id = data.courses[0]!.id;
    data = removeCourse({ ...data, tasks: [task(id)] }, id, new Date('2026-11-30T12:00:00.000Z'));
    expect(data.courses[0]!.archivedAt).toBe('2026-11-30T12:00:00.000Z');
    expect(data.commitments).toEqual([]);
    expect(activeCourses(data)).toEqual([]);
    valid(data);
  });
  it('lista as ativas por nome', () => {
    const newId = ids();
    let data = saveCourse(emptyData(), { ...calculo, name: 'Física' }, null, newId);
    data = saveCourse(data, { ...calculo, name: 'Álgebra' }, null, newId);
    expect(activeCourses(data).map((c) => c.name)).toEqual(['Álgebra', 'Física']);
  });
  it('valida o nome', () => {
    const data = saveCourse(emptyData(), calculo, null, ids());
    expect(validateCourse(data, { ...calculo, name: '  ' }, null)).toEqual({ name: 'Dê um nome à matéria.' });
    expect(validateCourse(data, { ...calculo, name: 'CÁLCULO' }, null)).toEqual({ name: 'Já existe uma matéria com esse nome.' });
    expect(validateCourse(data, calculo, data.courses[0]!.id)).toEqual({});
  });
});
