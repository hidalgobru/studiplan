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

describe('regressão: a folga é preferência e nunca aumenta o déficit', () => {
  it('contraexemplo do fast-check: preferir dias mais cedo não pode deixar outra atividade sem espaço', () => {
    const input = {"today":"2026-11-16","nowMinute":0,"days":[{"date":"2026-11-16","windows":[{"start":0,"end":120}]},{"date":"2026-11-17","windows":[{"start":0,"end":150}]}],"tasks":[{"id":"t0","title":"Atividade t0","dueDate":"2026-11-16","dueMinute":480,"priority":1,"remainingMinutes":15,"minBlock":15,"maxBlock":60,"marginMinutes":0},{"id":"t1","title":"Atividade t1","dueDate":"2026-11-18","dueMinute":1440,"priority":1,"remainingMinutes":24,"minBlock":15,"maxBlock":60,"marginMinutes":0},{"id":"t2","title":"Atividade t2","dueDate":"2026-11-16","dueMinute":480,"priority":1,"remainingMinutes":15,"minBlock":15,"maxBlock":60,"marginMinutes":0},{"id":"t3","title":"Atividade t3","dueDate":"2026-11-16","dueMinute":480,"priority":1,"remainingMinutes":15,"minBlock":15,"maxBlock":60,"marginMinutes":0},{"id":"t4","title":"Atividade t4","dueDate":"2026-11-18","dueMinute":1440,"priority":1,"remainingMinutes":24,"minBlock":15,"maxBlock":60,"marginMinutes":0},{"id":"t5","title":"Atividade t5","dueDate":"2026-11-18","dueMinute":480,"priority":1,"remainingMinutes":15,"minBlock":15,"maxBlock":60,"marginMinutes":2880},{"id":"t6","title":"Atividade t6","dueDate":"2026-11-16","dueMinute":1440,"priority":1,"remainingMinutes":15,"minBlock":15,"maxBlock":60,"marginMinutes":0},{"id":"t7","title":"Atividade t7","dueDate":"2026-11-15","dueMinute":1440,"priority":1,"remainingMinutes":133,"minBlock":15,"maxBlock":60,"marginMinutes":0},{"id":"t8","title":"Atividade t8","dueDate":"2026-11-16","dueMinute":480,"priority":1,"remainingMinutes":15,"minBlock":15,"maxBlock":60,"marginMinutes":0}],"locked":[],"settings":{"dailyCapMinutes":120,"bufferRatio":0.1,"maxBlocksPerTaskPerDay":2,"granularity":30}} as unknown as Parameters<typeof plan>[0];
    const total = (r: ReturnType<typeof plan>) => r.deficits.reduce((s, d) => s + d.missingMinutes, 0);
    const semFolga = { ...input, tasks: input.tasks.map((t) => ({ ...t, marginMinutes: 0 })) };
    expect(total(plan(input))).toBeLessThanOrEqual(total(plan(semFolga)));
  });
});
