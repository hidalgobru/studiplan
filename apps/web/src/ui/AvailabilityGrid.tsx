// Grade semanal: pressionar e arrastar pinta os horários livres para estudar.
import type { TimeWindow } from '@studiplan/planner';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { AppData } from '../data/schema';
import { busyWindows, freeWindows, weeklyFreeMinutes } from '../domain/availability';
import { formatClock, WEEK_ORDER, WEEKDAY_LONG, WEEKDAY_SHORT } from '../domain/clock';

const STEP = 30;
const MORNING = 6 * 60; // antes disso é "madrugada", escondida por padrão

const ARROWS: Record<string, [row: number, column: number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

function formatHours(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest}` : `${hours} h`;
}

interface GridProps {
  data: AppData;
  today: string;
  onPaint(weekday: number, window: TimeWindow, free: boolean): void;
}

export function AvailabilityGrid({ data, today, onPaint }: GridProps) {
  const [night, setNight] = useState(false);
  const [focus, setFocus] = useState({ row: 0, column: 0 });
  /** Durante o arrasto: true pinta, false apaga. */
  const painting = useRef<boolean | null>(null);
  const grid = useRef<HTMLDivElement>(null);

  // Soltar o botão em qualquer lugar da janela encerra a pintura.
  useEffect(() => {
    const stop = () => (painting.current = null);
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('blur', stop);
    return () => {
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('blur', stop);
    };
  }, []);

  const hasEarly = data.availabilityRules.some((r) => r.start < MORNING);
  const first = night || hasEarly ? 0 : MORNING;
  const times = Array.from({ length: (1440 - first) / STEP }, (_, i) => first + i * STEP);
  const free = WEEK_ORDER.map((day) => freeWindows(data, day));
  const busy = WEEK_ORDER.map((day) => busyWindows(data, day, today));

  const isFree = (row: number, column: number) => free[column]!.some((w) => w.start <= times[row]! && w.end >= times[row]! + STEP);
  const isBusy = (row: number, column: number) => busy[column]!.some((w) => w.start < times[row]! + STEP && w.end > times[row]!);
  const paint = (row: number, column: number, value: boolean) =>
    onPaint(WEEK_ORDER[column]!, { start: times[row]!, end: times[row]! + STEP }, value);

  // Só uma célula fica no caminho do Tab; as setas andam entre elas.
  let row = Math.min(focus.row, times.length - 1);
  let column = focus.column;
  if (isBusy(row, column)) {
    // célula ocupada não recebe foco: usa a primeira livre, para a grade não sumir do teclado
    const free = WEEK_ORDER.flatMap((_, c) => times.map((_, r) => ({ r, c }))).find(({ r, c }) => !isBusy(r, c));
    if (free) ({ r: row, c: column } = free);
  }

  function move(event: KeyboardEvent, fromRow: number, fromColumn: number) {
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    // pula as células ocupadas, que não recebem foco
    let r = fromRow + arrow[0];
    let c = fromColumn + arrow[1];
    while (r >= 0 && r < times.length && c >= 0 && c < 7) {
      if (!isBusy(r, c)) {
        setFocus({ row: r, column: c });
        grid.current?.querySelector<HTMLButtonElement>(`[data-cell="${r}-${c}"]`)?.focus();
        return;
      }
      r += arrow[0];
      c += arrow[1];
    }
  }

  return (
    <>
      <p>
        <strong>{formatHours(weeklyFreeMinutes(data, today))} livres por semana</strong>
        <span className="muted"> · clique e arraste para marcar quando você pode estudar. Em cinza: aulas e compromissos.</span>
      </p>
      {!hasEarly && (
        <button type="button" className="button secondary" onClick={() => setNight(!night)}>
          {night ? 'Ocultar madrugada' : 'Mostrar madrugada'}
        </button>
      )}
      <div className="grid" role="group" aria-label="Horários livres para estudar" ref={grid}>
        <span />
        {WEEK_ORDER.map((day) => (
          <span key={day} className="grid-day" aria-hidden="true">
            {WEEKDAY_SHORT[day]}
          </span>
        ))}
        {times.map((start, r) => (
          <div key={start} className="grid-row">
            <span className="grid-time" aria-hidden="true">
              {start % 60 === 0 ? formatClock(start) : ''}
            </span>
            {WEEK_ORDER.map((day, c) => {
              const occupied = isBusy(r, c);
              return (
                <button
                  key={day}
                  type="button"
                  className="cell"
                  data-cell={`${r}-${c}`}
                  disabled={occupied}
                  aria-pressed={isFree(r, c)}
                  aria-label={`${WEEKDAY_LONG[day]}, ${formatClock(start)} às ${formatClock(start + STEP)}${occupied ? ', ocupado' : ''}`}
                  tabIndex={r === row && c === column ? 0 : -1}
                  onFocus={() => setFocus({ row: r, column: c })}
                  onKeyDown={(e) => move(e, r, c)}
                  onPointerDown={(e) => {
                    if (e.button > 0 || occupied) return;
                    e.preventDefault(); // não selecionar texto ao arrastar
                    painting.current = !isFree(r, c);
                    paint(r, c, painting.current);
                  }}
                  onPointerEnter={(e) => {
                    // Se o botão foi solto sem a página saber, passar por cima não pode pintar.
                    if ((e.buttons & 1) === 0) painting.current = null;
                    if (painting.current !== null && !occupied) paint(r, c, painting.current);
                  }}
                  // Cliques do mouse já foram tratados no pointerdown; detail 0 = teclado.
                  onClick={(e) => {
                    if (e.detail === 0) paint(r, c, !isFree(r, c));
                  }}
                />
              );
            })}
          </div>
        ))}
      </div>
    </>
  );
}
