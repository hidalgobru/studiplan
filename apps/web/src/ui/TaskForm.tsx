// Formulário de uma atividade, na ordem do desenho: tipo, título, matéria, prazo, estimativa.
import { useId, useState, type FormEvent } from 'react';
import type { AppData } from '../data/schema';
import { formatClock } from '../domain/clock';
import { activeCourses } from '../domain/courses';
import { defaultPriority, KIND_LABEL, SUGGESTED_HOURS, validateTask, type TaskErrors, type TaskInput, type TaskKind } from '../domain/tasks';
import { ErrorText, TextField } from './fields';
import { useUnsaved } from './unsaved';

const KINDS = Object.keys(KIND_LABEL) as TaskKind[];
const HOURS = [1, 2, 4, 8];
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
  const savedHours = task ? task.estimatedMinutes / 60 : null;
  const [kind, setKind] = useState<TaskKind>(task?.kind ?? 'assignment');
  const [title, setTitle] = useState(task?.title ?? '');
  const [courseId, setCourseId] = useState(task?.courseId ?? '');
  const [dueDate, setDueDate] = useState(task?.dueDate ?? '');
  const [dueTime, setDueTime] = useState(task && task.dueMinute < 1440 ? formatClock(task.dueMinute) : '');
  // null = ainda segue a sugestão do tipo; 'other' = valor digitado
  const [choice, setChoice] = useState<number | 'other' | null>(() =>
    savedHours === null ? null : [...HOURS, SUGGESTED_HOURS[task!.kind]].includes(savedHours) ? savedHours : 'other',
  );
  const [typedHours, setTypedHours] = useState(savedHours === null ? '' : String(savedHours).replace('.', ','));
  const [chosenPriority, setPriority] = useState<1 | 2 | 3 | null>(task?.priority ?? null);
  const [errors, setErrors] = useState<TaskErrors>({});

  const typed = JSON.stringify([kind, title, courseId, dueDate, dueTime, choice, typedHours, chosenPriority]);
  const [untouched] = useState(typed);
  useUnsaved(typed !== untouched);

  const id = useId();
  const suggested = SUGGESTED_HOURS[kind];
  const selected = choice ?? suggested;
  const priority = chosenPriority ?? defaultPriority(kind);
  const options = [...new Set([...HOURS, suggested, ...(typeof selected === 'number' ? [selected] : [])])].sort((a, b) => a - b);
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
      estimateHours: selected === 'other' ? typedHours : String(selected),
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
        <legend>Estimativa</legend>
        {options.map((hours) => (
          <label key={hours}>
            <input type="radio" name={`${id}-hours`} checked={selected === hours} onChange={() => setChoice(hours)} />
            {String(hours).replace('.', ',')} h{hours === suggested ? ' (sugerido)' : ''}
          </label>
        ))}
        <label>
          <input type="radio" name={`${id}-hours`} checked={selected === 'other'} onChange={() => setChoice('other')} />
          Outro valor
        </label>
        {selected === 'other' && (
          <TextField label="Horas de estudo" inputMode="decimal" value={typedHours} onChange={(e) => setTypedHours(e.target.value)} />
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
