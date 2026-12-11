import { useState } from 'react';
import { weekStartOf, type AppData, type Task } from '../data/schema';
import { blocksOn, dayAgenda, dayLoad, hasFreeTime } from '../domain/calendar';
import { formatClock, todayOf, weekOrder, WEEKDAY_SHORT } from '../domain/clock';
import { addDays, formatDay, monthGrid, startOfWeek } from '../domain/dates';
import type { DataStore } from '../storage/dataStore';
import { BlockCard, type BlockActions } from './BlockCard';
import { useData } from './useData';

type View = 'Dia' | 'Semana' | 'Mês';
const VIEWS: View[] = ['Dia', 'Semana', 'Mês'];
const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const monthTitle = (date: string) => `${MONTHS[Number(date.slice(5, 7)) - 1]} de ${date.slice(0, 4)}`;

function shiftMonth(date: string, n: number): string {
  const month = Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1 + n;
  return `${Math.floor(month / 12)}-${String((month % 12) + 1).padStart(2, '0')}-01`;
}

const dueText = (t: Task) =>
  t.kind === 'exam'
    ? `Prova: ${t.title} às ${formatClock(t.dueMinute)}`
    : `Prazo: ${t.title}${t.dueMinute < 1440 ? ` às ${formatClock(t.dueMinute)}` : ' (fim do dia)'}`;

const dueOn = (data: AppData, date: string) => data.tasks.filter((t) => t.status === 'open' && t.dueDate === date);

function DayView({ store, data, date, actions }: { store: DataStore; data: AppData; date: string; actions: BlockActions }) {
  const items = dayAgenda(data, date);
  if (items.length === 0) return <p className="muted">Nada marcado para este dia.</p>;
  return (
    <ul className="agenda">
      {items.map((item, i) => (
        <li key={i} className={`agenda-${item.kind}`}>
          {item.kind === 'fixed' && (
            <span>
              {formatClock(item.start)}–{formatClock(item.end)} · {item.title} (fixo)
            </span>
          )}
          {item.kind === 'block' && <BlockCard store={store} block={item.block} title={item.title} showExplanation {...actions} />}
          {item.kind === 'due' && <strong className={item.task.kind === 'exam' ? 'due exam' : 'due'}>{dueText(item.task)}</strong>}
        </li>
      ))}
    </ul>
  );
}

function WeekView({ data, date, onOpenDay }: { data: AppData; date: string; onOpenDay(date: string): void }) {
  const first = startOfWeek(date, weekStartOf(data));
  return (
    <div className="week">
      {Array.from({ length: 7 }, (_, i) => addDays(first, i)).map((day) => (
        <section key={day} aria-label={formatDay(day)} className={day === todayOf(new Date()) ? 'week-day today' : 'week-day'}>
          <button type="button" className="day-link" aria-label={`Abrir ${formatDay(day)}`} onClick={() => onOpenDay(day)}>
            {formatDay(day)}
          </button>
          {!hasFreeTime(data, day) && <p className="muted">sem horário livre</p>}
          <ul>
            {blocksOn(data, day)
              .sort((a, b) => a.block.start - b.block.start)
              .map(({ block, title }) => (
                <li key={block.id} className={`week-block ${block.status}`}>
                  {block.status === 'conflict' && '⚠ '}
                  {formatClock(block.start)} {title}
                  {block.status === 'done' && ' (feito)'}
                </li>
              ))}
            {dueOn(data, day).map((t) => (
              <li key={t.id} className={t.kind === 'exam' ? 'due exam' : 'due'}>
                {dueText(t)}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

function MonthView({ data, date, onOpenDay }: { data: AppData; date: string; onOpenDay(date: string): void }) {
  const month = date.slice(0, 7);
  return (
    <table role="grid" aria-label={monthTitle(date)} className="month">
      <thead>
        <tr>
          {weekOrder(weekStartOf(data)).map((d) => WEEKDAY_SHORT[d]!).map((d) => (
            <th key={d} scope="col">
              {d}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {monthGrid(date, weekStartOf(data)).map((week) => (
          <tr key={week[0]}>
            {week.map((day) => {
              const load = dayLoad(data, day);
              const conflict = blocksOn(data, day).some((b) => b.block.status === 'conflict');
              const due = dueOn(data, day);
              const marks = [
                ...(load ? [`carga ${load}`] : []),
                ...(conflict ? ['em conflito'] : []),
                ...(due.some((t) => t.kind === 'exam') ? ['Prova'] : []),
                ...(due.some((t) => t.kind !== 'exam') ? ['Prazo'] : []),
              ];
              return (
                <td key={day} className={day.slice(0, 7) === month ? '' : 'other-month'}>
                  <button
                    type="button"
                    className={`month-day ${load ?? ''}`}
                    aria-label={[formatDay(day), ...marks].join(', ')}
                    onClick={() => onOpenDay(day)}
                  >
                    <span className="day-number">{Number(day.slice(8))}</span>
                    {conflict && <span aria-hidden="true">⚠</span>}
                    <span className="month-marks" aria-hidden="true">
                      {marks.filter((m) => m !== 'em conflito').join(' · ')}
                    </span>
                  </button>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function Calendar({ store, actions }: { store: DataStore; actions: BlockActions }) {
  const data = useData(store);
  const today = todayOf(new Date());
  const [view, setView] = useState<View>('Dia');
  const [date, setDate] = useState(today);

  const step = (n: number) => setDate(view === 'Dia' ? addDays(date, n) : view === 'Semana' ? addDays(date, 7 * n) : shiftMonth(date, n));
  const openDay = (day: string) => {
    setDate(day);
    setView('Dia');
  };
  const first = startOfWeek(date, weekStartOf(data));
  const title = view === 'Dia' ? formatDay(date) : view === 'Semana' ? `${formatDay(first)} – ${formatDay(addDays(first, 6))}` : monthTitle(date);

  return (
    <section className="calendar" aria-label="Calendário">
      <div className="calendar-bar">
        <div className="actions" role="group" aria-label="Visão">
          {VIEWS.map((v) => (
            <button key={v} type="button" className="button secondary" aria-pressed={v === view} onClick={() => setView(v)}>
              {v}
            </button>
          ))}
        </div>
        <div className="actions">
          <button type="button" className="button secondary" onClick={() => step(-1)}>
            Anterior
          </button>
          <button type="button" className="button secondary" onClick={() => setDate(today)}>
            Hoje
          </button>
          <button type="button" className="button secondary" onClick={() => step(1)}>
            Próximo
          </button>
        </div>
      </div>
      <h3 aria-live="polite">{title}</h3>
      {view === 'Dia' && <DayView store={store} data={data} date={date} actions={actions} />}
      {view === 'Semana' && <WeekView data={data} date={date} onOpenDay={openDay} />}
      {view === 'Mês' && <MonthView data={data} date={date} onOpenDay={openDay} />}
    </section>
  );
}
