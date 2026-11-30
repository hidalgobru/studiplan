import { describe, expect, it } from 'vitest';
import { relocateBlocks } from '../src/relocate';
import type { Block, PlanInput } from '../src/types';
import { base, day, task } from './golden/scenarios';

const mon = '2026-11-16';
const tue = '2026-11-17';
const wed = '2026-11-18';
const days = [mon, tue, wed].map((d) => day(d, [480, 600]));
const blk = (date: string, start = 480, end = 540, taskId = 'T'): Block => ({ taskId, date, start, end });
const run = (move: Block[], over: Partial<PlanInput> = {}, others: Block[] = []) =>
  relocateBlocks({ input: base({ days, tasks: [task('T', { dueDate: wed, remainingMinutes: 240 })], ...over }), move, others });

describe('relocateBlocks', () => {
  it('vai para o primeiro horário livre depois do bloco original', () => {
    const r = run([blk(mon)]);
    expect(r.moved[0]!.to).toMatchObject({ date: mon, start: 540, end: 600 });
    expect(r.moved[0]!.from).toEqual(blk(mon));
    expect(r.moved[0]!.to.explanation).toBe('Movido para segunda-feira (16/11), o próximo horário livre.');
  });
  it('conta a partir de agora', () => {
    expect(run([blk(mon)], { nowMinute: 600 }).moved[0]!.to).toMatchObject({ date: tue, start: 480 });
  });
  it('bloco de dia passado vai para a partir de hoje', () => {
    expect(run([blk('2026-11-13')]).moved[0]!.to).toMatchObject({ date: mon, start: 480 });
  });
  it('não bate em outros blocos', () => {
    expect(run([blk(mon)], {}, [blk(mon, 540, 600, 'X')]).moved[0]!.to.date).toBe(tue);
  });
  it('respeita o limite diário', () => {
    const settings = { ...base().settings, dailyCapMinutes: 60 };
    expect(run([blk(mon)], { settings }, [blk(mon, 540, 600, 'X')]).moved[0]!.to.date).toBe(tue);
  });
  it('sem horário antes do prazo vai para failed', () => {
    expect(run([blk(wed, 540, 600)])).toEqual({ moved: [], failed: [blk(wed, 540, 600)] });
  });
  it('vários blocos de uma vez não se empilham', () => {
    const r = run([blk(mon, 480, 540), blk(mon, 540, 600)], { days: [day(mon), days[1]!, days[2]!] });
    expect(r.moved.map((m) => [m.to.date, m.to.start])).toEqual([
      [tue, 480],
      [tue, 540],
    ]);
  });
  it('prefere antes da folga; se não der, marca sem folga', () => {
    const tasks = [task('T', { dueDate: tue, remainingMinutes: 60, marginMinutes: 1440 })];
    expect(run([blk(mon)], { tasks }).moved[0]!.to.noMargin).toBeUndefined();
    const late = run([blk(mon, 540, 600)], { tasks }).moved[0]!.to;
    expect(late).toMatchObject({ date: tue, noMargin: true });
    expect(late.explanation).toContain('sem a folga de segurança');
  });
  it('atividade atrasada ainda acha horário', () => {
    const tasks = [task('T', { dueDate: '2026-11-10', remainingMinutes: 60 })];
    expect(run([blk(mon)], { tasks }).failed).toEqual([]);
  });
  it('atividade inexistente vai para failed e entrada inválida não lança', () => {
    expect(run([blk(mon, 480, 540, 'sumiu')]).failed).toHaveLength(1);
    expect(() => relocateBlocks(null as never)).not.toThrow();
    expect(relocateBlocks({ input: null as never, move: [blk(mon)], others: [] }).failed).toHaveLength(1);
  });
});

describe('regressão: quem não consegue sair continua ocupando o lugar', () => {
  it('nenhum destino se sobrepõe a um bloco que ficou em failed', () => {
    const input = {"today":"2026-11-16","nowMinute":0,"days":[{"date":"2026-11-16","windows":[{"start":0,"end":120}]}],"tasks":[{"id":"t0","title":"Atividade t0","dueDate":"2026-11-16","dueMinute":1440,"priority":1,"remainingMinutes":15,"minBlock":15,"maxBlock":60,"marginMinutes":0},{"id":"t1","title":"Atividade t1","dueDate":"2026-11-16","dueMinute":1440,"priority":1,"remainingMinutes":46,"minBlock":15,"maxBlock":60,"marginMinutes":0}],"locked":[],"settings":{"dailyCapMinutes":90,"bufferRatio":0,"maxBlocksPerTaskPerDay":1,"granularity":30}} as unknown as PlanInput;
    const move = [
      { taskId: 't1', date: mon, start: 0, end: 46 },
      { taskId: 't0', date: mon, start: 46, end: 61 },
    ];
    const r = relocateBlocks({ input, move, others: [] });
    for (const m of r.moved)
      for (const f of r.failed) expect(m.to.date === f.date && m.to.start < f.end && f.start < m.to.end).toBe(false);
    expect(r.moved.length + r.failed.length).toBe(2);
  });
});
