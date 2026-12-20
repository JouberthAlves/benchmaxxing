// v1.4.0: o servidor MCP (mcp/servidor.ts) num arquivo só, CommonJS pro Node 18+: o SDK do MCP, o zod, o
// domínio e as bases (JSON) vão dentro; só os módulos do Node ficam de fora. Sai em out-mcp/server/index.cjs,
// que o scripts/empacotar-mcpb.mjs põe na extensão .mcpb e o Forge leva pra resources/ do app.
import path from 'node:path';
import { defineConfig } from 'vite';
import pacote from './package.json' with { type: 'json' };

export default defineConfig({
  publicDir: false,
  define: {
    __VERSAO__: JSON.stringify(pacote.version),
  },
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  ssr: {
    // Tudo dentro (o Node do Claude não tem node_modules ao lado do servidor).
    noExternal: true,
    target: 'node',
  },
  build: {
    ssr: path.resolve(import.meta.dirname, 'mcp/servidor.ts'),
    target: 'node18',
    outDir: 'out-mcp/server',
    emptyOutDir: true,
    copyPublicDir: false,
    sourcemap: false,
    rolldownOptions: {
      output: {
        format: 'cjs',
        entryFileNames: 'index.cjs',
        // As bibliotecas daqui não trazem comentário /*! @license */: os textos das licenças vão no
        // THIRD_PARTY_NOTICES.txt ao lado do index.cjs, que o scripts/empacotar-mcpb.mjs gera (pelas marcas
        // `// node_modules/…` de cada módulo) e põe no .mcpb e em out-mcp/server/. O `legal` fica pra
        // alguma que traga.
        comments: { legal: true },
      },
    },
  },
});
