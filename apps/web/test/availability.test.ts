// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { emptyData, type AppData, type StoredCommitment } from '../src/data/schema';
import { busyWindows, freeWindows, setFree, weeklyFreeMinutes } from '../src/domain/availability';

const today = '2026-11-30';
const rule = (weekday: number, start: number, end: number) => ({ weekday, start, end });
const commitment = (extra: Partial<StoredCommitment>): StoredCommitment => ({
  id: 'c', title: 'x', kind: 'other', start: 540, end: 600, weekdays: [1], ...extra,
});
const withData = (extra: Partial<AppData>): AppData => ({ ...emptyData(), ...extra });

describe('pintar horários livres', () => {
  it('trechos vizinhos viram um só', () => {
    expect(setFree([rule(1, 480, 510)], 1, { start: 510, end: 540 }, true)).toEqual([rule(1, 480, 540)]);
  });
  it('apagar o meio divide em dois', () => {
    expect(setFree([rule(1, 480, 600)], 1, { start: 510, end: 540 }, false)).toEqual([rule(1, 480, 510), rule(1, 540, 600)]);
  });
  it('não toca nos outros dias nem arredonda horários quebrados', () => {
    const rules = [rule(2, 487, 593)];
    expect(setFree(rules, 1, { start: 480, end: 510 }, true)).toEqual([rule(1, 480, 510), rule(2, 487, 593)]);
    expect(setFree(rules, 2, { start: 600, end: 630 }, true)).toEqual([rule(2, 487, 593), rule(2, 600, 630)]);
  });
});

describe('ocupado e total', () => {
  const painted = { availabilityRules: [rule(1, 480, 720)] };

  it('compromisso sobre horário pintado desconta; sem ele, o total volta', () => {
    const data = withData({ ...painted, commitments: [commitment({})] });
    expect(freeWindows(data, 1)).toEqual([{ start: 480, end: 720 }]);
    expect(busyWindows(data, 1, today)).toEqual([{ start: 540, end: 600 }]);
    expect(weeklyFreeMinutes(data, today)).toBe(180);
    expect(weeklyFreeMinutes({ ...data, commitments: [] }, today)).toBe(240);
  });
  it('vencido e pontual não ocupam a grade', () => {
    const data = withData({
      ...painted,
      commitments: [commitment({ id: 'a', until: '2026-11-29' }), commitment({ id: 'b', weekdays: undefined, date: '2026-12-07' })],
    });
    expect(busyWindows(data, 1, today)).toEqual([]);
  });
  it('aula de período que ainda não começou já ocupa', () => {
    const data = withData({ ...painted, commitments: [commitment({ kind: 'class', from: '2027-02-01', until: '2027-07-01' })] });
    expect(busyWindows(data, 1, today)).toEqual([{ start: 540, end: 600 }]);
  });
});
