import { useEffect, useRef, useState, type FormEvent } from 'react';
import { leavePending, placeManually } from '../domain/blocks';
import { formatClock, parseStart } from '../domain/clock';
import type { DataStore } from '../storage/dataStore';
import { ErrorText, TextField } from './fields';

interface RelocateDialogProps {
  store: DataStore;
  blockId: string;
  choose?: boolean;
  onClose(): void;
  onAlternatives(): void;
}

export function RelocateDialog({ store, blockId, choose = false, onClose, onAlternatives }: RelocateDialogProps) {
  const block = store.data.blocks.find((b) => b.id === blockId);
  const [choosing, setChoosing] = useState(choose);
  const [date, setDate] = useState(block?.date ?? '');
  const [time, setTime] = useState(block ? formatClock(block.start) : '');
  const [error, setError] = useState('');
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    box.current?.querySelector<HTMLElement>('button, input')?.focus();
  }, [choosing]);

  if (!block) return null;

  const save = (event: FormEvent) => {
    event.preventDefault();
    const start = parseStart(time);
    const result = start === null || !date ? { error: 'Informe a data e a hora.' } : placeManually(store.data, blockId, date, start, new Date());
    if ('error' in result) return setError(result.error);
    store.update(() => result.data);
    onClose();
  };

  return (
    <div className="backdrop">
      <div
        ref={box}
        role="dialog"
        aria-modal="true"
        aria-labelledby="relocate-title"
        className="card dialog"
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
      >
        <h3 id="relocate-title">{choosing ? 'Escolher outro horário' : 'Não há horário livre antes do prazo'}</h3>
        {choosing ? (
          <form noValidate onSubmit={save}>
            <p className="muted">O bloco fica fixado onde você escolher, com a mesma duração.</p>
            <div className="row">
              <TextField label="Data" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              <TextField label="Começa às" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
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
        ) : (
          <>
            <p>O que você prefere fazer com este bloco?</p>
            <div className="actions">
              <button type="button" className="button" onClick={() => setChoosing(true)}>
                Escolher outro horário
              </button>
              <button type="button" className="button secondary" onClick={onAlternatives}>
                Ver alternativas
              </button>
              <button
                type="button"
                className="button secondary"
                onClick={() => {
                  store.update((d) => leavePending(d, blockId));
                  onClose();
                }}
              >
                Deixar pendente
              </button>
              <button type="button" className="button secondary" onClick={onClose}>
                Fechar
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
