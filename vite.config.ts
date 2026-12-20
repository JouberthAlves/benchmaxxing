/// <reference types="vitest/config" />
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import pacote from './package.json' with { type: 'json' };

/**
 * Política de segurança do app empacotado (v0.6.0). Só no build: no dev o HMR do Vite usa websocket
 * e script inline. Deixa passar o WebGL e o canvas do LogoAgua e as fontes do Fontsource (arquivo
 * ou data:).
 */
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

function cspNoBuild(): Plugin {
  return {
    name: 'benchmaxxing:csp',
    apply: 'build',
    // Logo depois do <meta charset>, que tem de continuar o primeiro do <head>; antes de qualquer script.
    transformIndexHtml(html) {
      const charset = /<meta charset="UTF-8" \/>/;
      if (!charset.test(html)) throw new Error('index.html sem <meta charset="UTF-8" />: a CSP não tem onde entrar');
      return html.replace(charset, (tag) => `${tag}\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`);
    },
  };
}

export default defineConfig({
  // Caminhos relativos: o app empacotado abre o index.html por file://, onde /assets/... não existe.
  base: './',
  plugins: [react(), tailwindcss(), cspNoBuild()],
  test: {
    // As funções testadas são puras (sem DOM). Os testes ficam ao lado do arquivo, em *.test.ts.
    environment: 'node',
    // v1.4.0: e o servidor MCP (mcp/).
    include: ['src/**/*.test.ts', 'electron/**/*.test.ts', 'mcp/**/*.test.ts'],
  },
  define: {
    __VERSAO__: JSON.stringify(pacote.version),
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        // O Vite 8 tira os comentários legais quando minifica (comments.legal = !minify). Os avisos de
        // licença das bibliotecas (/*! @license … */) ficam no bundle (ver THIRD_PARTY_NOTICES.md).
        comments: { legal: true },
      },
    },
  },
});
