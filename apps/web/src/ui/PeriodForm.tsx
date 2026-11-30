// Campos do período letivo, usados nas boas-vindas e em Configurações.
import { useState, type FormEvent, type ReactNode } from 'react';
import { validatePeriod, type PeriodErrors, type PeriodInput } from '../domain/period';
import { TextField } from './fields';
import { useUnsaved } from './unsaved';

const FIELDS: Array<{ key: keyof PeriodInput; label: string; type: string; placeholder?: string }> = [
  { key: 'name', label: 'Nome do período', type: 'text', placeholder: 'Ex.: 2026.2' },
  { key: 'startDate', label: 'Início', type: 'date' },
  { key: 'endDate', label: 'Fim', type: 'date' },
];

interface PeriodFormProps {
  initial?: PeriodInput;
  submitLabel: string;
  onSubmit(period: PeriodInput): void;
  /** Botões extras, ao lado do de salvar. */
  children?: ReactNode;
}

export function PeriodForm({ initial, submitLabel, onSubmit, children }: PeriodFormProps) {
  const [values, setValues] = useState<PeriodInput>(initial ?? { name: '', startDate: '', endDate: '' });
  const [errors, setErrors] = useState<PeriodErrors>({});

  useUnsaved(FIELDS.some(({ key }) => values[key].trim() !== (initial?.[key] ?? '')));

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = validatePeriod(values);
    setErrors(found);
    if (Object.keys(found).length === 0) onSubmit({ ...values, name: values.name.trim() });
  }

  return (
    <form noValidate onSubmit={submit}>
      {FIELDS.map(({ key, label, type, placeholder }) => (
        <TextField
          key={key}
          label={label}
          type={type}
          placeholder={placeholder}
          value={values[key]}
          error={errors[key]}
          onChange={(e) => setValues({ ...values, [key]: e.target.value })}
        />
      ))}
      <div className="actions">
        <button type="submit" className="button">
          {submitLabel}
        </button>
        {children}
      </div>
    </form>
  );
}
