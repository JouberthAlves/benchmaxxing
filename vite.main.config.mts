import { defineConfig } from 'vite';

// Processo principal (electron/main.ts). O plugin Vite do Forge completa o resto: entrada, saída
// .vite/build/main.cjs e os módulos do Node e do Electron como externos. https://vitejs.dev/config
export default defineConfig({});
