import { describe, expect, it } from 'vitest';
import { buildCapacity } from '../src/capacity';
import { DEFAULT_SETTINGS, type Block, type DayAvailability, type PlanInput, type PlannerSettings } from '../src/types';

const day = (date: string, ...w: Array<[number, number]>): DayAvailability => ({
  date,
  windows: w.map(([start, end]) => ({ start, end })),
});
const input = (
  days: DayAvailability[],
  over: { settings?: Partial<PlannerSettings>; locked?: Block[]; nowMinute?: number; today?: string } = {},
): PlanInput => ({
  today: over.today ?? '2026-11-16',
  nowMinute: over.nowMinute ?? 0,
  days,
  tasks: [],
  locked: over.locked ?? [],
  settings: { ...DEFAULT_SETTINGS, ...over.settings },
});

describe('buildCapacity', () => {
  it('aplica o buffer e arredonda para baixo na grade', () => {
    const [d] = buildCapacity(input([day('2026-11-16', [480, 600])]));
    expect(d).toMatchObject({ date: '2026-11-16', rawMinutes: 120, netMinutes: 90 });
  });
  it('aplica o teto diário', () => {
    const [d] = buildCapacity(input([day('2026-11-16', [480, 960])], { settings: { bufferRatio: 0 } }));
    expect(d?.rawMinutes).toBe(480);
    expect(d?.netMinutes).toBe(240);
  });
  it('desconta blocos travados', () => {
    const locked: Block[] = [{ taskId: 'x', date: '2026-11-16', start: 540, end: 600 }];
    const [d] = buildCapacity(input([day('2026-11-16', [480, 600])], { locked, settings: { bufferRatio: 0 } }));
    expect(d?.free).toEqual([{ start: 480, end: 540 }]);
    expect(d?.rawMinutes).toBe(60);
  });
  it('remove o que já passou hoje (nowMinute)', () => {
    const [d] = buildCapacity(input([day('2026-11-16', [480, 720])], { nowMinute: 600, settings: { bufferRatio: 0 } }));
    expect(d?.free).toEqual([{ start: 600, end: 720 }]);
  });
  it('alinha janelas fora da grade', () => {
    const [d] = buildCapacity(input([day('2026-11-16', [490, 700])], { settings: { bufferRatio: 0 } }));
    expect(d?.free).toEqual([{ start: 495, end: 690 }]);
  });
  it('omite dias anteriores a hoje e ordena por data', () => {
    const r = buildCapacity(input([day('2026-11-18', [480, 600]), day('2026-11-15', [480, 600]), day('2026-11-17', [480, 600])]));
    expect(r.map((d) => d.date)).toEqual(['2026-11-17', '2026-11-18']);
  });
  it('dia sem janelas tem capacidade zero', () => {
    const [d] = buildCapacity(input([day('2026-11-16')]));
    expect(d).toMatchObject({ free: [], rawMinutes: 0, netMinutes: 0 });
  });
  it('respeita o horizonte', () => {
    const r = buildCapacity(input([day('2026-11-16', [480, 600]), day('2026-11-30', [480, 600])]), 14);
    expect(r.map((d) => d.date)).toEqual(['2026-11-16']);
  });
});
