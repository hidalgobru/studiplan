// Grade de células de 30 min: pressionar e arrastar pinta ou apaga vários horários de uma vez.
import type { TimeWindow } from '@studiplan/planner';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { formatClock } from '../domain/clock';

const STEP = 30;
const MORNING = 6 * 60; // antes disso é "madrugada", escondida por padrão

const ARROWS: Record<string, [row: number, column: number]> = {
  ArrowUp: [-1, 0],
  ArrowDown: [1, 0],
  ArrowLeft: [0, -1],
  ArrowRight: [0, 1],
};

export function formatHours(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest}` : `${hours} h`;
}

export interface SlotColumn {
  key: string;
  header: string;
  /** Nome falado da coluna, no início do nome de cada célula. */
  name: string;
  free: TimeWindow[];
  busy: TimeWindow[];
  /** Inícios das células com mudança ainda não salva. */
  changed?: number[];
}

export const EARLY_START = MORNING;

interface SlotGridProps {
  columns: SlotColumn[];
  showEarly: boolean;
  readOnly?: boolean;
  onPaint(column: number, window: TimeWindow, free: boolean): void;
  /** Com `night`, quem usa a grade desenha o botão da madrugada em outro lugar. */
  night?: boolean;
}

export function SlotGrid({ columns, showEarly, readOnly = false, onPaint, night: outerNight }: SlotGridProps) {
  const [ownNight, setNight] = useState(false);
  const night = outerNight ?? ownNight;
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

  const first = night || showEarly ? 0 : MORNING;
  const times = Array.from({ length: (1440 - first) / STEP }, (_, i) => first + i * STEP);

  const isFree = (row: number, column: number) =>
    columns[column]!.free.some((w) => w.start <= times[row]! && w.end >= times[row]! + STEP);
  const isBusy = (row: number, column: number) =>
    columns[column]!.busy.some((w) => w.start < times[row]! + STEP && w.end > times[row]!);
  const paint = (row: number, column: number, value: boolean) => {
    if (!readOnly) onPaint(column, { start: times[row]!, end: times[row]! + STEP }, value);
  };

  // Só uma célula fica no caminho do Tab; as setas andam entre elas.
  let row = Math.min(focus.row, times.length - 1);
  let column = Math.min(focus.column, columns.length - 1);
  if (isBusy(row, column)) {
    // célula ocupada não recebe foco: usa a primeira livre, para a grade não sumir do teclado
    const free = columns.flatMap((_, c) => times.map((_, r) => ({ r, c }))).find(({ r, c }) => !isBusy(r, c));
    if (free) ({ r: row, c: column } = free);
  }

  function move(event: KeyboardEvent, fromRow: number, fromColumn: number) {
    const arrow = ARROWS[event.key];
    if (!arrow) return;
    event.preventDefault();
    // pula as células ocupadas, que não recebem foco
    let r = fromRow + arrow[0];
    let c = fromColumn + arrow[1];
    while (r >= 0 && r < times.length && c >= 0 && c < columns.length) {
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
      {!showEarly && outerNight === undefined && (
        <button type="button" className="button secondary" onClick={() => setNight(!night)}>
          {night ? 'Ocultar madrugada' : 'Mostrar madrugada'}
        </button>
      )}
      <div className="grid" role="group" aria-label="Horários livres para estudar" ref={grid}>
        <span />
        {columns.map((col) => (
          <span key={col.key} className="grid-day" aria-hidden="true">
            {col.header}
          </span>
        ))}
        {times.map((start, r) => (
          <div key={start} className="grid-row">
            <span className="grid-time" aria-hidden="true">
              {start % 60 === 0 ? formatClock(start) : ''}
            </span>
            {columns.map((col, c) => {
              const occupied = isBusy(r, c);
              const changed = col.changed?.includes(start) ?? false;
              return (
                <button
                  key={col.key}
                  type="button"
                  className={changed ? 'cell changed' : 'cell'}
                  data-cell={`${r}-${c}`}
                  disabled={occupied}
                  aria-disabled={readOnly || undefined}
                  aria-pressed={isFree(r, c)}
                  aria-label={`${col.name}, ${formatClock(start)} às ${formatClock(start + STEP)}${occupied ? ', ocupado' : ''}${changed ? ', não salvo' : ''}`}
                  tabIndex={r === row && c === column ? 0 : -1}
                  onFocus={() => setFocus({ row: r, column: c })}
                  onKeyDown={(e) => move(e, r, c)}
                  onPointerDown={(e) => {
                    if (e.button > 0 || occupied || readOnly) return;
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
