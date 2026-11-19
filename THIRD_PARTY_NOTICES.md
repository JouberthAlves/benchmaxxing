# Avisos de terceiros

O Benchmaxxing (licença MIT, ver `LICENSE`) leva no bundle o código e as fontes abaixo, de outros autores, cada um com a
sua licença. Os dados de cada item vêm do `package.json` e do arquivo de licença do pacote em `node_modules/`, conferidos
na versão instalada. Os avisos de licença que vêm dentro do código (`/*! @license … */`) ficam no bundle: o
`vite.config.ts` liga `build.rolldownOptions.output.comments.legal`.

## GSAP e @gsap/react

- **Pacotes:** `gsap` 3.15.1 (com os plugins `SplitText` e `ScrollTrigger`) e `@gsap/react` 2.1.2
- **Autor:** GreenSock (Jack Doyle, jack@greensock.com). "Copyright 2008-2026, GreenSock. All rights reserved."
- **Licença:** Standard "no charge" license (licença padrão sem custo da GSAP). Não é uma licença de código aberto: o uso
  segue os termos em https://gsap.com/standard-license, e os avisos de licença no código não podem ser removidos.
- **Onde está:** `node_modules/gsap/package.json` (`"license": "Standard 'no charge' license: https://gsap.com/standard-license."`)
  e `node_modules/@gsap/react/package.json` (`"license": "SEE LICENSE AT https://gsap.com/standard-license"`).
- **Links:** https://gsap.com · https://github.com/greensock/GSAP · https://github.com/greensock/react

## React Bits: Shuffle

- **Arquivo:** `src/components/Shuffle.tsx` (fonte copiado pelo registro do shadcn, não é pacote do npm)
- **Autor:** David Haz. "Copyright (c) 2026 David Haz"
- **Licença:** MIT + Commons Clause License Condition v1.0. Pode usar como parte de um app, site ou produto, inclusive
  comercial; não pode vender, sublicenciar nem redistribuir o componente em si (sozinho, em pacote ou portado). O texto
  completo está no topo de `src/components/Shuffle.tsx`.
- **Links:** https://reactbits.dev · https://github.com/DavidHDev/react-bits/blob/main/LICENSE.md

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
