// Atividades: o plano no topo e a lista por prazo.
import { useEffect, useRef, useState } from 'react';
import type { AppData, Task } from '../data/schema';
import { formatClock, todayOf } from '../domain/clock';
import { activeCourses } from '../domain/courses';
import { countdown, formatDay, formatDuration } from '../domain/dates';
import { completeTask, KIND_LABEL, removeTask, reopenTask, saveTask, type TaskInput } from '../domain/tasks';
import type { DataStore } from '../storage/dataStore';
import { ConfirmRemove } from './fields';
import { PlanSummary } from './PlanSummary';
import { StudySlotForm } from './StudySlotForm';
import { TaskForm } from './TaskForm';
import { useData } from './useData';

interface ItemProps {
  data: AppData;
  task: Task;
  store: DataStore;
  onEdit(): void;
}

function TaskItem({ data, task, store, onEdit }: ItemProps) {
  const [choosing, setChoosing] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const opened = useRef(false);
  // O formulário tira o botão da tela; ao fechar, o foco volta para ele em vez de se perder.
  useEffect(() => {
    if (!choosing && opened.current) opener.current?.focus();
    opened.current = choosing;
  }, [choosing]);
  const today = todayOf(new Date());
  const course = data.courses.find((c) => c.id === task.courseId);
  const blocks = data.blocks.filter((b) => b.taskId === task.id && b.status !== 'done' && b.date >= today);
  const verb = task.kind === 'exam' ? 'feita' : 'entregue';
  const time = task.dueMinute < 1440 ? ` às ${formatClock(task.dueMinute)}` : '';

  return (
    <li className="card task">
      <div>
        {/* O tipo vai sempre escrito: a cor é só reforço. */}
        <span className={task.kind === 'exam' ? 'kind exam' : 'kind'}>{KIND_LABEL[task.kind]}</span>
        <h4>{task.title}</h4>
        <div className="muted">
          {course && (
            <>
              <span className="dot" style={{ background: course.color }} aria-hidden="true" />
              {course.name} ·{' '}
            </>
          )}
          {formatDay(task.dueDate)}
          {time}
          {task.status === 'open' && ` · ${countdown(task.dueDate, today)}`} · tempo de estudo {formatDuration(task.estimatedMinutes)}
        </div>
        {task.status === 'open' && (
          <details>
            <summary>Quando estudar</summary>
            {blocks.length === 0 && <p className="muted">Nenhum horário marcado.</p>}
            <ul>
              {blocks.map((b) => (
                <li key={b.id}>
                  {formatDay(b.date)} · {formatClock(b.start)}–{formatClock(b.end)}
                  {b.locked && (
                    <>
                      {' '}
                      <span className="badge">fixado</span>
                    </>
                  )}
                </li>
              ))}
            </ul>
            {choosing ? (
              <StudySlotForm store={store} task={task} onClose={() => setChoosing(false)} />
            ) : (
              <button
                ref={opener}
                type="button"
                className="button secondary"
                aria-label={`Escolher horário para ${task.title}`}
                onClick={() => setChoosing(true)}
              >
                Escolher horário
              </button>
            )}
          </details>
        )}
      </div>
      <div className="actions">
        {task.status === 'open' ? (
          <button
            type="button"
            className="button"
            aria-label={`Marcar ${task.title} como ${verb}`}
            onClick={() => store.update((d) => completeTask(d, task.id, new Date()))}
          >
            Marcar como {verb}
          </button>
        ) : (
          <button
            type="button"
            className="button"
            aria-label={`Reabrir ${task.title}`}
            onClick={() => store.update((d) => reopenTask(d, task.id))}
          >
            Reabrir
          </button>
        )}
        <button type="button" className="button secondary" aria-label={`Editar ${task.title}`} onClick={onEdit}>
          Editar
        </button>
        <ConfirmRemove what={task.title} onConfirm={() => store.update((d) => removeTask(d, task.id))} />
      </div>
    </li>
  );
}

export function TasksPage({ store, startNew, onOpenSettings }: { store: DataStore; startNew?: boolean; onOpenSettings(): void }) {
  const data = useData(store);
  // null = formulário fechado; { id: null } = atividade nova
  const [editing, setEditing] = useState<{ id: string | null } | null>(startNew ? { id: null } : null);
  const [savedId, setSavedId] = useState<string | null>(null);
  const [courseFilter, setCourseFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'open' | 'completed'>('open');

  if (editing) {
    return (
      <TaskForm
        data={data}
        taskId={editing.id}
        onCancel={() => setEditing(null)}
        onSave={(input: TaskInput) => {
          store.update((d) => {
            const saved = saveTask(d, input, editing.id, new Date(), () => crypto.randomUUID());
            setSavedId(saved.id);
            return saved.data;
          });
          setEditing(null);
        }}
      />
    );
  }

  if (savedId) {
    return (
      <>
        <p role="status">Atividade salva.</p>
        <PlanSummary data={data} taskId={savedId} onMarkHours={onOpenSettings} />
        <button type="button" className="button secondary" onClick={() => setSavedId(null)}>
          Ver todas as atividades
        </button>
      </>
    );
  }

  const existing = data.tasks.filter((t) => t.status !== 'dropped');
  if (existing.length === 0) return <p>Nenhuma atividade ainda. Use "+ Nova atividade" para cadastrar a primeira.</p>;

  const shown = existing
    .filter((t) => t.status === statusFilter && (!courseFilter || t.courseId === courseFilter))
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.dueMinute - b.dueMinute || a.title.localeCompare(b.title, 'pt-BR'));
  // Matérias arquivadas continuam no filtro enquanto houver atividade delas.
  const courses = [
    ...activeCourses(data),
    ...data.courses.filter((c) => c.archivedAt && existing.some((t) => t.courseId === c.id)),
  ];

  return (
    <>
      <PlanSummary data={data} onMarkHours={onOpenSettings} />
      <div className="row filters">
        <label className="field">
          Filtrar por matéria
          <select value={courseFilter} onChange={(e) => setCourseFilter(e.target.value)}>
            <option value="">Todas</option>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          Situação
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'open' | 'completed')}>
            <option value="open">Abertas</option>
            <option value="completed">Concluídas</option>
          </select>
        </label>
      </div>
      {shown.length === 0 && <p>Nenhuma atividade com esses filtros.</p>}
      <ul className="list task-grid" aria-label="Atividades">
        {shown.map((task) => (
          <TaskItem key={task.id} data={data} task={task} store={store} onEdit={() => setEditing({ id: task.id })} />
        ))}
      </ul>
    </>
  );
}
