// O plano em palavras: resumo, quando estudar e o que não coube. O que falta aparece sempre.
import type { AppData } from '../data/schema';
import { formatClock, todayOf } from '../domain/clock';
import { formatDay, formatDuration } from '../domain/dates';
import { computePlan } from '../domain/planning';

interface PlanSummaryProps {
  data: AppData;
  taskId?: string;
  /** Onde a pessoa marca os horários, a partir da tela em que está. */
  howToPaint?: string;
}

/** Com `taskId`, a lista de blocos é só dessa atividade; os avisos continuam sendo os do plano inteiro. */
export function PlanSummary({ data, taskId, howToPaint = 'Marque em Configurações.' }: PlanSummaryProps) {
  const now = new Date();
  const today = todayOf(now);
  const minute = now.getHours() * 60 + now.getMinutes();
  const result = computePlan(data, now);
  const titles = new Map(data.tasks.map((t) => [t.id, t.title]));
  const open = new Set(data.tasks.filter((t) => t.status === 'open').map((t) => t.id));
  const painted = data.availabilityRules.length > 0 || data.availabilityExceptions.some((e) => e.kind === 'extra');
  const noRoom = !painted || result.issues.some((i) => i.code === 'no-availability');
  const blocks = data.blocks.filter(
    (b) =>
      b.status !== 'done' &&
      open.has(b.taskId) &&
      (taskId === undefined || b.taskId === taskId) &&
      (b.date > today || (b.date === today && b.end > minute)),
  );
  const deferred = result.deferred.filter((d) => taskId === undefined || d.taskId === taskId);

  return (
    <div className="card plan">
      {open.size > 0 && !painted && <p className="warning">Você ainda não marcou horários para estudar. {howToPaint}</p>}
      {/* Sem nenhum horário, "comporta tudo" não quer dizer nada. */}
      {(!noRoom || result.deficits.length > 0 || open.size === 0) && <p>{result.summary}</p>}
      {result.issues.length > 0 && (
        <ul>
          {result.issues.map((issue, i) => (
            <li key={i}>{issue.message}</li>
          ))}
        </ul>
      )}
      {result.deficits.length > 0 && (
        <div className="warning">
          <ul>
            {result.deficits.map((d) => (
              <li key={d.taskId}>{d.reason}</li>
            ))}
          </ul>
          <h4>O que você pode fazer</h4>
          <ul>
            {result.alternatives.map((a, i) => (
              <li key={i}>{a.description}</li>
            ))}
          </ul>
        </div>
      )}
      {deferred.length > 0 && (
        <ul>
          {deferred.map((d) => (
            <li key={d.taskId}>
              {titles.get(d.taskId)}: {formatDuration(d.minutes)} ficam para depois dos próximos {data.settings.horizonDays} dias.
            </li>
          ))}
        </ul>
      )}
      {blocks.length > 0 && (
        <>
          <h4>Quando estudar</h4>
          <ul className="blocks">
            {blocks.map((b) => (
              <li key={b.id}>
                <strong>
                  {formatDay(b.date)} · {formatClock(b.start)}–{formatClock(b.end)}
                </strong>
                {taskId === undefined && <> · {titles.get(b.taskId)}</>}
                {b.noMargin && <span className="badge">sem folga</span>}
                {b.status === 'conflict' && <span className="badge">em conflito</span>}
                <div className="muted">{b.explanation}</div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
