// @vitest-environment node
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const built = fileURLToPath(new URL('../dist/index.html', import.meta.url));

describe('arquivo único', () => {
  it.skipIf(!existsSync(built))('não depende de nenhum arquivo externo e tem CSP', () => {
    const html = readFileSync(built, 'utf8');
    expect(html).not.toMatch(/<script[^>]*\ssrc=/);
    expect(html).not.toMatch(/<link[^>]*rel="stylesheet"[^>]*href=/);
    expect(html).not.toContain('src="http');
    expect(html).toContain('<meta http-equiv="Content-Security-Policy"');
  });
});
