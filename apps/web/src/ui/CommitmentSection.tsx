// Lista e formulário de compromissos (estágio, academia, consulta…).
import { useState, type FormEvent } from 'react';
import { weekStartOf, type StoredCommitment } from '../data/schema';
import type { WeekStart } from '../domain/clock';
import { formatClock, todayOf } from '../domain/clock';
import {
  describeCommitment, otherCommitments, removeCommitment, saveCommitment, validateCommitment,
  type CommitmentErrors, type CommitmentInput,
} from '../domain/commitments';
import type { DataStore } from '../storage/dataStore';
import { ConfirmRemove, TextField, WeekdayPicker } from './fields';
import { useUnsaved } from './unsaved';
import { useData } from './useData';

const toInput = (c: StoredCommitment | undefined): CommitmentInput => ({
  title: c?.title ?? '',
  repeat: c && !c.weekdays?.length ? 'once' : 'weekly',
  weekdays: c?.weekdays ?? [],
  date: c?.date ?? '',
  until: c?.until ?? '',
  start: c ? formatClock(c.start) : '',
  end: c ? formatClock(c.end) : '',
});

function CommitmentForm(props: { initial: CommitmentInput; weekStart: WeekStart; onSave(input: CommitmentInput): void; onCancel(): void }) {
  const [values, setValues] = useState(props.initial);
  const [errors, setErrors] = useState<CommitmentErrors>({});
  useUnsaved(JSON.stringify(values) !== JSON.stringify(props.initial));
  const change = (patch: Partial<CommitmentInput>) => setValues({ ...values, ...patch });

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = validateCommitment(values, todayOf(new Date()));
    setErrors(found);
    if (Object.keys(found).length === 0) props.onSave(values);
  }

  return (
    <form noValidate onSubmit={submit} className="card">
      <TextField
        label="Nome do compromisso"
        placeholder="Ex.: Estágio"
        value={values.title}
        error={errors.title}
        onChange={(e) => change({ title: e.target.value })}
      />
      <fieldset className="colors">
        <legend>Quando</legend>
        <label>
          <input type="radio" name="repeat" checked={values.repeat === 'weekly'} onChange={() => change({ repeat: 'weekly' })} />
          Repete toda semana
        </label>
        <label>
          <input type="radio" name="repeat" checked={values.repeat === 'once'} onChange={() => change({ repeat: 'once' })} />
          Só uma vez
        </label>
      </fieldset>
      {values.repeat === 'weekly' ? (
        <>
          <WeekdayPicker value={values.weekdays} weekStart={props.weekStart} error={errors.weekdays} onChange={(weekdays) => change({ weekdays })} />
          <TextField
            label="Termina em (opcional)"
            type="date"
            value={values.until}
            error={errors.until}
            onChange={(e) => change({ until: e.target.value })}
          />
        </>
      ) : (
        <TextField label="Data" type="date" value={values.date} error={errors.date} onChange={(e) => change({ date: e.target.value })} />
      )}
      <div className="row">
        <TextField label="Começa às" type="time" value={values.start} error={errors.start} onChange={(e) => change({ start: e.target.value })} />
        <TextField label="Termina às" type="time" value={values.end} error={errors.end} onChange={(e) => change({ end: e.target.value })} />
      </div>
      <div className="actions">
        <button type="submit" className="button">
          Salvar compromisso
        </button>
        <button type="button" className="button secondary" onClick={props.onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

export function CommitmentSection({ store, onFormOpen }: { store: DataStore; onFormOpen?(open: boolean): void }) {
  const data = useData(store);
  // null = formulário fechado; { id: null } = compromisso novo
  const [editing, setEditingState] = useState<{ id: string | null } | null>(null);
  const setEditing = (next: { id: string | null } | null) => {
    setEditingState(next);
    onFormOpen?.(next !== null);
  };

  return (
    <>
      {editing ? (
        <CommitmentForm
          weekStart={weekStartOf(data)}
          key={editing.id ?? 'novo'}
          initial={toInput(data.commitments.find((c) => c.id === editing.id))}
          onCancel={() => setEditing(null)}
          onSave={(input) => {
            store.update((d) => saveCommitment(d, input, editing.id, () => crypto.randomUUID()));
            setEditing(null);
          }}
        />
      ) : (
        <button type="button" className="button" onClick={() => setEditing({ id: null })}>
          + Novo compromisso
        </button>
      )}
      <ul className="list">
        {otherCommitments(data).map((c) => (
          <li key={c.id} className="card">
            <div>
              <strong>{c.title}</strong>
              <div className="muted">{describeCommitment(c, weekStartOf(data))}</div>
            </div>
            {!editing && (
              <div className="actions">
                <button type="button" className="button secondary" aria-label={`Editar ${c.title}`} onClick={() => setEditing({ id: c.id })}>
                  Editar
                </button>
                <ConfirmRemove what={c.title} onConfirm={() => store.update((d) => removeCommitment(d, c.id))} />
              </div>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
