import { describe, expect, it } from 'vitest';
import { plan } from '../src/plan';
import { base, day, DAYS, elevenForEight, task } from './golden/scenarios';

const minutes = (bs: Array<{ start: number; end: number }>) => bs.reduce((s, b) => s + b.end - b.start, 0);

describe('plan — cenário dourado 11 h para 8 h', () => {
  const r = plan(elevenForEight());
  it('agenda as 8 h disponíveis e aponta 3 h de déficit na atividade de menor prioridade', () => {
    expect(minutes(r.blocks)).toBe(480);
    expect(r.deficits).toHaveLength(1);
    expect(r.deficits[0]).toMatchObject({ taskId: 'Lista', missingMinutes: 180, dueDate: '2026-11-20' });
  });
  it('nunca passa de 120 min por dia', () => {
    for (const d of DAYS) expect(minutes(r.blocks.filter((b) => b.date === d))).toBeLessThanOrEqual(120);
  });
  it('oferece alternativas e explica em pt-BR', () => {
    expect(r.alternatives).toContainEqual(expect.objectContaining({ kind: 'free-time', minutes: 180 }));
    expect(r.summary).toContain('3 h');
    expect(r.summary).toContain('Lista');
  });
  it('é determinística', () => {
    expect(plan(elevenForEight())).toEqual(r);
  });
  it('saída completa versionada (snapshot): qualquer mudança de comportamento aparece no diff', () => {
    expect(r).toMatchSnapshot();
  });
});

describe('plan — outros cenários', () => {
  const week = DAYS.map((d) => day(d, [480, 720]));

  it('sem atividades: resultado vazio e coerente', () => {
    const r = plan(base({ days: week }));
    expect(r).toMatchObject({ blocks: [], deficits: [], alternatives: [], issues: [] });
    expect(r.summary).toContain('Nenhuma atividade');
  });
  it('sem disponibilidade: todo o esforço vira déficit e há issue no-availability', () => {
    const r = plan(base({ days: DAYS.map((d) => day(d)), tasks: [task('A', { remainingMinutes: 60, dueDate: '2026-11-18' })] }));
    expect(r.blocks).toEqual([]);
    expect(r.deficits[0]).toMatchObject({ taskId: 'A', missingMinutes: 60 });
    expect(r.issues.map((i) => i.code)).toContain('no-availability');
  });
  it('sem nenhum dia informado também não lança', () => {
    const r = plan(base({ days: [], tasks: [task('A')] }));
    expect(r.deficits[0]).toMatchObject({ missingMinutes: 60 });
  });
  it('atividade vencida é planejada hoje e sinalizada como overdue', () => {
    const r = plan(base({ days: week, tasks: [task('V', { dueDate: '2026-11-10', remainingMinutes: 90 })] }));
    expect(r.issues.map((i) => i.code)).toContain('overdue');
    expect(minutes(r.blocks)).toBe(90);
    expect(r.blocks.every((b) => b.date === '2026-11-16')).toBe(true);
  });
  it('tudo cabe: sem déficits e resumo positivo', () => {
    const r = plan(base({ days: week, tasks: [task('A', { remainingMinutes: 120 })] }));
    expect(r.deficits).toEqual([]);
    expect(r.summary).toContain('comporta');
  });
  it('prazos coincidentes com capacidade suficiente ficam espalhados em mais de um dia', () => {
    const tasks = ['A', 'B', 'C'].map((id) => task(id, { dueDate: '2026-11-20', remainingMinutes: 120 }));
    const r = plan(base({ days: week, tasks }));
    expect(r.deficits).toEqual([]);
    expect(new Set(r.blocks.map((b) => b.date)).size).toBeGreaterThan(1);
    expect(minutes(r.blocks)).toBe(360);
  });
  it('blocos travados reduzem o esforço a planejar e ocupam a agenda', () => {
    const locked = [{ taskId: 'A', date: '2026-11-16', start: 480, end: 540 }];
    const r = plan(base({ days: week, locked, tasks: [task('A', { remainingMinutes: 120, dueDate: '2026-11-16' })] }));
    expect(minutes(r.blocks)).toBe(60);
    expect(r.blocks.every((b) => b.start >= 540)).toBe(true);
  });
  it('ignora atividade concluída e id duplicado sem lançar', () => {
    const r = plan(base({ days: week, tasks: [task('A', { remainingMinutes: 0 }), task('B'), task('B', { title: 'repetida' })] }));
    expect(r.issues.map((i) => i.code)).toEqual(['duplicate-id']);
    expect(minutes(r.blocks)).toBe(60);
  });
});
