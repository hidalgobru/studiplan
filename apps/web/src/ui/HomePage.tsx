import { useState } from 'react';
import { pendingBlocks } from '../domain/blocks';
import { upcomingEvents } from '../domain/calendar';
import { formatClock, todayOf } from '../domain/clock';
import { countdown, formatDay } from '../domain/dates';
import { computePlan } from '../domain/planning';
import { KIND_LABEL } from '../domain/tasks';
import type { DataStore } from '../storage/dataStore';
import { BlockCard, type BlockActions } from './BlockCard';
import { Calendar } from './CalendarViews';
import { RelocateDialog } from './RelocateDialog';
import { useData } from './useData';
import { useUndo } from './useUndo';

function UpcomingEvents({ store }: { store: DataStore }) {
  const data = useData(store);
  const today = todayOf(new Date());
  const events = upcomingEvents(data);
  return (
    <section className="upcoming" aria-labelledby="upcoming-title">
      <h3 id="upcoming-title">Próximos eventos</h3>
      {events.length === 0 && <p className="muted">Nenhuma prova ou prazo pela frente.</p>}
      <ul className="events">
        {events.map((e) => (
          <li key={e.taskId} className={e.kind === 'exam' ? 'event exam' : 'event'}>
            <span className="kind">{e.kind === 'exam' ? 'Prova' : `Prazo · ${KIND_LABEL[e.kind]}`}</span>
            <strong>{e.title}</strong>
            <span className="muted">
              {e.courseName && `${e.courseName} · `}
              {formatDay(e.dueDate)}
              {e.dueMinute < 1440 && ` às ${formatClock(e.dueMinute)}`} · {countdown(e.dueDate, today)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function HomePage({ store, onOpenSettings }: { store: DataStore; onOpenSettings(): void }) {
  const data = useData(store);
  const now = new Date();
  const undo = useUndo(store);
  const [dialog, setDialog] = useState<{ blockId: string; choose: boolean } | null>(null);
  const [alternatives, setAlternatives] = useState(false);
  const result = computePlan(data, now);
  const hasOpen = data.tasks.some((t) => t.status === 'open');
  const painted = data.availabilityRules.length > 0 || data.availabilityExceptions.some((e) => e.kind === 'extra');
  const pending = pendingBlocks(data, now);
  const titles = new Map(data.tasks.map((t) => [t.id, t.title]));
  const actions: BlockActions = {
    onUndoable: undo.offer,
    onNoRoom: (blockId, choose = false) => setDialog({ blockId, choose }),
  };
  const pendingDays = [...new Set(pending.map((b) => b.date))];

  if (alternatives) {
    return (
      <section>
        <button type="button" className="button secondary" onClick={() => setAlternatives(false)}>
          Voltar ao início
        </button>
        <h3>Alternativas</h3>
      </section>
    );
  }

  return (
    <div className="home">
      {hasOpen && !painted && (
        <div role="alert" className="warning">
          Você ainda não marcou horários para estudar.{' '}
          <button type="button" className="button secondary" onClick={onOpenSettings}>
            Ir para Configurações
          </button>
        </div>
      )}
      {result.deficits.length > 0 && (
        <div role="alert" className="warning">
          {result.summary}{' '}
          <button type="button" className="button secondary" onClick={() => setAlternatives(true)}>
            Ver alternativas
          </button>
        </div>
      )}
      {undo.banner}
      {pending.length > 0 && (
        <section className="card pending" aria-labelledby="pending-title">
          <h3 id="pending-title">Pendências</h3>
          <p>Você estudou isto? O plano do dia espera a sua resposta.</p>
          {pendingDays.map((day) => (
            <div key={day}>
              <h4>{formatDay(day)}</h4>
              {pending
                .filter((b) => b.date === day)
                .map((b) => (
                  <BlockCard key={b.id} store={store} block={b} title={titles.get(b.taskId) ?? ''} {...actions} />
                ))}
            </div>
          ))}
        </section>
      )}
      <div className="home-columns">
        <UpcomingEvents store={store} />
        <Calendar store={store} actions={actions} />
      </div>
      {dialog && (
        <RelocateDialog
          store={store}
          blockId={dialog.blockId}
          choose={dialog.choose}
          onClose={() => setDialog(null)}
          onAlternatives={() => {
            setDialog(null);
            setAlternatives(true);
          }}
        />
      )}
    </div>
  );
}
