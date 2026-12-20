// Electron Forge 8 (v0.6.0), adaptado do modelo `create-electron-app --template=vite --typescript`:
// entrega só em .zip pro Windows, e o renderer é o vite.config.ts do app (o mesmo do `npm run dev`).
import { spawnSync } from 'node:child_process';
import type { ForgeConfig } from '@electron-forge/shared-types';
import { MakerZIP } from '@electron-forge/maker-zip';
import { VitePlugin } from '@electron-forge/plugin-vite';
import { FusesPlugin } from '@electron-forge/plugin-fuses';
import { FuseV1Options, FuseVersion } from '@electron/fuses';

const config: ForgeConfig = {
  packagerConfig: {
    asar: true,
    // Sem extensão: o packager escolhe o .ico no Windows (build/icon.ico, gerado por scripts/gerar-ico.mjs).
    icon: 'build/icon',
    executableName: 'Benchmaxxing',
    appCopyright: 'Copyright (c) 2026 JouberthAlves',
    win32metadata: {
      CompanyName: 'JouberthAlves',
      ProductName: 'Benchmaxxing',
      FileDescription: 'Benchmaxxing',
    },
    // v1.4.0: a extensão do Claude Desktop e o servidor MCP vão soltos em resources/ (fora do asar): o
    // botão "Ligar ao Claude" abre o .mcpb e o comando do Claude Code aponta pro server/index.cjs.
    extraResource: ['out-mcp/benchmaxxing.mcpb', 'out-mcp/server'],
  },
  rebuildConfig: {},
  hooks: {
    // v1.4.0: gera o servidor MCP e a extensão .mcpb (`npm run mcp`) antes de empacotar, pro
    // extraResource achar os dois. Falhou: o empacotamento para (o app sairia sem o "Ligar ao Claude").
    prePackage: async () => {
      const r = spawnSync('npm run mcp', { shell: true, stdio: 'inherit' });
      if (r.status !== 0) throw new Error(`npm run mcp falhou (código ${r.status ?? 'nenhum'})`);
    },
  },
  makers: [new MakerZIP({}, ['win32'])],
  plugins: [
    new VitePlugin({
      build: [
        {
          entry: 'electron/main.ts',
          config: 'vite.main.config.mts',
          target: 'main',
        },
        {
          entry: 'electron/preload.ts',
          config: 'vite.preload.config.mts',
          target: 'preload',
        },
      ],
      renderer: [
        {
          name: 'main_window',
          config: 'vite.config.ts',
        },
      ],
    }),
    // Fuses: liga e desliga recursos do Electron no empacotamento, antes da assinatura.
    new FusesPlugin({
      version: FuseVersion.V1,
      [FuseV1Options.RunAsNode]: false,
      [FuseV1Options.EnableCookieEncryption]: true,
      [FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
      [FuseV1Options.EnableNodeCliInspectArguments]: false,
      [FuseV1Options.EnableEmbeddedAsarIntegrityValidation]: true,
      [FuseV1Options.OnlyLoadAppFromAsar]: true,
    }),
  ],
};

export default config;
