import { useState, type FormEvent } from 'react';
import type { Task } from '../data/schema';
import { addStudyBlock, suggestSlot } from '../domain/blocks';
import { formatClock, parseStart } from '../domain/clock';
import { doneMinutes } from '../domain/tasks';
import type { DataStore } from '../storage/dataStore';
import { ErrorText, TextField } from './fields';

/** Marca um estudo para uma atividade em qualquer horário que não bata com aula, compromisso ou outro estudo. */
export function StudySlotForm({ store, task, onClose }: { store: DataStore; task: Task; onClose(): void }) {
  const [initial] = useState(() => suggestSlot(task.estimatedMinutes - doneMinutes(store.data, task.id), new Date()));
  const [date, setDate] = useState(initial.date);
  const [start, setStart] = useState(formatClock(initial.start));
  const [end, setEnd] = useState(formatClock(initial.end));
  const [error, setError] = useState('');

  const save = (event: FormEvent) => {
    event.preventDefault();
    const from = parseStart(start);
    const to = parseStart(end);
    const result =
      from === null || to === null || !date
        ? { error: 'Informe a data e os dois horários.' }
        : addStudyBlock(store.data, task.id, date, from, to, new Date(), () => crypto.randomUUID());
    if ('error' in result) return setError(result.error);
    store.update(() => result.data);
    onClose();
  };

  return (
    <form noValidate onSubmit={save}>
      <div className="row">
        <TextField label="Data" type="date" autoFocus value={date} onChange={(e) => setDate(e.target.value)} />
        <TextField label="Começa às" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
        <TextField label="Termina às" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
      </div>
      {error && <ErrorText>{error}</ErrorText>}
      <div className="actions">
        <button type="submit" className="button">
          Salvar horário
        </button>
        <button type="button" className="button secondary" onClick={onClose}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
