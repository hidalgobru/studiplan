// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { validatePeriod } from '../src/domain/period';

const ok = { name: '2026.2', startDate: '2026-08-03', endDate: '2026-12-18' };

describe('validação do período', () => {
  it('entrada válida não tem erros', () => {
    expect(validatePeriod(ok)).toEqual({});
  });
  it('nome só com espaços', () => {
    expect(validatePeriod({ ...ok, name: '   ' })).toEqual({ name: 'Dê um nome ao período.' });
  });
  it('datas vazias', () => {
    expect(validatePeriod({ ...ok, startDate: '', endDate: '' })).toEqual({
      startDate: 'Informe a data de início.',
      endDate: 'Informe a data de fim.',
    });
  });
  it.each(['2026-08-03', '2026-08-02'])('fim %s, igual ou antes do início', (endDate) => {
    expect(validatePeriod({ ...ok, endDate })).toEqual({ endDate: 'O fim precisa ser depois do início.' });
  });
});
