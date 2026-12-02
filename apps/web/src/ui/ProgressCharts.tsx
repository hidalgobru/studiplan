// Gráficos em HTML e CSS: o app é um arquivo só e não carrega biblioteca de gráficos.
import { formatDay, formatDuration } from '../domain/dates';
import type { Comparison, CourseMark, DayLoad } from '../domain/progress';

const percent = (value: number, total: number) => (total > 0 ? Math.min(100, (value / total) * 100) : 0);

export function Meter({ value, total, color, label }: { value: number; total: number; color: string; label: string }) {
  const filled = Math.round(percent(value, total));
  return (
    <div className="progress-track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={filled}>
      <div className="progress-fill" style={{ width: `${filled}%`, background: color }} />
    </div>
  );
}

const shortDate = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

function describeDay(day: DayLoad): string {
  if (day.total === 0) return `${formatDay(day.date)}: nada planejado`;
  const parts = day.parts.map((p) => `${p.course.name}: ${formatDuration(p.minutes)} (${p.titles.join(', ')})`);
  return `${formatDay(day.date)}: ${formatDuration(day.total)}. ${parts.join('; ')}`;
}

const Swatch = ({ color }: { color: string }) => <span className="progress-swatch" style={{ background: color }} aria-hidden="true" />;

export function DayColumns({ days, cap }: { days: DayLoad[]; cap: number }) {
  const scale = Math.max(cap, ...days.map((d) => d.total));
  const courses = new Map<string | null, CourseMark>();
  for (const day of days) for (const p of day.parts) courses.set(p.course.id, p.course);
  const legend = [...courses.values()].sort(
    (a, b) => Number(a.id === null) - Number(b.id === null) || a.name.localeCompare(b.name, 'pt-BR'),
  );
  return (
    <div className="progress-columns">
      <ul className="progress-legend" aria-label="Matérias no gráfico">
        {legend.map((c) => (
          <li key={c.id ?? ''}>
            <Swatch color={c.color} />
            {c.name}
          </li>
        ))}
      </ul>
      <p className="muted progress-cap-label">
        <span className="progress-dash" aria-hidden="true" />
        limite diário {formatDuration(cap)}
      </p>
      <div className="progress-plot">
        <div className="progress-cap" style={{ bottom: `${percent(cap, scale)}%` }} aria-hidden="true" />
        {days.map((day) => (
          <div key={day.date} className="progress-column" role="img" aria-label={describeDay(day)} title={describeDay(day)}>
            <span className="progress-value" style={{ bottom: `${percent(day.total, scale)}%` }}>
              {day.total > 0 ? formatDuration(day.total) : '–'}
            </span>
            {day.parts.map((p) => (
              <span
                key={p.course.id ?? ''}
                className="progress-part"
                style={{ height: `${percent(p.minutes, scale)}%`, background: p.course.color }}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="progress-days" aria-hidden="true">
        {days.map((day) => (
          <span key={day.date}>
            {formatDay(day.date).slice(0, 3)}
            <br />
            {shortDate(day.date)}
          </span>
        ))}
      </div>
      <details>
        <summary>Ver em tabela</summary>
        <table className="progress-table">
          <thead>
            <tr>
              <th scope="col">Dia</th>
              <th scope="col">Matéria</th>
              <th scope="col">Atividades</th>
              <th scope="col">Tempo</th>
            </tr>
          </thead>
          <tbody>
            {days.flatMap((day) =>
              day.parts.map((p) => (
                <tr key={`${day.date} ${p.course.id ?? ''}`}>
                  <td>{formatDay(day.date)}</td>
                  <td>{p.course.name}</td>
                  <td>{p.titles.join(', ')}</td>
                  <td>{formatDuration(p.minutes)}</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </details>
    </div>
  );
}

export function PairBars({ rows }: { rows: Comparison[] }) {
  const scale = Math.max(...rows.flatMap((r) => [r.initial, r.studied]));
  return (
    <>
      <p className="progress-legend muted">
        <span>
          <span className="progress-swatch progress-estimate" aria-hidden="true" />
          Estimativa inicial
        </span>
        <span>Estudado (na cor da matéria)</span>
      </p>
      <ul className="progress-list">
        {rows.map((r) => (
          <li key={r.id}>
            <strong>{r.title}</strong>
            <span className="muted">{r.course.name}</span>
            <div className="progress-pair">
              <div className="progress-lane">
                <div className="progress-bar progress-estimate" style={{ width: `${percent(r.initial, scale)}%` }} />
              </div>
              <span>estimativa: {formatDuration(r.initial)}</span>
              <div className="progress-lane">
                <div className="progress-bar" style={{ width: `${percent(r.studied, scale)}%`, background: r.course.color }} />
              </div>
              <span>estudado: {r.studied > 0 ? formatDuration(r.studied) : 'nada registrado'}</span>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
