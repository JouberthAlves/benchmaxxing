import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import pacote from './package.json' with { type: 'json' };

export default defineConfig({
  plugins: [react(), tailwindcss()],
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
        // O Vite 8 tira os comentários legais quando minifica (comments.legal = !minify). A licença
        // da GSAP proíbe remover os avisos (/*! @license … gsap.com/standard-license */): ficam no bundle.
        comments: { legal: true },
      },
    },
  },
});
