// Os quatro ajustes do planejamento, mostrados em horas e porcentagem, e o dia em que a semana começa.
import { useId, useState, type FormEvent } from 'react';
import { weekStartOf, type AppData } from '../data/schema';
import type { WeekStart } from '../domain/clock';
import type { DataStore } from '../storage/dataStore';
import { TextField } from './fields';
import { useUnsaved } from './unsaved';
import { useData } from './useData';

type Settings = AppData['settings'];

interface Limit {
  key: Exclude<keyof Settings, 'weekStart'>;
  label: string;
  min: number;
  max: number;
  whole: boolean;
  /** Do valor guardado para o mostrado: valor / unit. */
  unit: number;
}

const LIMITS: Limit[] = [
  { key: 'dailyCapMinutes', label: 'Máximo de estudo por dia (horas)', min: 0.5, max: 16, whole: false, unit: 60 },
  { key: 'bufferRatio', label: 'Folga de segurança do dia (%)', min: 0, max: 90, whole: true, unit: 0.01 },
  { key: 'horizonDays', label: 'Quantos dias à frente planejar', min: 1, max: 60, whole: true, unit: 1 },
  { key: 'marginMinutes', label: 'Terminar trabalhos antes do prazo (horas)', min: 0, max: 168, whole: false, unit: 60 },
];

const show = (limit: Limit, settings: Settings) => String(Math.round((settings[limit.key] / limit.unit) * 100) / 100);
const decimal = (n: number) => String(n).replace('.', ',');

export function PlanningLimits({ store }: { store: DataStore }) {
  const data = useData(store);
  const { settings } = data;
  const id = useId();
  const [weekStart, setWeekStart] = useState<WeekStart>(() => weekStartOf(data));
  const [values, setValues] = useState(() => Object.fromEntries(LIMITS.map((l) => [l.key, show(l, settings)])));
  const [errors, setErrors] = useState<Record<string, string>>({});

  useUnsaved(
    weekStart !== weekStartOf(data) ||
      LIMITS.some((l) => !values[l.key]!.trim() || Number(values[l.key]) !== Number(show(l, settings))),
  );

  function submit(event: FormEvent) {
    event.preventDefault();
    const found: Record<string, string> = {};
    const next = { ...settings, weekStart };
    for (const limit of LIMITS) {
      const text = values[limit.key]!.trim();
      const value = Number(text);
      if (!text || !(value >= limit.min && value <= limit.max) || (limit.whole && !Number.isInteger(value))) {
        found[limit.key] = `Use um ${limit.whole ? 'número inteiro' : 'valor'} entre ${decimal(limit.min)} e ${decimal(limit.max)}.`;
        continue;
      }
      // 20 (%) × 0,01 vira 0.2; horas × 60 viram minutos inteiros.
      next[limit.key] = limit.unit < 1 ? value / 100 : Math.round(value * limit.unit);
    }
    setErrors(found);
    if (Object.keys(found).length === 0) store.update((d) => ({ ...d, settings: { ...d.settings, ...next } }));
  }

  return (
    <form noValidate onSubmit={submit} className="card">
      {LIMITS.map((limit) => (
        <TextField
          key={limit.key}
          label={limit.label}
          type="number"
          min={limit.min}
          max={limit.max}
          step={limit.whole ? 1 : 0.5}
          value={values[limit.key]}
          error={errors[limit.key]}
          onChange={(e) => setValues({ ...values, [limit.key]: e.target.value })}
        />
      ))}
      <fieldset className="choices">
        <legend>A semana começa no</legend>
        {(
          [
            [0, 'Domingo'],
            [1, 'Segunda'],
          ] as const
        ).map(([value, label]) => (
          <label key={value}>
            <input type="radio" name={`${id}-week`} checked={weekStart === value} onChange={() => setWeekStart(value)} />
            {label}
          </label>
        ))}
      </fieldset>
      <button type="submit" className="button">
        Salvar ajustes
      </button>
    </form>
  );
}
