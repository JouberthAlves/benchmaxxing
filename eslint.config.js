import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import tseslint from 'typescript-eslint';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
  globalIgnores(['dist', 'node_modules', '_spec', 'docs', 'out', 'out-mcp', '.vite', 'build']),
  {
    files: ['**/*.{ts,tsx}'],
    ignores: ['electron/**', 'mcp/**'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.browser,
    },
  },
  {
    // Processo principal e preload do Electron (v0.6.0): Node, sem React. Também as configurações
    // .mts da raiz (Forge e Vite do main e do preload) e os scripts, que rodam no Node. v1.4.0: e o
    // servidor MCP (mcp/), que roda no Node do Claude.
    files: ['electron/**/*.ts', 'mcp/**/*.ts', '*.config.mts', 'scripts/**/*.mjs'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
    languageOptions: {
      ecmaVersion: 2022,
      globals: globals.node,
    },
  },
]);
