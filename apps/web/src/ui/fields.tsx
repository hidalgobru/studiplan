// Peças de formulário usadas em várias telas.
import { useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { weekOrder, WEEKDAY_SHORT, type WeekStart } from '../domain/clock';

/** Campo com rótulo e mensagem de erro ligada a ele (leitores de tela leem as duas). */
export function TextField({ label, error, ...input }: { label: string; error?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} {...input} />
      {error && <ErrorText id={`${id}-error`}>{error}</ErrorText>}
    </div>
  );
}

export const ErrorText = ({ id, children }: { id?: string; children: ReactNode }) => (
  <p className="field-error" id={id}>
    {children}
  </p>
);

export function WeekdayPicker({
  value,
  weekStart,
  onChange,
  error,
}: {
  value: number[];
  weekStart: WeekStart;
  onChange(next: number[]): void;
  error?: string;
}) {
  const id = useId();
  return (
    <fieldset className="weekdays" aria-describedby={error ? `${id}-error` : undefined}>
      <legend>Dias</legend>
      {weekOrder(weekStart).map((day) => (
        <label key={day}>
          <input
            type="checkbox"
            checked={value.includes(day)}
            onChange={(e) => onChange(e.target.checked ? [...value, day] : value.filter((d) => d !== day))}
          />
          {WEEKDAY_SHORT[day]}
        </label>
      ))}
      {error && <ErrorText id={`${id}-error`}>{error}</ErrorText>}
    </fieldset>
  );
}

/** Remover em dois cliques, sem a janela de confirmação do navegador. */
export function ConfirmRemove({ what, note, onConfirm }: { what: string; note?: string; onConfirm(): void }) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className="button secondary" aria-label={`Remover ${what}`} onClick={() => setAsking(true)}>
        Remover
      </button>
    );
  }
  return (
    <>
      {note && <span className="muted">{note}</span>}
      <button type="button" className="button danger" onClick={onConfirm}>
        Confirmar remoção
      </button>
      <button type="button" className="button secondary" onClick={() => setAsking(false)}>
        Cancelar
      </button>
    </>
  );
}
