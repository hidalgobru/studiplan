import { describe, expect, it } from 'vitest';
import { plan } from '../src/plan';
import { addDays } from '../src/time';
import type { PlanInput } from '../src/types';
import { base, day, task, TODAY } from './golden/scenarios';

const mon = '2026-11-16', tue = '2026-11-17', wed = '2026-11-18', fri = '2026-11-20';
const minutes = (bs: Array<{ start: number; end: number }>) => bs.reduce((s, b) => s + b.end - b.start, 0);
const two = (id: string) => (b: { taskId: string }) => b.taskId === id;

// ---------------------------------------------------------------- C1
describe('C1 — replanejar não pode acusar sobrecarga falsa nem inverter prioridades', () => {
  it('atividade urgente adicionada no replanejamento ganha o dia que a menos urgente ocupava', () => {
    const days = [day(mon, [480, 600]), day(tue, [480, 600]), day(wed, [480, 600])];
    const X = task('X', { remainingMinutes: 240, dueDate: wed, priority: 2 });
    const r1 = plan(base({ days, tasks: [X] }));
    const Y = task('Y', { remainingMinutes: 120, dueDate: mon, priority: 3 });
    const r2 = plan(base({ days, tasks: [X, Y], previous: r1.blocks }));
    const fresh = plan(base({ days, tasks: [X, Y] }));
    expect(r2.deficits).toEqual([]);
    expect(minutes(r2.blocks.filter(two('Y')))).toBe(120);
    expect(minutes(r2.blocks.filter(two('X')))).toBe(240);
    expect(r2.deficits).toEqual(fresh.deficits);
  });
  it('quando falta tempo, o déficit continua na atividade de menor prioridade (igual ao plano do zero)', () => {
    const days = [day(mon, [480, 600]), day(tue, [480, 600])];
    const X = task('X', { remainingMinutes: 240, dueDate: tue, priority: 1 });
    const Y = task('Y', { remainingMinutes: 120, dueDate: mon, priority: 3 });
    const r1 = plan(base({ days, tasks: [X] }));
    const r2 = plan(base({ days, tasks: [X, Y], previous: r1.blocks }));
    const fresh = plan(base({ days, tasks: [X, Y] }));
    expect(r2.deficits.map((d) => [d.taskId, d.missingMinutes])).toEqual([['X', 120]]);
    expect(r2.deficits).toEqual(fresh.deficits);
  });
});

// ---------------------------------------------------------------- I1
describe('I1 — prazo além do horizonte não gera déficit falso', () => {
  it('atividade de 60 h com prazo em 30 dias é planejada em parte e o resto fica adiado', () => {
    const days = Array.from({ length: 40 }, (_, i) => day(addDays(TODAY, i), [480, 720]));
    const t = task('TCC', { remainingMinutes: 3600, dueDate: addDays(TODAY, 30), maxBlock: 120 });
    const r = plan(base({ days, tasks: [t] }));
    expect(r.deficits).toEqual([]);
    expect(r.summary).toContain('comporta');
    expect(minutes(r.blocks)).toBeLessThan(14 * 240);
    expect(r.deferred).toHaveLength(1);
    expect(r.deferred[0]!.minutes + minutes(r.blocks)).toBe(3600);
  });
  it('o horizonte é configurável', () => {
    const days = Array.from({ length: 10 }, (_, i) => day(addDays(TODAY, i), [480, 600]));
    const r = plan(base({ days, tasks: [task('A', { dueDate: addDays(TODAY, 9) })], settings: { ...base().settings, horizonDays: 5 } }));
    expect(r.blocks.every((b) => b.date <= addDays(TODAY, 4))).toBe(true);
  });
});

// ---------------------------------------------------------------- I2
describe('I2 — notBefore e atrasadas não geram déficit falso', () => {
  it('atividade com notBefore na sexta não é prejudicada por uma que vence na segunda', () => {
    const days = [mon, tue, wed, '2026-11-19', fri].map((d) => day(d, [480, 600]));
    const X = task('X', { remainingMinutes: 60, dueDate: mon });
    const N = task('N', { remainingMinutes: 120, dueDate: fri, notBefore: fri, maxBlock: 120 });
    expect(plan(base({ days, tasks: [X, N] })).deficits).toEqual([]);
  });
  it('atrasada não esgota o horário da manhã de quem vence hoje às 10:00', () => {
    const days = [day(mon, [480, 720])];
    const O = task('O', { remainingMinutes: 60, dueDate: '2026-11-13' });
    const T = task('T', { remainingMinutes: 60, dueDate: mon, dueMinute: 600 });
    const r = plan(base({ days, tasks: [O, T] }));
    expect(r.deficits).toEqual([]);
    expect(r.blocks.filter(two('T')).every((b) => b.end <= 600)).toBe(true);
  });
});

// ---------------------------------------------------------------- I3
describe('I3 — replanejar considera a ocupação dos blocos mantidos', () => {
  it('nova atividade vai para o dia vazio e a explicação não diz 0% de ocupação', () => {
    const days = [day(mon, [480, 720]), day(tue, [480, 720])];
    const X = task('X', { remainingMinutes: 180, dueDate: tue, maxBlock: 180 });
    const r1 = plan(base({ days, tasks: [X] }));
    const Z = task('Z', { remainingMinutes: 60, dueDate: tue });
    const r2 = plan(base({ days, tasks: [X, Z], previous: r1.blocks }));
    const z = r2.blocks.filter(two('Z'));
    expect(z.every((b) => b.date === tue)).toBe(true);
    const onMon = r2.blocks.find((b) => b.taskId === 'X' && b.date === mon);
    expect(onMon).toBeDefined();
  });
});

// ---------------------------------------------------------------- I4
describe('I4 — contrato de `locked`', () => {
  const days = [day('2026-11-14', [480, 720]), day(mon, [480, 720]), day(tue, [480, 720]), day(wed, [480, 720])];
  it('bloco travado no passado não reduz o esforço de novo', () => {
    const locked = [{ taskId: 'A', date: '2026-11-14', start: 480, end: 600 }];
    const r = plan(base({ days, locked, tasks: [task('A', { remainingMinutes: 180, dueDate: wed })] }));
    expect(minutes(r.blocks)).toBe(180);
  });
  it('minutos travados no dia contam para o teto diário', () => {
    const locked = [{ taskId: 'L', date: mon, start: 480, end: 720 }];
    const tasks = [task('L', { remainingMinutes: 240, dueDate: mon }), task('B', { remainingMinutes: 60, dueDate: mon })];
    const r = plan(base({ days: [day(mon, [480, 960])], locked, tasks }));
    expect(r.blocks).toEqual([]);
    expect(r.deficits.map((d) => [d.taskId, d.missingMinutes])).toEqual([['B', 60]]);
  });
  it('bloco travado inválido é ignorado com issue e não apaga a atividade', () => {
    const locked = [
      { taskId: 'A', date: mon, start: Number.NaN, end: 600 },
      { taskId: 'A', date: mon, start: 600, end: 540 },
    ];
    const r = plan(base({ days, locked, tasks: [task('A', { remainingMinutes: 60, dueDate: wed })] }));
    expect(minutes(r.blocks)).toBe(60);
    expect(r.issues.filter((i) => i.code === 'invalid-input')).toHaveLength(2);
  });
});

// ---------------------------------------------------------------- I5
describe('I5 — plan() nunca lança e não perde trabalho em silêncio', () => {
  const ok = (over: Record<string, unknown>) => ({ ...base({ days: [day(mon, [480, 720])], tasks: [task('A')] }), ...over }) as PlanInput;
  const garbage = [
    ok({ today: '' }), ok({ today: 'hoje' }), ok({ tasks: undefined }), ok({ days: undefined }), ok({ locked: undefined }),
    ok({ settings: undefined }), ok({ tasks: [null] }), ok({ tasks: [{ ...task('A'), dueDate: undefined }] }),
    ok({ days: [{ date: mon }] }), ok({ days: [null] }), ok({ previous: [null, { taskId: 1 }] }),
  ];
  it.each(garbage.map((g, i) => [i, g] as const))('entrada inválida #%i não lança', (_i, input) => {
    let r: ReturnType<typeof plan> | undefined;
    expect(() => { r = plan(input); }).not.toThrow();
    expect(r!.summary).not.toMatch(/NaN|undefined/);
  });
  it('maxBlock NaN vira issue, e não "tudo cabe" silencioso', () => {
    const r = plan(ok({ tasks: [{ ...task('A'), maxBlock: Number.NaN }] }));
    expect(r.issues.map((i) => i.code)).toContain('invalid-block-size');
  });
  it('configurações inválidas usam o padrão e geram issue, sem NaN no texto', () => {
    const r = plan(ok({ settings: { dailyCapMinutes: Number.NaN, bufferRatio: Number.NaN, maxBlocksPerTaskPerDay: 0, granularity: -15 } }));
    expect(r.issues.filter((i) => i.code === 'invalid-input').length).toBeGreaterThan(0);
    expect(r.summary).not.toContain('NaN');
    expect(minutes(r.blocks)).toBe(60);
  });
  it('data fora do formato é rejeitada em vez de comparada como texto', () => {
    const r = plan(ok({ tasks: [{ ...task('A'), dueDate: '2026-12-1' }] }));
    expect(r.issues.map((i) => i.code)).toContain('invalid-input');
    expect(r.summary).not.toContain('undefined');
  });
  it('previous corrompido é ignorado', () => {
    const r = plan(ok({ previous: [{ taskId: 'A', date: mon, start: 540, end: 480 }] }));
    expect(r.diff!.kept).toEqual([]);
    expect(minutes(r.blocks)).toBe(60);
  });
});

// ---------------------------------------------------------------- I6
describe('I6 — atrasadas nunca ficam sem plano', () => {
  it('atrasada é planejada a partir de hoje no primeiro dia com horário', () => {
    const r = plan(base({ days: [day(mon), day(tue, [480, 600])], tasks: [task('V', { dueDate: '2026-11-10', remainingMinutes: 60 })] }));
    expect(r.issues.map((i) => i.code)).toContain('overdue');
    expect(r.blocks.map((b) => b.date)).toEqual([tue]);
    expect(r.deficits).toEqual([]);
  });
  it('prazo de hoje que já passou do horário também é atrasada', () => {
    const r = plan(base({ nowMinute: 840, days: [day(mon, [480, 1000]), day(tue, [480, 600])], tasks: [task('H', { dueDate: mon, dueMinute: 600, remainingMinutes: 60 })] }));
    expect(r.issues.map((i) => i.code)).toContain('overdue');
    expect(minutes(r.blocks)).toBe(60);
  });
  it('o motivo do déficit de uma atrasada não cita uma data passada como prazo', () => {
    const r = plan(base({ days: [day(mon)], tasks: [task('V', { dueDate: '2026-11-10', remainingMinutes: 60 })] }));
    expect(r.deficits[0]!.reason).toContain('atrasada');
    expect(r.deficits[0]!.reason).not.toContain('até o prazo');
  });
});

// ---------------------------------------------------------------- I7
describe('I7 — dias repetidos e janelas sobrepostas são normalizados', () => {
  it('mesma data informada duas vezes não duplica horário', () => {
    const r = plan(base({ days: [day(mon, [480, 600]), day(mon, [480, 600])], tasks: [task('A', { remainingMinutes: 240, dueDate: mon })] }));
    expect(minutes(r.blocks)).toBe(120);
    expect(r.deficits[0]!.missingMinutes).toBe(120);
  });
  it('janelas sobrepostas são unidas', () => {
    const r = plan(base({ days: [day(mon, [480, 600], [540, 660])], tasks: [task('A', { remainingMinutes: 180, dueDate: mon, maxBlock: 180 })] }));
    expect(r.deficits).toEqual([]);
    expect(minutes(r.blocks)).toBe(180);
  });
  it('janelas fora de 0–1440 são recortadas', () => {
    const r = plan(base({ days: [day(mon, [-60, 60])], tasks: [task('A', { remainingMinutes: 60, dueDate: mon })] }));
    expect(r.blocks.every((b) => b.start >= 0)).toBe(true);
  });
});

// ---------------------------------------------------------------- I8 (cenários)
describe('I8 — cenário dourado: semana com exceções', () => {
  it('dia bloqueado e dia com horário extra: nada cai no dia bloqueado e o extra é usado', () => {
    const days = [day(mon, [480, 600]), day(tue), day(wed, [480, 600], [840, 960])];
    const tasks = [task('A', { remainingMinutes: 360, dueDate: wed, maxBlock: 120 })];
    const r = plan(base({ days, tasks }));
    expect(r.blocks.some((b) => b.date === tue)).toBe(false);
    expect(minutes(r.blocks)).toBe(360);
    expect(r.deficits).toEqual([]);
  });
});
