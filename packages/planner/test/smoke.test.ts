import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS } from '../src/index';

describe('tipos públicos', () => {
  it('expõe as configurações padrão da proposta', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      dailyCapMinutes: 240,
      bufferRatio: 0.2,
      maxBlocksPerTaskPerDay: 2,
      granularity: 15,
    });
  });
});
