import { defineConfig } from 'vite';

// Preload (electron/preload.ts). O plugin Vite do Forge completa o resto: um arquivo só,
// .vite/build/preload.cjs, com o 'electron' como externo. https://vitejs.dev/config
export default defineConfig({});
