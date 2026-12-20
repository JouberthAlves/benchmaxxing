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

- **Pacote:** `radix-ui` 1.8.1 (e os `@radix-ui/react-*` que ele traz: Dialog, DropdownMenu, Select, Checkbox, RadioGroup, Label, Slot)
- **Autor:** WorkOS. "Copyright (c) 2022 WorkOS"
- **Licença:** MIT (`node_modules/radix-ui/LICENSE`)
- **Links:** https://radix-ui.com/primitives · https://github.com/radix-ui/primitives

## shadcn/ui

- **Arquivos:** os componentes copiados em `src/components/ui/` (button, dialog, dropdown-menu, input, input-otp, label, select,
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

## Fontes dos temas (v0.10.0)

Pacotes do Fontsource (`"author": "Google Inc."` no `package.json` de cada um), todos com a SIL Open Font License 1.1,
OFL-1.1 (o `LICENSE` de cada pacote em `node_modules/@fontsource/`). Vão para `dist/assets/` só os pesos usados: o
latim de cada um e, na Shippori Mincho B1 600 e na Dela Gothic One, só as fatias do Fontsource com os caracteres
japoneses que o app mostra (`shippori-mincho-b1-102-600`; `dela-gothic-one-102/108/116/117/119-400`; só `.woff2`).

- **Shippori Mincho B1** (`@fontsource/shippori-mincho-b1` 5.3.1, pesos 600 e 800): título e logo do tema Cerejeira.
  "Copyright 2021 The Shippori Mincho Project Authors". https://github.com/fontdasu/ShipporiMincho
- **Dela Gothic One** (`@fontsource/dela-gothic-one` 5.3.1, peso 400): título, logo e rótulos do tema Mangá.
  "Copyright 2020 The Dela Gothic Project Authors". https://github.com/syakuzen/DelaGothic
- **Saira Semi Condensed** (`@fontsource/saira-semi-condensed` 5.3.1, pesos 700 e 800; o itálico é o sintético do
  navegador, a família não tem itálico): título e logo do tema Garagem. "Copyright 2016 The Saira Project Authors",
  nome reservado "Saira". https://github.com/Omnibus-Type/Saira
- **Share Tech Mono** (`@fontsource/share-tech-mono` 5.3.1, peso 400): números do conta-giros do tema Garagem.
  "Copyright (c) 2012, Carrois Type Design, Ralph du Carrois", nome reservado "Share". https://www.carrois.com
- **Fraunces** (`@fontsource/fraunces` 5.3.1, pesos 600 e 800): título e logo do tema Natureza. "Copyright 2020 The
  Fraunces Project Authors". https://github.com/undercasetype/Fraunces
- **IBM Plex Mono** (`@fontsource/ibm-plex-mono` 5.3.2, peso 400): a altitude do tema Natureza. "Copyright 2017 IBM
  Corp.". https://github.com/IBM/plex
- **Links:** https://fontsource.org · https://openfontlicense.org

## Dados de FPS (v0.11.0)

Os números de FPS publicados que a aba FPS estimado mostra foram lidos em reviews e testes públicos destes sites, e
cada número aparece no app com o link do artigo de onde saiu: ComputerBase (`www.computerbase.de`), TechPowerUp
(`www.techpowerup.com`), TechSpot (`www.techspot.com`), Tom's Hardware (`www.tomshardware.com`), GameGPU
(`en.gamegpu.com`), Notebookcheck (`www.notebookcheck.net`), PurePC (`www.purepc.pl`) e BestComp (`www.bestcomp.cz`).
A pesquisa (`docs/pesquisa-fps/verificado/`) também leu Lootka (`lootka.cz`), PC Gamer Barato
(`www.pcgamerbarato.com.br`), Nemez (`nemez.net`) e vídeos do YouTube (`www.youtube.com`) para o vídeo integrado e o
Minecraft, que não entram nos números do app. O índice de força das placas vem da tabela "GPU Benchmarks Hierarchy" do
Tom's Hardware. O app guarda só o nome do site, o número, o preset, a data e o endereço de cada fonte
(`src/data/fps/fps.json`, gerado da pesquisa); os textos e os gráficos dos artigos não são copiados.

## Blender Open Data e Blender Benchmark (v0.12.0)

- **Dados no bundle:** `src/data/base/blender.json`, a base da bateria Blender, sai do snapshot do Blender Open Data
  (https://opendata.blender.org), da Blender Foundation, publicado como CC0 (domínio público): a mediana das amostras
  por minuto de cada processador e placa de vídeo no Blender 4.5.0, gerada com `npm run base:blender`. A explicação da
  nota mostra a data do snapshot.
- **Programas baixados na hora, fora do bundle:** na bateria Blender, só depois do "sim" da pessoa, o app de desktop
  baixa do site oficial da Blender o Blender Benchmark Launcher 3.3.0 (`benchmark-launcher-cli`, da Blender
  Foundation, licença GPL-3.0), e o launcher baixa o Blender 4.5.0 e as 3 cenas de teste, cada um com a licença que a
  Blender publica. O app roda o launcher como um programa separado e só lê o que ele imprime. Nunca usa o `--submit`
  nem o `authenticate` do launcher: nada é enviado ao Open Data.

## Artes dos temas

Artes dos temas geradas com o ChatGPT para o Benchmaxxing (`src/assets/temas/`: as logos de Cerejeira, Mangá, Garagem e
Natureza, o galho, o blueprint, as curvas de nível, a samambaia e as poses da mascote do Mangá no Ranking, na Nota,
na Nova rodada e no Meu PC). As poses da mascote no Comparar, no FPS estimado, em Rodadas e em Configurações foram
geradas com o Magnific para o Benchmaxxing. Também com o Magnific (v0.12.0): os carros da Garagem, as cerejeiras da
Cerejeira e as vinhas da Natureza (`carro-*`, `cerejeira-*` e `vinha-*`, uma por aba e uma na tela cheia do Blender) e
a garota jogando deitada na tela cheia do Blender, animada a partir de um vídeo gerado no Magnific
(`mascote-manga-blender*`).

## Servidor MCP e extensão do Claude (v1.4.0)

O servidor MCP (`out-mcp/server/index.cjs`, que vai em `resources/server/` do app e dentro da extensão
`benchmaxxing.mcpb`) é um arquivo só, gerado pelo `vite.mcp.config.mts`, com estas bibliotecas dentro. Elas não
trazem comentário `/*! @license */`: o `scripts/empacotar-mcpb.mjs` gera o `THIRD_PARTY_NOTICES.txt` ao lado do
`index.cjs` (em `resources/server/` do app e em `server/` dentro do `.mcpb`), com o nome, a versão, o aviso de
copyright e o texto da licença de cada uma.

- **Pacote:** `@modelcontextprotocol/sdk` 1.32.3 (o SDK oficial do Model Context Protocol: `McpServer` e o transporte
  por stdio)
- **Autor:** Anthropic, PBC. "Copyright (c) 2024 Anthropic, PBC"
- **Licença:** MIT (`node_modules/@modelcontextprotocol/sdk/LICENSE`)
- **Links:** https://modelcontextprotocol.io · https://github.com/modelcontextprotocol/typescript-sdk

- **Pacote:** `zod` 4.6.7 (os esquemas dos argumentos das ferramentas)
- **Autor:** Colin McDonnell. "Copyright (c) 2025 Colin McDonnell"
- **Licença:** MIT (`node_modules/zod/LICENSE`)
- **Links:** https://zod.dev · https://github.com/colinhacks/zod

O SDK traz junto, no mesmo arquivo:

- **ajv** 8.20.0 e **json-schema-traverse** 1.0.0, em duas cópias iguais (em
  `node_modules/@modelcontextprotocol/sdk/node_modules/` e em `node_modules/ajv-formats/node_modules/`),
  **ajv-formats** 3.0.1 e **fast-deep-equal** 3.1.3: Evgeny Poberezkin, licença MIT (o `LICENSE` de cada pacote).
  https://ajv.js.org
- **zod-to-json-schema** 3.25.2: Stefan Terdell, "Copyright (c) 2020, Stefan Terdell", licença ISC
  (`node_modules/zod-to-json-schema/LICENSE`). https://github.com/StefanTerdell/zod-to-json-schema
- **fast-uri** 3.1.9: licença BSD-3-Clause (`node_modules/fast-uri/LICENSE`). https://github.com/fastify/fast-uri
  O texto, como a licença pede em distribuição binária:

  > Copyright (c) 2011-2021, Gary Court until https://github.com/garycourt/uri-js/commit/a1acf730b4bba3f1097c9f52e7d9d3aba8cdcaae<br>
  > Copyright (c) 2021-present The Fastify team <https://github.com/fastify/fastify#team><br>
  > All rights reserved.
  >
  > Redistribution and use in source and binary forms, with or without modification, are permitted provided that the
  > following conditions are met:
  > * Redistributions of source code must retain the above copyright notice, this list of conditions and the following
  >   disclaimer.
  > * Redistributions in binary form must reproduce the above copyright notice, this list of conditions and the
  >   following disclaimer in the documentation and/or other materials provided with the distribution.
  > * The names of any contributors may not be used to endorse or promote products derived from this software without
  >   specific prior written permission.
  >
  > THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES,
  > INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE
  > DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT HOLDERS AND CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
  > SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR
  > SERVICES; LOSS OF USE, DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY,
  > WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
  > OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.

A extensão `.mcpb` é montada pelo `@anthropic-ai/mcpb` 2.1.2 (Anthropic, licença MIT,
`node_modules/@anthropic-ai/mcpb/LICENSE`), que só roda na hora de empacotar e não vai no app.

## Outros que também vão no bundle

- **class-variance-authority** 0.7.1: Joe Bell (https://joebell.co.uk), licença Apache-2.0
  (`node_modules/class-variance-authority/LICENSE`). https://github.com/joe-bell/cva
- **Tailwind CSS** 4.3.5 (o CSS gerado, com o preflight): Tailwind Labs, Inc. "Copyright (c) Tailwind Labs, Inc.",
  licença MIT (`node_modules/tailwindcss/LICENSE`). https://tailwindcss.com
