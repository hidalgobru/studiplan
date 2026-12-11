// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { emptyData, parseData, serializeData, weekStartOf, type AppData } from '../src/data/schema';

const kindOf = (data: unknown) => parseData(JSON.stringify(data)).kind;
const block = { id: 'b', taskId: 't', date: '2026-11-16', start: 480, end: 540, explanation: '', status: 'planned', locked: false };
const period = { id: 'p', name: '2026.2', startDate: '2026-08-01', endDate: '2026-12-15' };
const task = {
  id: 't', courseId: null, title: 'Lista', kind: 'assignment', dueDate: '2026-11-20', dueMinute: 1440,
  priority: 2, estimatedMinutes: 60, status: 'open', createdAt: '2026-11-16T10:00:00.000Z', completedAt: null,
};
const withData = (extra: Partial<Record<keyof AppData, unknown>>) => ({ ...emptyData(), ...extra });

describe('formato dos dados', () => {
  it('começa vazio, com os padrões do design', () => {
    expect(emptyData().settings).toEqual({ dailyCapMinutes: 240, bufferRatio: 0.2, horizonDays: 14, marginMinutes: 1440 });
    expect(emptyData().onboardingCompletedAt).toBeNull();
  });
  it('começo da semana: ausente vale segunda; só domingo ou segunda', () => {
    expect(weekStartOf(emptyData())).toBe(1);
    expect(weekStartOf({ ...emptyData(), settings: { ...emptyData().settings, weekStart: 0 } })).toBe(0);
    expect(parseData(serializeData(emptyData())).kind).toBe('ok');
    const raw = JSON.parse(serializeData(emptyData()));
    raw.settings.weekStart = 2;
    expect(parseData(JSON.stringify(raw)).kind).not.toBe('ok');
  });
  it('ida e volta mantém os dados', () => {
    const full = withData({ periods: [period], tasks: [task], blocks: [block] });
    expect(parseData(serializeData(emptyData()))).toEqual({ kind: 'ok', data: emptyData() });
    expect(parseData(JSON.stringify(full))).toEqual({ kind: 'ok', data: full });
  });
  it.each(['', '{', '[]', 'null'])('texto %j é inválido', (text) => {
    expect(parseData(text)).toEqual({ kind: 'invalid' });
  });
  it('versão mais nova é reconhecida mesmo sem entender o resto', () => {
    expect(kindOf({ schemaVersion: 2, qualquer: 'coisa' })).toBe('newer');
  });
  it('rejeita bloco que termina antes de começar', () => {
    expect(kindOf(withData({ blocks: [{ ...block, end: 480 }] }))).toBe('invalid');
  });
  it('rejeita data que não existe', () => {
    expect(kindOf(withData({ tasks: [{ ...task, dueDate: '2026-02-30' }] }))).toBe('invalid');
  });
  it('rejeita período que termina antes de começar', () => {
    expect(kindOf(withData({ periods: [{ ...period, endDate: period.startDate }] }))).toBe('invalid');
  });
  it('rejeita ids repetidos na mesma lista', () => {
    expect(kindOf(withData({ tasks: [task, task] }))).toBe('invalid');
  });
  it('aceita referência a matéria que não existe mais', () => {
    expect(kindOf(withData({ tasks: [{ ...task, courseId: 'sumiu' }] }))).toBe('ok');
  });
});

describe('campos que esta versão não conhece', () => {
  it('sobrevivem à leitura e à gravação', () => {
    const future = { ...withData({ periods: [{ ...period, novo: 1 }] }), outraCoisa: ['x'] };
    const parsed = parseData(JSON.stringify(future));
    if (parsed.kind !== 'ok') throw new Error(parsed.kind);
    expect(JSON.parse(serializeData(parsed.data))).toEqual(future);
  });
});
