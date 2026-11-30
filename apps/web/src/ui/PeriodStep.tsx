// Boas-vindas, passo 2: o período letivo. (O passo 1, a pasta, é a tela "choose-folder".)
import { useState, type FormEvent } from 'react';
import { validatePeriod, type PeriodErrors, type PeriodInput } from '../domain/period';

const FIELDS: Array<{ key: keyof PeriodInput; label: string; type: string; placeholder?: string }> = [
  { key: 'name', label: 'Nome do período', type: 'text', placeholder: 'Ex.: 2026.2' },
  { key: 'startDate', label: 'Início', type: 'date' },
  { key: 'endDate', label: 'Fim', type: 'date' },
];

interface PeriodStepProps {
  folderName: string;
  onChooseFolder(): unknown;
  onSave(period: PeriodInput): void;
  onSkip(): void;
}

export function PeriodStep({ folderName, onChooseFolder, onSave, onSkip }: PeriodStepProps) {
  const [values, setValues] = useState<PeriodInput>({ name: '', startDate: '', endDate: '' });
  const [errors, setErrors] = useState<PeriodErrors>({});

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = validatePeriod(values);
    setErrors(found);
    if (Object.keys(found).length === 0) onSave({ ...values, name: values.name.trim() });
  }

  return (
    <main className="opening">
      <h1>StudiPlan</h1>
      <h2>Qual é o seu período letivo?</h2>
      <p>As aulas valem só entre essas datas. Você pode pular e informar depois.</p>
      <form noValidate onSubmit={submit}>
        {FIELDS.map(({ key, label, type, placeholder }) => (
          <div className="field" key={key}>
            <label htmlFor={key}>{label}</label>
            <input
              id={key}
              type={type}
              placeholder={placeholder}
              value={values[key]}
              aria-invalid={errors[key] ? true : undefined}
              aria-describedby={errors[key] ? `${key}-error` : undefined}
              onChange={(e) => setValues({ ...values, [key]: e.target.value })}
            />
            {errors[key] && (
              <p className="field-error" id={`${key}-error`}>
                {errors[key]}
              </p>
            )}
          </div>
        ))}
        <button type="submit" className="button">
          Salvar e continuar
        </button>
        <button type="button" className="button secondary" onClick={onSkip}>
          Pular
        </button>
      </form>
      <p className="folder">
        Pasta: <strong>{folderName}</strong>. Já usava o StudiPlan e isto está vazio? Talvez seja outra pasta.
      </p>
      <button type="button" className="button secondary" onClick={() => void onChooseFolder()}>
        Escolher outra pasta
      </button>
    </main>
  );
}
