import { describe, expect, it } from 'vitest';
import { plan } from '../src/plan';
import type { PlanInput, PlanTask } from '../src/types';

const task = (id: string, title: string, dueMinute = 1155): PlanTask => ({
  id, title, dueDate: '2026-12-08', dueMinute, priority: 2, remainingMinutes: 15, minBlock: 15, maxBlock: 120,
});
const input = (tasks: PlanTask[]): PlanInput => ({
  today: '2026-12-02', nowMinute: 720, days: [], tasks, locked: [],
  settings: { dailyCapMinutes: 240, bufferRatio: 0.2, horizonDays: 14, maxBlocksPerTaskPerDay: 2, granularity: 15 },
});

describe('textos da falta de lugar', () => {
  it('uma atividade: resumo, motivo, aviso de horizonte e saída', () => {
    const r = plan(input([task('t', 'Prova de SO II')]));
    expect(r.summary).toBe('Falta lugar para 15 min de estudo de "Prova de SO II" antes do prazo (terça-feira, 08/12 às 19:15).');
    expect(r.deficits[0]!.reason).toBe(
      'Falta lugar para 15 min de estudo de "Prova de SO II": não há horas livres suficientes até o prazo (terça-feira, 08/12 às 19:15).',
    );
    expect(r.issues.map((i) => i.message)).toContain('Nenhum horário livre nos próximos 14 dias.');
    expect(r.alternatives.find((a) => a.kind === 'free-time')!.description).toBe(
      'Liberar mais 15 min na sua agenda até terça-feira (08/12) às 19:15.',
    );
  });
  it('várias atividades; prazo no fim do dia não mostra hora', () => {
    const r = plan(input([task('a', 'A', 1440), task('b', 'B', 1440)]));
    expect(r.summary).toBe('Falta lugar para 30 min de estudo antes dos prazos de "A" (terça-feira, 08/12) e "B" (terça-feira, 08/12).');
    expect(r.alternatives.find((a) => a.kind === 'free-time')!.description).toBe('Liberar mais 30 min na sua agenda até terça-feira (08/12).');
  });
});
