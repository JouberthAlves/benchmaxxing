/// <reference types="vitest/config" />
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import pacote from './package.json' with { type: 'json' };

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    // As funções testadas são puras (sem DOM). Os testes ficam ao lado do arquivo, em *.test.ts.
    environment: 'node',
    include: ['src/**/*.test.ts'],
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
