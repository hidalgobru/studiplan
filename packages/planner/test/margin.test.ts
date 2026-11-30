import { describe, expect, it } from 'vitest';
import { shiftDeadline } from '../src/deadline';
import { plan } from '../src/plan';
import type { PlanTask } from '../src/types';
import { base, day, task } from './golden/scenarios';

const mon = '2026-11-16';
const tue = '2026-11-17';
const wed = '2026-11-18';
const days = [mon, tue, wed].map((d) => day(d, [480, 600]));
const withMargin = (over: Partial<PlanTask> = {}) =>
  task('T', { dueDate: wed, remainingMinutes: 120, marginMinutes: 1440, ...over });

describe('shiftDeadline', () => {
  it('volta 24 h', () => {
    expect(shiftDeadline(wed, 1440, 1440)).toEqual({ date: tue, minute: 1440 });
    expect(shiftDeadline(wed, 840, 1440)).toEqual({ date: tue, minute: 840 });
    expect(shiftDeadline(wed, 840, 0)).toEqual({ date: wed, minute: 840 });
  });
});

describe('folga de segurança antes da entrega', () => {
  it('havendo espaço, termina antes da folga', () => {
    const r = plan(base({ days, tasks: [withMargin()] }));
    expect(r.blocks.every((b) => b.date < wed)).toBe(true);
    expect(r.noMargin).toEqual([]);
  });
  it('sem espaço, usa a folga, marca "sem folga" e não gera déficit', () => {
    const r = plan(base({ days, tasks: [withMargin({ remainingMinutes: 360 })] }));
    expect(r.deficits).toEqual([]);
    expect(r.noMargin).toEqual(['T']);
    expect(r.blocks.filter((b) => b.noMargin).map((b) => b.date)).toEqual([wed]);
    expect(r.blocks.find((b) => b.noMargin)!.explanation).toContain('sem a folga de segurança');
  });
  it('prazo a menos de 24 h: tudo entra na folga, sem déficit', () => {
    const r = plan(base({ days, tasks: [withMargin({ dueDate: mon })] }));
    expect(r.deficits).toEqual([]);
    expect(r.blocks.every((b) => b.noMargin)).toBe(true);
  });
  it('sem marginMinutes nenhum bloco é marcado', () => {
    const r = plan(base({ days, tasks: [task('P', { dueDate: wed, remainingMinutes: 360 })] }));
    expect(r.noMargin).toEqual([]);
    expect(r.blocks.some((b) => 'noMargin' in b)).toBe(false);
  });
  it('atrasada não é marcada como sem folga', () => {
    expect(plan(base({ days, tasks: [withMargin({ dueDate: '2026-11-10' })] })).noMargin).toEqual([]);
  });
  it('replanejar sem mudanças mantém os blocos e as marcas', () => {
    const input = base({ days, tasks: [withMargin({ remainingMinutes: 360 })] });
    const r1 = plan(input);
    const r2 = plan({ ...input, previous: r1.blocks });
    expect(r2.blocks).toEqual(r1.blocks);
    expect(r2.diff!.added).toEqual([]);
  });
  it('bloco mantido que deixa de estar na folga perde a marca e a frase', () => {
    const input = base({ days, tasks: [withMargin({ remainingMinutes: 360 })] });
    const r1 = plan(input);
    const later = withMargin({ remainingMinutes: 360, dueDate: '2026-11-20' });
    const r2 = plan({ ...input, tasks: [later], previous: r1.blocks });
    const kept = r2.blocks.find((b) => b.date === wed)!;
    expect(kept.noMargin).toBeUndefined();
    expect(kept.explanation).not.toContain('sem a folga');
  });
  it('margem inválida vale 0', () => {
    expect(plan(base({ days, tasks: [withMargin({ marginMinutes: Number.NaN })] })).noMargin).toEqual([]);
  });
});
