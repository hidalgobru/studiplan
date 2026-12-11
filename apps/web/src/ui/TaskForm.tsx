// Formulário de uma atividade, na ordem do desenho: tipo, título, matéria, prazo, tempo de estudo.
import { useId, useState, type FormEvent } from 'react';
import type { AppData } from '../data/schema';
import { formatClock } from '../domain/clock';
import { activeCourses } from '../domain/courses';
import { formatDuration } from '../domain/dates';
import {
  defaultPriority,
  KIND_LABEL,
  naturalEstimate,
  QUICK_MINUTES,
  SUGGESTED_MINUTES,
  validateTask,
  type EstimateUnit,
  type TaskErrors,
  type TaskInput,
  type TaskKind,
} from '../domain/tasks';
import { ErrorText, TextField } from './fields';
import { useUnsaved } from './unsaved';

const KINDS = Object.keys(KIND_LABEL) as TaskKind[];
const PRIORITIES = [
  [1, 'Baixa'],
  [2, 'Média'],
  [3, 'Alta'],
] as const;

interface TaskFormProps {
  data: AppData;
  taskId: string | null; // null = nova
  onSave(input: TaskInput): void;
  onCancel(): void;
}

export function TaskForm({ data, taskId, onSave, onCancel }: TaskFormProps) {
  const task = data.tasks.find((t) => t.id === taskId);
  const saved = task?.estimatedMinutes ?? null;
  const [kind, setKind] = useState<TaskKind>(task?.kind ?? 'assignment');
  const [title, setTitle] = useState(task?.title ?? '');
  const [courseId, setCourseId] = useState(task?.courseId ?? '');
  const [dueDate, setDueDate] = useState(task?.dueDate ?? '');
  const [dueTime, setDueTime] = useState(task && task.dueMinute < 1440 ? formatClock(task.dueMinute) : '');
  // null = ainda segue a sugestão do tipo; número = minutos de uma opção; 'other' = valor digitado
  const [choice, setChoice] = useState<number | 'other' | null>(() =>
    saved === null ? null : [...QUICK_MINUTES, SUGGESTED_MINUTES[task!.kind]].includes(saved) ? saved : 'other',
  );
  const [typed, setTyped] = useState(saved === null ? '' : naturalEstimate(saved).estimate);
  const [unit, setUnit] = useState<EstimateUnit>(saved === null ? 'h' : naturalEstimate(saved).estimateUnit);
  const [chosenPriority, setPriority] = useState<1 | 2 | 3 | null>(task?.priority ?? null);
  const [errors, setErrors] = useState<TaskErrors>({});

  const snapshot = JSON.stringify([kind, title, courseId, dueDate, dueTime, choice, typed, unit, chosenPriority]);
  const [untouched] = useState(snapshot);
  useUnsaved(snapshot !== untouched);

  const id = useId();
  const suggested = SUGGESTED_MINUTES[kind];
  const selected = choice ?? suggested;
  const priority = chosenPriority ?? defaultPriority(kind);
  const options = [...new Set([...QUICK_MINUTES, suggested, ...(typeof selected === 'number' ? [selected] : [])])].sort((a, b) => a - b);
  // Uma matéria arquivada continua na lista da atividade que já era dela.
  const archived = data.courses.find((c) => c.id === task?.courseId && c.archivedAt);
  const courses = [...activeCourses(data), ...(archived ? [archived] : [])];
  const professor = courses.find((c) => c.id === courseId)?.professor;

  function submit(event: FormEvent) {
    event.preventDefault();
    const input: TaskInput = {
      kind,
      title,
      courseId: courseId || null,
      dueDate,
      dueTime,
      ...(selected === 'other' ? { estimate: typed, estimateUnit: unit } : { estimate: String(selected), estimateUnit: 'min' as const }),
      priority,
    };
    const found = validateTask(input, new Date(), task !== undefined);
    setErrors(found);
    if (Object.keys(found).length === 0) onSave(input);
  }

  return (
    <form noValidate onSubmit={submit} className="card">
      <h3>{task ? 'Editar atividade' : 'Nova atividade'}</h3>
      <fieldset className="choices">
        <legend>Tipo</legend>
        {KINDS.map((value) => (
          <label key={value}>
            <input type="radio" name={`${id}-kind`} checked={kind === value} onChange={() => setKind(value)} />
            {KIND_LABEL[value]}
          </label>
        ))}
      </fieldset>
      <TextField label="Título" value={title} error={errors.title} onChange={(e) => setTitle(e.target.value)} />
      <div className="field">
        <label htmlFor={`${id}-course`}>Matéria</label>
        <select id={`${id}-course`} value={courseId} onChange={(e) => setCourseId(e.target.value)}>
          <option value="">Sem matéria</option>
          {courses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      {professor && <TextField label="Professor" value={professor} readOnly />}
      <div className="row">
        <TextField
          label="Data do prazo"
          type="date"
          value={dueDate}
          error={errors.dueDate}
          onChange={(e) => setDueDate(e.target.value)}
        />
        <TextField
          label={kind === 'exam' ? 'Hora da prova' : 'Hora (opcional)'}
          type="time"
          value={dueTime}
          error={errors.dueTime}
          onChange={(e) => setDueTime(e.target.value)}
        />
      </div>
      <fieldset className="choices" aria-describedby={errors.estimateHours ? `${id}-estimate` : undefined}>
        <legend>Quanto tempo você quer separar para estudar para isso?</legend>
        {options.map((minutes) => (
          <label key={minutes}>
            <input type="radio" name={`${id}-hours`} checked={selected === minutes} onChange={() => setChoice(minutes)} />
            {formatDuration(minutes)}
            {minutes === suggested ? ' (sugerido)' : ''}
          </label>
        ))}
        <label>
          <input type="radio" name={`${id}-hours`} checked={selected === 'other'} onChange={() => setChoice('other')} />
          Outro valor
        </label>
        {selected === 'other' && (
          <div className="row other-time">
            <TextField label="Tempo" inputMode="decimal" value={typed} onChange={(e) => setTyped(e.target.value)} />
            <div className="field">
              <label htmlFor={`${id}-unit`}>Unidade</label>
              <select id={`${id}-unit`} value={unit} onChange={(e) => setUnit(e.target.value as EstimateUnit)}>
                <option value="min">min</option>
                <option value="h">h</option>
              </select>
            </div>
          </div>
        )}
        {errors.estimateHours && <ErrorText id={`${id}-estimate`}>{errors.estimateHours}</ErrorText>}
      </fieldset>
      <details>
        <summary>Mais opções</summary>
        <fieldset className="choices">
          <legend>Prioridade</legend>
          {PRIORITIES.map(([value, label]) => (
            <label key={value}>
              <input type="radio" name={`${id}-priority`} checked={priority === value} onChange={() => setPriority(value)} />
              {label}
            </label>
          ))}
        </fieldset>
      </details>
      <div className="actions">
        <button type="submit" className="button">
          Salvar e planejar
        </button>
        <button type="button" className="button secondary" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
