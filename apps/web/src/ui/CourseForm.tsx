// Formulário de uma matéria, com seus horários de aula.
import { useState, type FormEvent } from 'react';
import { weekStartOf, type AppData } from '../data/schema';
import { formatClock, parseEnd, parseStart, validateTimes } from '../domain/clock';
import { activeCourses, classTimesOf, COURSE_COLORS, validateCourse, type CourseInput } from '../domain/courses';
import { TextField, WeekdayPicker } from './fields';
import { useUnsaved } from './unsaved';

const COLOR_NAMES = ['Roxo', 'Azul', 'Laranja', 'Verde', 'Rosa', 'Oliva']; // mesma ordem de COURSE_COLORS

interface Row {
  key: number; // identidade da linha enquanto o formulário está aberto
  weekdays: number[];
  start: string;
  end: string;
}
type RowErrors = { weekdays?: string; start?: string; end?: string };

interface CourseFormProps {
  data: AppData;
  courseId: string | null; // null = nova
  onSave(input: CourseInput): void;
  onCancel(): void;
}

export function CourseForm({ data, courseId, onSave, onCancel }: CourseFormProps) {
  const course = data.courses.find((c) => c.id === courseId);
  const [name, setName] = useState(course?.name ?? '');
  const [professor, setProfessor] = useState(course?.professor ?? '');
  const [color, setColor] = useState(
    () => course?.color ?? COURSE_COLORS.find((c) => !activeCourses(data).some((a) => a.color === c)) ?? COURSE_COLORS[0]!,
  );
  const [rows, setRows] = useState<Row[]>(() =>
    (courseId ? classTimesOf(data, courseId) : []).map((t, key) => ({
      key,
      weekdays: t.weekdays,
      start: formatClock(t.start),
      end: formatClock(t.end),
    })),
  );
  const [nameError, setNameError] = useState<string>();
  const [rowErrors, setRowErrors] = useState<Record<number, RowErrors>>({});

  const typed = JSON.stringify([name, professor, color, rows]);
  const [untouched] = useState(typed);
  useUnsaved(typed !== untouched);

  const change = (key: number, patch: Partial<Row>) => setRows(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const addRow = () => setRows([...rows, { key: Math.max(-1, ...rows.map((r) => r.key)) + 1, weekdays: [], start: '', end: '' }]);

  function submit(event: FormEvent) {
    event.preventDefault();
    const input: CourseInput = {
      name,
      professor,
      color,
      classes: rows.map((r) => ({ weekdays: r.weekdays, start: parseStart(r.start) ?? 0, end: parseEnd(r.end) ?? 0 })),
    };
    const foundName = validateCourse(data, input, courseId).name;
    const foundRows: Record<number, RowErrors> = {};
    for (const row of rows) {
      const errors: RowErrors = validateTimes(row.start, row.end);
      if (row.weekdays.length === 0) errors.weekdays = 'Marque ao menos um dia.';
      if (Object.keys(errors).length) foundRows[row.key] = errors;
    }
    setNameError(foundName);
    setRowErrors(foundRows);
    if (!foundName && Object.keys(foundRows).length === 0) onSave(input);
  }

  return (
    <form noValidate onSubmit={submit} className="card">
      <h3>{course ? 'Editar matéria' : 'Nova matéria'}</h3>
      <TextField label="Nome da matéria" value={name} error={nameError} onChange={(e) => setName(e.target.value)} />
      <TextField label="Professor (opcional)" value={professor} onChange={(e) => setProfessor(e.target.value)} />
      <fieldset className="colors">
        <legend>Cor</legend>
        {COURSE_COLORS.map((value, i) => (
          <label key={value}>
            <input type="radio" name="color" checked={color === value} onChange={() => setColor(value)} />
            <span className="dot" style={{ background: value }} aria-hidden="true" />
            {COLOR_NAMES[i]}
          </label>
        ))}
      </fieldset>

      {rows.map((row, i) => (
        <fieldset key={row.key} className="slot">
          <legend>Horário {i + 1}</legend>
          {/* Remover não pede confirmação: nada é gravado até "Salvar matéria", e "Cancelar" traz de volta. */}
          <button
            type="button"
            className="remove-slot"
            aria-label={`Remover horário ${i + 1}`}
            title="Remover este horário"
            onClick={() => setRows(rows.filter((r) => r.key !== row.key))}
          >
            ×
          </button>
          <WeekdayPicker
            value={row.weekdays}
            weekStart={weekStartOf(data)}
            error={rowErrors[row.key]?.weekdays}
            onChange={(weekdays) => change(row.key, { weekdays })}
          />
          <div className="row">
            <TextField
              label="Início"
              type="time"
              value={row.start}
              error={rowErrors[row.key]?.start}
              onChange={(e) => change(row.key, { start: e.target.value })}
            />
            <TextField
              label="Fim"
              type="time"
              value={row.end}
              error={rowErrors[row.key]?.end}
              onChange={(e) => change(row.key, { end: e.target.value })}
            />
          </div>
        </fieldset>
      ))}

      <div className="actions">
        <button type="button" className="button secondary" onClick={addRow}>
          Adicionar horário
        </button>
        <button type="submit" className="button">
          Salvar matéria
        </button>
        <button type="button" className="button secondary" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
