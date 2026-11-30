// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { acquireTabLock } from '../src/session/browserEnv';

afterEach(() => vi.unstubAllGlobals());

const withLocks = (request: (...args: any[]) => Promise<unknown>) => vi.stubGlobal('navigator', { locks: { request } });

describe('trava de aba', () => {
  it('livre', async () => {
    withLocks(async (_n, _o, held) => held({}));
    expect(await acquireTabLock()).toBe(true);
  });
  it('ocupada por outra aba', async () => {
    withLocks(async (_n, _o, held) => held(null));
    expect(await acquireTabLock()).toBe(false);
  });
  it('se o navegador recusar o pedido, o app abre mesmo assim', async () => {
    withLocks(async () => {
      throw new DOMException('negado', 'SecurityError');
    });
    expect(await Promise.race([acquireTabLock(), new Promise((r) => setTimeout(r, 500, 'travou'))])).toBe(true);
  });
});
