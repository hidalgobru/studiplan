// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { formatClock, parseEnd, parseStart, validateTimes, weekOrder, WEEKDAY_LONG, WEEKDAY_SHORT } from '../src/domain/clock';

describe('horários', () => {
  it('converte nos dois sentidos', () => {
    expect(parseStart('08:30')).toBe(510);
    expect(parseStart('00:00')).toBe(0);
    expect(parseEnd('00:00')).toBe(1440);
    expect(formatClock(510)).toBe('08:30');
    expect(formatClock(1440)).toBe('00:00');
  });
  it.each(['', '24:00', '8h', '12:60'])('%j é inválido', (text) => {
    expect(parseStart(text)).toBeNull();
    expect(parseEnd(text)).toBeNull();
  });
  it('a semana é mostrada a partir de segunda', () => {
    expect(weekOrder()).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(weekOrder(0)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(WEEKDAY_SHORT[0]).toBe('Dom');
    expect(WEEKDAY_LONG[1]).toBe('segunda');
    expect(WEEKDAY_LONG[0]).toBe('domingo');
  });
  it('valida início e fim', () => {
    expect(validateTimes('', '')).toEqual({ start: 'Informe o início.', end: 'Informe o fim.' });
    expect(validateTimes('10:00', '10:00')).toEqual({ end: 'O fim precisa ser depois do início.' });
    expect(validateTimes('22:00', '02:00')).toEqual({ end: 'O fim precisa ser depois do início.' });
    expect(validateTimes('22:00', '00:00')).toEqual({});
  });
});
