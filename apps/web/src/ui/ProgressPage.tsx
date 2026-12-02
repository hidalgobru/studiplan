import { countdown, formatDay, formatDuration } from '../domain/dates';
import { todayOf } from '../domain/clock';
import { completedComparison, nextDays, openProgress, weekSummary, type OpenProgress } from '../domain/progress';
import type { DataStore } from '../storage/dataStore';
import { DayColumns, Meter, PairBars } from './ProgressCharts';
import { useData } from './useData';

const shortDate = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

function studiedText({ studied, estimated }: OpenProgress): string {
  const amounts = `${formatDuration(studied)} de ${formatDuration(estimated)}`;
  return studied > estimated
    ? `${amounts} · passou ${formatDuration(studied - estimated)} da estimativa`
    : `${amounts} (${Math.round((studied / estimated) * 100)}%)`;
}

export function ProgressPage({ store }: { store: DataStore }) {
  const data = useData(store);
  const now = new Date();
  const today = todayOf(now);
  const week = weekSummary(data, now);
  const open = openProgress(data);
  const days = nextDays(data, now);
  const completed = completedComparison(data);
  return (
    <div className="progress">
      <section className="card" aria-labelledby="progress-week">
        <h3 id="progress-week">
          Esta semana ({shortDate(week.from)} – {shortDate(week.to)})
        </h3>
        <div className="progress-stats">
          <p>
            <strong>{formatDuration(week.studied)}</strong>
            <span className="muted">estudadas</span>
          </p>
          <p>
            <strong>{formatDuration(week.planned)}</strong>
            <span className="muted">ainda planejadas</span>
          </p>
        </div>
        {week.pending > 0 && <p className="warning">{formatDuration(week.pending)} esperando resposta em Pendências, no Início.</p>}
        <p className="muted">Conta como estudado o que foi marcado como Feito.</p>
      </section>

      <section className="card" aria-labelledby="progress-open">
        <h3 id="progress-open">Atividades abertas</h3>
        {open.length === 0 && <p className="muted">Nenhuma atividade aberta.</p>}
        <ul className="progress-list">
          {open.map((t) => (
            <li key={t.id}>
              <strong>{t.title}</strong>
              <span className="muted">
                {t.course.name} · {formatDay(t.dueDate)} · {countdown(t.dueDate, today)}
              </span>
              <Meter value={t.studied} total={t.estimated} color={t.course.color} label={t.title} />
              <span>{studiedText(t)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="card" aria-labelledby="progress-next">
        <h3 id="progress-next">Próximos 7 dias</h3>
        {days.every((d) => d.total === 0) ? (
          <p className="muted">Nenhum estudo planejado para os próximos 7 dias.</p>
        ) : (
          <DayColumns days={days} cap={data.settings.dailyCapMinutes} />
        )}
      </section>

      <section className="card" aria-labelledby="progress-done">
        <h3 id="progress-done">Concluídas</h3>
        {completed.length === 0 ? <p className="muted">Nenhuma atividade concluída ainda.</p> : <PairBars rows={completed} />}
      </section>
    </div>
  );
}
