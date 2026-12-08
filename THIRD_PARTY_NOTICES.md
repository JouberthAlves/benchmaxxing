# Avisos de terceiros

O Benchmaxxing (licença MIT, ver `LICENSE`) leva no bundle o código e as fontes abaixo, de outros autores, cada um com a
sua licença. Os dados de cada item vêm do `package.json` e do arquivo de licença do pacote em `node_modules/`, conferidos
na versão instalada. Os avisos de licença que vêm dentro do código (`/*! @license … */`) ficam no bundle: o
`vite.config.ts` liga `build.rolldownOptions.output.comments.legal`.

## Electron (app de desktop)

- **Pacote:** `electron` 45.4.1 (o executável do app de desktop, empacotado pelo Electron Forge 8.0.1)
- **Autor:** Electron contributors e GitHub Inc. "Copyright (c) Electron contributors", "Copyright (c) 2013-2020
  GitHub Inc."
- **Licença:** MIT (`node_modules/electron/LICENSE`)
- **Links:** https://www.electronjs.org · https://github.com/electron/electron
- **O que vai junto:** o Electron leva o Chromium, o Node.js (com o SQLite embutido, usado pelo `node:sqlite`) e outras
  bibliotecas, cada uma com a sua licença. O `.zip` do app traz os textos: `LICENSE` (a do Electron) e
  `LICENSES.chromium.html` (a do Chromium e de todas as bibliotecas que ele leva), na mesma pasta do
  `Benchmaxxing.exe`.

## input-otp

- **Pacote:** `input-otp` 1.5.0
- **Autor:** Guilherme Rodz (g@rodz.dev). "Copyright (c) 2024 Guilherme Rodz"
- **Licença:** MIT (`node_modules/input-otp/LICENSE`)
- **Links:** https://input-otp.rodz.dev · https://github.com/guilhermerodz/input-otp

## Radix UI

- **Pacote:** `radix-ui` 1.8.1 (e os `@radix-ui/react-*` que ele traz: Dialog, Select, Checkbox, RadioGroup, Label, Slot)
- **Autor:** WorkOS. "Copyright (c) 2022 WorkOS"
- **Licença:** MIT (`node_modules/radix-ui/LICENSE`)
- **Links:** https://radix-ui.com/primitives · https://github.com/radix-ui/primitives

## shadcn/ui

- **Arquivos:** os componentes copiados em `src/components/ui/` (button, dialog, input, input-otp, label, select,
  checkbox, radio-group) e o pacote `cn` 0.5.2 (`src/lib/utils.ts`)
- **Autor:** shadcn. "Copyright (c) 2026 shadcn" (`node_modules/cn/LICENSE`)
- **Licença:** MIT
- **Links:** https://ui.shadcn.com · https://github.com/shadcn-ui/ui · https://github.com/shadcn-ui/cn

## React

- **Pacotes:** `react` 19.3.1, `react-dom` 19.3.1 (e o `scheduler` que vem com eles)
- **Autor:** Meta Platforms, Inc. and affiliates. "Copyright (c) Meta Platforms, Inc. and affiliates."
- **Licença:** MIT (`node_modules/react/LICENSE`, `node_modules/react-dom/LICENSE`)
- **Links:** https://react.dev · https://github.com/react/react (o `repository` do `package.json`)

## Fontsource Barlow

- **Pacotes:** `@fontsource/barlow` 5.3.0 e `@fontsource/barlow-semi-condensed` 5.3.0 (os arquivos `.woff2`/`.woff` vão
  para `dist/assets/`)
- **Autor da fonte:** The Barlow Project Authors (Jeremy Tribby, https://github.com/jpt/barlow). "Copyright 2017 The
  Barlow Project Authors". Pacotes do Fontsource (`"author": "Google Inc."` no `package.json`).
- **Licença:** SIL Open Font License 1.1, OFL-1.1 (`node_modules/@fontsource/barlow/LICENSE`)
- **Links:** https://fontsource.org/fonts/barlow · https://github.com/jpt/barlow · https://openfontlicense.org

## Outros que também vão no bundle

- **class-variance-authority** 0.7.1: Joe Bell (https://joebell.co.uk), licença Apache-2.0
  (`node_modules/class-variance-authority/LICENSE`). https://github.com/joe-bell/cva
- **Tailwind CSS** 4.3.5 (o CSS gerado, com o preflight): Tailwind Labs, Inc. "Copyright (c) Tailwind Labs, Inc.",
  licença MIT (`node_modules/tailwindcss/LICENSE`). https://tailwindcss.com

## Blender Open Data (dados de referência)

- **O que é:** os resultados públicos do Blender Benchmark, publicados pela Blender Foundation em https://opendata.blender.org.
- **Licença:** CC0 1.0 (domínio público). O app leva só um resumo por modelo (`src/data/referencias/blender-opendata.json`,
  gerado por `scripts/agregar-opendata.mjs`), com a data do snapshot gravada no próprio arquivo.

## Programas externos (baixados, não incluídos)

O app não leva nenhum benchmark no bundle. O **Blender Benchmark Launcher** (GPL, Blender Foundation) é baixado do
site oficial do Blender só quando o usuário clica em "Baixar benchmarks", e o arquivo é conferido pelo hash antes de
ser usado. O **FurMark 2** (Geeks3D) é instalado pelo próprio usuário pelo site oficial; o app só o executa.
