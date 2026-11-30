import { describe, expect, it } from 'vitest';
import { commitmentsOn, expandAvailability, type ExpandInput } from '../src/availability';
import { weekdayOf } from '../src/time';

const mon = '2026-11-16';
const tue = '2026-11-17';
const rules = [
  { weekday: 1, start: 480, end: 720 },
  { weekday: 2, start: 840, end: 960 },
];
const run = (over: Partial<ExpandInput> = {}) =>
  expandAvailability({ from: mon, days: 2, rules, commitments: [], exceptions: [], ...over });
const aula = { id: 'a', title: 'Aula', kind: 'class' as const, start: 540, end: 600, weekdays: [1] };
const consulta = { id: 'c', title: 'Consulta', kind: 'other' as const, start: 840, end: 900, date: tue };

describe('weekdayOf', () => {
  it('0 é domingo', () => {
    expect(weekdayOf('2026-11-15')).toBe(0);
    expect(weekdayOf(mon)).toBe(1);
  });
});

describe('expandAvailability', () => {
  it('aplica a grade semanal', () => {
    expect(run()).toEqual([
      { date: mon, windows: [{ start: 480, end: 720 }] },
      { date: tue, windows: [{ start: 840, end: 960 }] },
    ]);
  });
  it('desconta compromisso semanal', () => {
    expect(run({ commitments: [aula] })[0]!.windows).toEqual([
      { start: 480, end: 540 },
      { start: 600, end: 720 },
    ]);
  });
  it('respeita from/until, inclusive', () => {
    expect(run({ commitments: [{ ...aula, from: tue }] })[0]!.windows).toEqual([{ start: 480, end: 720 }]);
    expect(run({ commitments: [{ ...aula, until: mon }] })[0]!.windows).toHaveLength(2);
  });
  it('desconta compromisso pontual só na data', () => {
    expect(run({ commitments: [consulta] })[1]!.windows).toEqual([{ start: 900, end: 960 }]);
    expect(run({ commitments: [consulta] })[0]!.windows).toEqual([{ start: 480, end: 720 }]);
  });
  it('bloqueio sem horário zera o dia', () => {
    expect(run({ exceptions: [{ date: mon, kind: 'blocked' }] })[0]!.windows).toEqual([]);
  });
  it('extra soma; bloqueio vence extra; compromisso vence extra', () => {
    const extra = { date: mon, kind: 'extra' as const, start: 1080, end: 1200 };
    expect(run({ exceptions: [extra] })[0]!.windows).toContainEqual({ start: 1080, end: 1200 });
    expect(run({ exceptions: [extra, { date: mon, kind: 'blocked', start: 1080, end: 1200 }] })[0]!.windows).toEqual([
      { start: 480, end: 720 },
    ]);
    expect(run({ exceptions: [extra], commitments: [{ ...aula, start: 1080, end: 1200 }] })[0]!.windows).toEqual([
      { start: 480, end: 720 },
    ]);
  });
  it('ignora dados inválidos sem lançar', () => {
    const bad = [{ ...aula, weekdays: [] }, { ...aula, start: 700, end: 600 }, { ...aula, from: tue, until: mon }, null];
    expect(run({ commitments: bad as never })[0]!.windows).toEqual([{ start: 480, end: 720 }]);
    expect(expandAvailability({ from: 'x', days: 2, rules, commitments: [], exceptions: [] })).toEqual([]);
    expect(() => expandAvailability(null as never)).not.toThrow();
  });
});

describe('commitmentsOn', () => {
  it('devolve os que valem na data, por início', () => {
    const cedo = { id: 'z', title: 'Cedo', kind: 'other' as const, start: 400, end: 450, weekdays: [1] };
    expect(commitmentsOn(mon, [aula, consulta, cedo]).map((c) => c.id)).toEqual(['z', 'a']);
  });
});
