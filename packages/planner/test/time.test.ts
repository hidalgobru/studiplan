import { describe, expect, it } from 'vitest';
import { alignWindow, compareDates, subtractWindows, windowLength } from '../src/time';

describe('subtractWindows', () => {
  it('divide a janela quando o ocupado está no meio', () => {
    expect(subtractWindows([{ start: 480, end: 720 }], [{ start: 540, end: 600 }])).toEqual([
      { start: 480, end: 540 },
      { start: 600, end: 720 },
    ]);
  });
  it('devolve vazio quando o ocupado cobre tudo', () => {
    expect(subtractWindows([{ start: 480, end: 720 }], [{ start: 400, end: 800 }])).toEqual([]);
  });
  it('corta só a borda quando o ocupado sobrepõe a borda', () => {
    expect(subtractWindows([{ start: 480, end: 720 }], [{ start: 700, end: 800 }])).toEqual([
      { start: 480, end: 700 },
    ]);
    expect(subtractWindows([{ start: 480, end: 720 }], [{ start: 400, end: 500 }])).toEqual([
      { start: 500, end: 720 },
    ]);
  });
  it('ignora ocupados que não tocam a janela', () => {
    expect(subtractWindows([{ start: 480, end: 720 }], [{ start: 0, end: 100 }])).toEqual([
      { start: 480, end: 720 },
    ]);
  });
});

describe('alignWindow', () => {
  it('arredonda o início para cima e o fim para baixo', () => {
    expect(alignWindow({ start: 490, end: 700 }, 15)).toEqual({ start: 495, end: 690 });
  });
  it('devolve null quando a janela alinhada fica vazia', () => {
    expect(alignWindow({ start: 490, end: 500 }, 15)).toBeNull();
  });
});

describe('compareDates e windowLength', () => {
  it('compara datas ISO', () => {
    expect(compareDates('2026-11-16', '2026-11-17')).toBeLessThan(0);
    expect(compareDates('2026-11-16', '2026-11-16')).toBe(0);
    expect(compareDates('2026-12-01', '2026-11-30')).toBeGreaterThan(0);
  });
  it('mede o comprimento', () => {
    expect(windowLength({ start: 480, end: 600 })).toBe(120);
  });
});

import { addDays } from '../src/time';
describe('addDays', () => {
  it('soma dias atravessando mês e ano', () => {
    expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-11-16', 14)).toBe('2026-11-30');
  });
});

import { formatDayMonth, weekdayName } from '../src/time';
describe('weekdayName e formatDayMonth', () => {
  it('nomeia o dia da semana em pt-BR', () => {
    expect(weekdayName('2026-11-16')).toBe('segunda-feira');
    expect(weekdayName('2026-11-22')).toBe('domingo');
  });
  it('formata dia/mês', () => {
    expect(formatDayMonth('2026-11-05')).toBe('05/11');
  });
});

import { formatMinutes } from '../src/time';
describe('formatMinutes', () => {
  it('formata horas e minutos em pt-BR', () => {
    expect(formatMinutes(180)).toBe('3 h');
    expect(formatMinutes(90)).toBe('1 h 30 min');
    expect(formatMinutes(45)).toBe('45 min');
  });
});
