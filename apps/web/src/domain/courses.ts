// Matérias e seus horários de aula. Funções puras: recebem os dados e devolvem os dados novos.
import type { AppData, Course, StoredCommitment } from '../data/schema';
import { currentPeriod, periodLimits } from './period';

export interface ClassTime {
  weekdays: number[];
  start: number;
  end: number;
}

export interface CourseInput {
  name: string;
  professor: string;
  color: string;
  classes: ClassTime[];
}

export const COURSE_COLORS: readonly string[] = ['#5b3cc4', '#1f5fc9', '#b45309', '#0f766e', '#be185d', '#4d7c0f'];

const key = (name: string) => name.trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');

export function activeCourses(data: AppData): Course[] {
  return data.courses.filter((c) => !c.archivedAt).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
}

export function classTimesOf(data: AppData, courseId: string): ClassTime[] {
  return data.commitments
    .filter((c) => c.kind === 'class' && c.courseId === courseId)
    .map((c) => ({ weekdays: c.weekdays ?? [], start: c.start, end: c.end }));
}

export function validateCourse(data: AppData, input: CourseInput, courseId: string | null): { name?: string } {
  if (!input.name.trim()) return { name: 'Dê um nome à matéria.' };
  const repeated = activeCourses(data).some((c) => c.id !== courseId && key(c.name) === key(input.name));
  return repeated ? { name: 'Já existe uma matéria com esse nome.' } : {};
}

export function saveCourse(data: AppData, input: CourseInput, courseId: string | null, newId: () => string): AppData {
  const existing = data.courses.find((c) => c.id === courseId);
  const course: Course = {
    ...(existing ?? { id: newId(), periodId: currentPeriod(data)?.id ?? null, materials: [], archivedAt: null }),
    name: input.name.trim(),
    professor: input.professor.trim(),
    color: input.color,
  };
  const classes: StoredCommitment[] = input.classes.map((time) => ({
    id: newId(),
    title: course.name,
    kind: 'class',
    courseId: course.id,
    weekdays: [...time.weekdays].sort(),
    start: time.start,
    end: time.end,
    ...periodLimits(currentPeriod(data)),
  }));
  return {
    ...data,
    courses: existing ? data.courses.map((c) => (c.id === course.id ? course : c)) : [...data.courses, course],
    commitments: [...data.commitments.filter((c) => c.courseId !== course.id), ...classes],
  };
}

/** Com atividades ou materiais, a matéria é arquivada (o histórico e as referências continuam fazendo sentido). */
export function removeCourse(data: AppData, courseId: string, now: Date): AppData {
  const used =
    data.tasks.some((t) => t.courseId === courseId) || data.courses.some((c) => c.id === courseId && c.materials.length > 0);
  return {
    ...data,
    courses: used
      ? data.courses.map((c) => (c.id === courseId ? { ...c, archivedAt: now.toISOString() } : c))
      : data.courses.filter((c) => c.id !== courseId),
    commitments: data.commitments.filter((c) => c.courseId !== courseId),
  };
}
