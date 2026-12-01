import react from '@vitejs/plugin-react';
import type { Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { defineConfig } from 'vitest/config';

// Bloqueia qualquer acesso à rede no arquivo gerado. Só no build: o servidor de dev precisa de conexão.
const CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src blob:; object-src blob:; connect-src 'none'; base-uri 'none'; form-action 'none'";

const contentSecurityPolicy = (): Plugin => ({
  name: 'studiplan-csp',
  apply: 'build',
  // Como texto, para as aspas simples não virarem entidades (o plugin de arquivo único não as entende).
  transformIndexHtml: (html) => html.replace('<head>', `<head>
    <meta http-equiv="Content-Security-Policy" content="${CSP}">`),
});

export default defineConfig({
  base: './',
  plugins: [react(), viteSingleFile(), contentSecurityPolicy()],
  // Os testes de tela digitam como uma pessoa; com a suíte toda em paralelo, 5 s é pouco.
  test: { environment: 'jsdom', testTimeout: 15_000 },
});
