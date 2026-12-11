// Grade da rotina semanal (boas-vindas): cada clique grava na hora.
import type { TimeWindow } from '@studiplan/planner';
import { weekStartOf, type AppData } from '../data/schema';
import { busyWindows, freeWindows, weeklyFreeMinutes } from '../domain/availability';
import { weekOrder, WEEKDAY_LONG, WEEKDAY_SHORT } from '../domain/clock';
import { EARLY_START, formatHours, SlotGrid } from './SlotGrid';

export const PAINT_HINT = 'Clique para marcar ou desmarcar; arraste para marcar vários de uma vez.';

interface GridProps {
  data: AppData;
  today: string;
  onPaint(weekday: number, window: TimeWindow, free: boolean): void;
}

export function AvailabilityGrid({ data, today, onPaint }: GridProps) {
  const order = weekOrder(weekStartOf(data));
  const columns = order.map((day) => ({
    key: String(day),
    header: WEEKDAY_SHORT[day]!,
    name: WEEKDAY_LONG[day]!,
    free: freeWindows(data, day),
    busy: busyWindows(data, day, today),
  }));
  return (
    <>
      <p>
        <strong>{formatHours(weeklyFreeMinutes(data, today))} livres por semana</strong>
        <span className="muted"> · {PAINT_HINT} Em cinza: aulas e compromissos.</span>
      </p>
      <SlotGrid
        columns={columns}
        showEarly={data.availabilityRules.some((r) => r.start < EARLY_START)}
        onPaint={(column, window, free) => onPaint(order[column]!, window, free)}
      />
    </>
  );
}
