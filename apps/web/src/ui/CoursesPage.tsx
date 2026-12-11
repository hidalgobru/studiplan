import { useState } from 'react';
import { weekStartOf } from '../data/schema';
import { formatClock } from '../domain/clock';
import { describeWeekdays } from '../domain/commitments';
import { activeCourses, classTimesOf, removeCourse, saveCourse, type CourseInput } from '../domain/courses';
import type { DataStore } from '../storage/dataStore';
import { CourseForm } from './CourseForm';
import { ConfirmRemove } from './fields';
import { MaterialsPanel } from './MaterialsPanel';
import { useData } from './useData';

export function CoursesPage({ store, onFormOpen }: { store: DataStore; onFormOpen?(open: boolean): void }) {
  const data = useData(store);
  // null = formulário fechado; { id: null } = matéria nova
  const [editing, setEditingState] = useState<{ id: string | null } | null>(null);
  const setEditing = (next: { id: string | null } | null) => {
    setEditingState(next);
    onFormOpen?.(next !== null);
  };
  const courses = activeCourses(data);
  /** Matéria com o painel de materiais aberto. */
  const [materialsOf, setMaterialsState] = useState<string | null>(null);
  const setMaterials = (next: string | null) => {
    setMaterialsState(next);
    onFormOpen?.(next !== null);
  };

  if (editing) {
    return (
      <CourseForm
        data={data}
        courseId={editing.id}
        onCancel={() => setEditing(null)}
        onSave={(input: CourseInput) => {
          store.update((d) => saveCourse(d, input, editing.id, () => crypto.randomUUID()));
          setEditing(null);
        }}
      />
    );
  }

  if (materialsOf) return <MaterialsPanel store={store} courseId={materialsOf} onClose={() => setMaterials(null)} />;

  return (
    <>
      <button type="button" className="button" onClick={() => setEditing({ id: null })}>
        + Nova matéria
      </button>
      {courses.length === 0 && (
        <p>
          Nenhuma matéria ainda. Cadastre suas matérias e os horários das aulas, para o plano não marcar estudo em cima
          delas.
        </p>
      )}
      <ul className="list">
        {courses.map((course) => (
          <li key={course.id} className="card">
            <div>
              <span className="dot" style={{ background: course.color }} aria-hidden="true" />
              <strong>{course.name}</strong>
              {course.professor && <span className="muted"> · {course.professor}</span>}
              <div className="muted">
                {classTimesOf(data, course.id)
                  .map((t) => `${describeWeekdays(t.weekdays, weekStartOf(data))} ${formatClock(t.start)}–${formatClock(t.end)}`)
                  .join('; ') || 'Sem horário de aula'}
              </div>
            </div>
            <div className="actions">
              <button
                type="button"
                className="button secondary"
                aria-label={`Materiais de ${course.name} (${course.materials.length})`}
                onClick={() => setMaterials(course.id)}
              >
                Materiais ({course.materials.length})
              </button>
              <button
                type="button"
                className="button secondary"
                aria-label={`Editar ${course.name}`}
                onClick={() => setEditing({ id: course.id })}
              >
                Editar
              </button>
              <ConfirmRemove what={course.name} onConfirm={() => store.update((d) => removeCourse(d, course.id, new Date()))} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
