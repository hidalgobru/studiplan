import { describe, expect, it } from 'vitest';
import { emptyData } from '../src/data/schema';
import { weekdayOfDate } from '../src/domain/dates';
import { busyOn, freeOn, hasAdjustments, hasStudyTime, resetWeek, saveEveryWeek, saveThisWeek, weekDates } from '../src/domain/weekGrid';

const rule = { weekday: 3, start: 960, end: 1020 }; // quarta 16:00–17:00
const base = { ...emptyData(), availabilityRules: [rule] };
const slot = (date: string, start: number, free: boolean) => ({ date, start, end: start + 30, free });
const today = '2026-12-02';

describe('grade por semana', () => {
  it('datas da semana e dia da semana', () => {
    expect(weekDates('2026-11-30')).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(weekdayOfDate('2026-12-02')).toBe(3);
  });
  it('compromissos da data', () => {
    const data = { ...base, commitments: [{ id: 'c', title: 'x', kind: 'other' as const, weekdays: [3], start: 480, end: 540, until: '2026-12-05' }] };
    expect(busyOn(data, '2026-12-02')).toEqual([{ start: 480, end: 540 }]);
    expect(busyOn(data, '2026-12-09')).toEqual([]);
  });
  it('só nesta semana: liberar vira extra e apagar a rotina vira bloqueio', () => {
    const r = saveThisWeek(base, [slot('2026-12-03', 480, true), slot('2026-12-02', 960, false)], today);
    expect(r.availabilityRules).toEqual([rule]);
    expect(r.availabilityExceptions).toEqual([
      { date: '2026-12-02', kind: 'blocked', start: 960, end: 990 },
      { date: '2026-12-03', kind: 'extra', start: 480, end: 510 },
    ]);
    expect(freeOn(r, '2026-12-02')).toEqual([{ start: 990, end: 1020 }]);
    expect(freeOn(r, '2026-12-09')).toEqual([{ start: 960, end: 1020 }]);
  });
  it('voltar ao valor da rotina remove o ajuste', () => {
    const adjusted = saveThisWeek(base, [slot('2026-12-02', 960, false)], today);
    expect(saveThisWeek(adjusted, [slot('2026-12-02', 960, true)], today).availabilityExceptions).toEqual([]);
  });
  it('dias anteriores a hoje não recebem ajuste', () => {
    const r = saveThisWeek(base, [slot('2026-12-01', 480, true), slot('2026-12-04', 480, true)], today);
    expect(r.availabilityExceptions.map((e) => e.date)).toEqual(['2026-12-04']);
  });
  it('todas as semanas: muda a rotina e limpa só a mesma célula, da semana atual em diante', () => {
    const same = { kind: 'blocked' as const, start: 960, end: 990 };
    const other = { date: '2026-12-09', kind: 'extra' as const, start: 480, end: 510 };
    const data = { ...base, availabilityExceptions: [{ date: '2026-11-25', ...same }, { date: '2026-12-09', ...same }, other] };
    const r = saveEveryWeek(data, [slot('2026-12-02', 960, true)], today);
    expect(r.availabilityExceptions).toEqual([{ date: '2026-11-25', ...same }, other]);
    expect(saveEveryWeek(base, [slot('2026-12-01', 480, true)], today).availabilityRules).toContainEqual({ weekday: 2, start: 480, end: 510 });
  });
  it('todas as semanas com início no domingo: o domingo desta semana também é limpo', () => {
    const sundayRule = { weekday: 0, start: 960, end: 1020 };
    const blocked = { date: '2026-12-06', kind: 'blocked' as const, start: 960, end: 990 };
    const data = { ...emptyData(), availabilityRules: [sundayRule], availabilityExceptions: [blocked] };
    const change = [slot('2026-12-13', 960, true)];
    const sunday = { ...data, settings: { ...data.settings, weekStart: 0 as const } };
    expect(saveEveryWeek(sunday, change, '2026-12-07').availabilityExceptions).toEqual([]);
    expect(saveEveryWeek(data, change, '2026-12-07').availabilityExceptions).toEqual([blocked]);
  });
  it('bloqueio de dia inteiro continua no resto do dia', () => {
    const data = { ...base, availabilityExceptions: [{ date: '2026-12-02', kind: 'blocked' as const }] };
    expect(freeOn(saveThisWeek(data, [slot('2026-12-02', 960, true)], today), '2026-12-02')).toEqual([{ start: 960, end: 990 }]);
  });
  it('extra sem horário é ignorado, como no planner', () => {
    const data = { ...emptyData(), availabilityExceptions: [{ date: '2026-12-03', kind: 'extra' as const }] };
    expect(freeOn(data, '2026-12-03')).toEqual([]);
    expect(hasStudyTime(data, today)).toBe(false);
    const saved = saveThisWeek(data, [slot('2026-12-03', 480, true)], today);
    expect(saved.availabilityExceptions).toEqual([{ date: '2026-12-03', kind: 'extra', start: 480, end: 510 }]);
    expect(saveEveryWeek(data, [slot('2026-12-03', 480, true)], today).availabilityExceptions).not.toContainEqual(
      expect.objectContaining({ start: 0, end: 1440 }),
    );
  });
  it('ajustes da semana, volta à rotina e se há horário', () => {
    const r = saveThisWeek(base, [slot('2026-12-03', 480, true)], today);
    expect(hasAdjustments(r, '2026-11-30')).toBe(true);
    expect(hasAdjustments(r, '2026-12-07')).toBe(false);
    expect(resetWeek(r, '2026-11-30').availabilityExceptions).toEqual([]);
    expect(hasStudyTime(emptyData(), today)).toBe(false);
    expect(hasStudyTime({ ...r, availabilityRules: [] }, today)).toBe(true);
    expect(hasStudyTime({ ...r, availabilityRules: [] }, '2026-12-04')).toBe(false);
  });
});
