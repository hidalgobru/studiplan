// Grade de uma semana com datas: as marcações ficam pendentes até a pessoa escolher o alcance ao salvar.
import { subtractWindows, unionWindows, type TimeWindow } from '@studiplan/planner';
import { useState } from 'react';
import { weekStartOf } from '../data/schema';
import { todayOf, WEEKDAY_LONG, WEEKDAY_SHORT } from '../domain/clock';
import { addDays, startOfWeek, weekdayOfDate } from '../domain/dates';
import {
  busyOn,
  freeOn,
  hasAdjustments,
  resetWeek,
  saveEveryWeek,
  saveThisWeek,
  weekDates,
  type SlotChange,
} from '../domain/weekGrid';
import type { DataStore } from '../storage/dataStore';
import { PAINT_HINT } from './AvailabilityGrid';
import { EARLY_START, formatHours, SlotGrid, type SlotColumn } from './SlotGrid';
import { useUnsaved } from './unsaved';
import { useData } from './useData';

const dayMonth = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;
const keyOf = (date: string, start: number) => `${date}@${start}`;
const covers = (windows: TimeWindow[], w: TimeWindow) => windows.some((x) => x.start <= w.start && x.end >= w.end);

export function WeekPlanner({ store }: { store: DataStore }) {
  const data = useData(store);
  const today = todayOf(new Date());
  const currentStart = startOfWeek(today, weekStartOf(data));
  const [start, setStart] = useState(currentStart);
  const [pending, setPending] = useState<Map<string, SlotChange>>(() => new Map());
  const [saved, setSaved] = useState<'week' | 'all' | null>(null);
  const [night, setNight] = useState(false);
  const changes = [...pending.values()];
  const past = start < currentStart;
  useUnsaved(changes.length > 0);

  const dates = weekDates(start);
  const columns: SlotColumn[] = dates.map((date) => {
    const mine = changes.filter((c) => c.date === date);
    let free = freeOn(data, date);
    for (const c of mine) {
      const w = { start: c.start, end: c.end };
      free = c.free ? unionWindows([...free, w]) : subtractWindows(free, [w]);
    }
    const weekday = weekdayOfDate(date);
    return {
      key: date,
      header: `${WEEKDAY_SHORT[weekday]} ${date.slice(8, 10)}`,
      name: `${WEEKDAY_LONG[weekday]}, ${dayMonth(date)}`,
      free,
      busy: busyOn(data, date),
      changed: mine.map((c) => c.start),
    };
  });
  const total = columns.reduce(
    (sum, c) => sum + subtractWindows(c.free, c.busy).reduce((s, w) => s + w.end - w.start, 0),
    0,
  );

  const paint = (column: number, window: TimeWindow, free: boolean) => {
    const date = dates[column]!;
    const was = covers(freeOn(data, date), window);
    setSaved(null);
    setPending((current) => {
      const next = new Map(current);
      if (free === was) next.delete(keyOf(date, window.start));
      else next.set(keyOf(date, window.start), { date, ...window, free });
      return next;
    });
  };

  const goTo = (target: string) => {
    setStart(target);
    setSaved(null);
  };

  const save = (scope: 'week' | 'all') => {
    store.update((d) => (scope === 'week' ? saveThisWeek(d, changes, today) : saveEveryWeek(d, changes, today)));
    setPending(new Map());
    setSaved(scope);
  };

  const hasPast = changes.some((c) => c.date < today);
  const onlyPast = changes.length > 0 && changes.every((c) => c.date < today);
  const locked = changes.length > 0;
  const early = columns.some((c) => c.free.some((w) => w.start < EARLY_START));

  return (
    <div className="week-layout">
      {/* No DOM antes da grade, para a leitura e o Tab passarem pelos controles primeiro; na tela larga fica à direita. */}
      <aside className="week-side" aria-label="Semana e avisos">
        <div className="week-nav">
          <button type="button" className="button secondary" aria-label="Semana anterior" disabled={locked} onClick={() => goTo(addDays(start, -7))}>
            ‹
          </button>
          <h4>
            {dayMonth(dates[0]!)} – {dayMonth(dates[6]!)}
          </h4>
          <button type="button" className="button secondary" aria-label="Próxima semana" disabled={locked} onClick={() => goTo(addDays(start, 7))}>
            ›
          </button>
          <button type="button" className="button secondary" disabled={locked} onClick={() => goTo(currentStart)}>
            Hoje
          </button>
        </div>
        <p>
          <strong>{formatHours(total)} livres nesta semana</strong>
        </p>
        <p className="muted">{PAINT_HINT} Em cinza: aulas e compromissos.</p>
        {!early && (
          <button type="button" className="button secondary" onClick={() => setNight(!night)}>
            {night ? 'Ocultar madrugada' : 'Mostrar madrugada'}
          </button>
        )}
        {past && (
          <p className="muted">Semanas passadas são só para consulta: elas mostram a rotina atual e os ajustes feitos para elas.</p>
        )}
        {!past && !locked && hasAdjustments(data, start) && (
          <p>
            Esta semana tem ajustes próprios.{' '}
            <button type="button" className="button secondary" onClick={() => store.update((d) => resetWeek(d, start))}>
              Voltar à rotina
            </button>
          </p>
        )}
        {saved && (
          <p role="status">{saved === 'week' ? 'Horários salvos para esta semana.' : 'Horários salvos para todas as semanas.'}</p>
        )}
        {locked && (
          <div className="card unsaved-grid">
            <strong>{changes.length === 1 ? '1 mudança não salva' : `${changes.length} mudanças não salvas`}</strong>
            {hasPast && <p className="muted">Dias que já passaram só mudam ao salvar para todas as semanas.</p>}
            <div className="actions">
              <button type="button" className="button" disabled={onlyPast} onClick={() => save('week')}>
                Salvar só nesta semana
              </button>
              <button type="button" className="button" onClick={() => save('all')}>
                Salvar para todas as semanas
              </button>
              <button type="button" className="button secondary" onClick={() => setPending(new Map())}>
                Descartar
              </button>
            </div>
          </div>
        )}
      </aside>
      <SlotGrid
        columns={columns}
        showEarly={early}
        night={night}
        readOnly={past}
        onPaint={paint}
      />
    </div>
  );
}
