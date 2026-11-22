// Electron Forge 8 (v0.6.0), adaptado do modelo `create-electron-app --template=vite --typescript`:
// entrega só em .zip pro Windows, e o renderer é o vite.config.ts do app (o mesmo do `npm run dev`).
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
  },
  rebuildConfig: {},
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
