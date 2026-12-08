<div align="center">

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/logo-agua-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset=".github/readme/logo-agua-light.webp">
  <img src=".github/readme/logo-agua-dark.webp" alt="Benchmaxxing" width="420">
</picture>

<br><br>

**Mexeu no PC? Prove no placar.**<br>
Compara suas rodadas de benchmark antes × depois, coloca cada peça no ranking mundial do Blender Open Data e mede a harmonia do PC (de 0 a 10.000). O ranking de builds ainda está em demonstração.

<a href="CHANGELOG.md"><img src="https://img.shields.io/badge/versão-0.8.0_beta-1fb8a8?style=flat-square" alt="Versão 0.8.0 beta"></a> <img src="https://img.shields.io/badge/React-19-202020?style=flat-square&logo=react" alt="React 19"> <img src="https://img.shields.io/badge/Vite-8-202020?style=flat-square&logo=vite" alt="Vite 8"> <img src="https://img.shields.io/badge/TypeScript-strict-202020?style=flat-square&logo=typescript" alt="TypeScript strict"> <img src="https://img.shields.io/badge/Tailwind_CSS-v4-202020?style=flat-square&logo=tailwindcss" alt="Tailwind CSS v4"> <img src="https://img.shields.io/badge/shadcn-ui-202020?style=flat-square" alt="shadcn/ui"> <img src="https://img.shields.io/badge/Electron-45-202020?style=flat-square&logo=electron" alt="Electron 45"> <a href="LICENSE"><img src="https://img.shields.io/badge/licença-MIT-202020?style=flat-square" alt="Licença MIT"></a>

[Próximos passos](#próximos-passos) · [Bateria de testes](#bateria-de-testes) · [Como a nota funciona](#como-a-nota-funciona) · [Como rodar](#como-rodar) · [Changelog](CHANGELOG.md)

</div>

---

Trocou a pasta térmica, pôs um SSD novo, mexeu na BIOS ou atualizou o driver? O Benchmaxxing guarda cada rodada de benchmark com as condições em que ela foi feita e mostra o que mudou em %. No app de desktop, ele também roda o Blender Benchmark sozinho, mostra onde cada peça fica no mundo e entre as iguais, e diz se o PC está equilibrado. O ranking de 15 builds de referência e o FPS estimado ainda fazem parte da demonstração.

> **Beta 0.8.0.** O app de desktop (Windows) detecta as peças do PC, importa resultados de benchmarks, roda o Blender Benchmark e o FurMark 2 pela própria tela e salva o perfil e as rodadas no SQLite local, com os arquivos originais em pastas por rodada. No navegador, também é possível importar resultados e salvar rodadas no armazenamento local, sem guardar os arquivos originais. A chave **Dados de exemplo** começa ligada no navegador e desligada no desktop; os dados demonstrativos aparecem com o selo EXEMPLO.

<img src=".github/readme/ranking.webp" alt="Aba Ranking: a pontuação 7.482 pts em destaque, posição 8 de 16 e +6,1% acima da rodada 1; o placar com as 16 builds e a sua linha em verde-água; e as barras rodada 1 (listrada) × rodada 2 (cheia) de CPU, GPU, SSD, RAM e temperatura" width="100%">

## O que ele faz

As imagens abaixo ilustram também recursos em modo de demonstração. A comparação de medições e a harmonia com dados reais já funcionam; o ranking de referência e o FPS estimado ainda não estão prontos.

<table>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/readme/nota.webp" alt="Aba Nota: a nota geral e a nota de cada peça com barra na cor da peça, o peso de cada uma e a conta à mostra" width="100%"><br>
      <b>Nota por peça</b><br><sub>CPU, GPU, armazenamento, RAM, fonte, placa-mãe e temperatura, cada uma com o peso e a explicação da nota.</sub>
    </td>
    <td width="50%" valign="top">
      <img src=".github/readme/comparar.webp" alt="Aba Comparar: tabela antes × depois com a diferença em %, barras por peça e o gráfico de temperatura da CPU ao longo da bateria" width="100%"><br>
      <b>Antes × depois</b><br><sub>Escolha 1 ou 2 rodadas: tabela com a diferença em %, barras por peça e a temperatura ao longo de toda a bateria.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src=".github/readme/nova-rodada.webp" alt="Aba Nova rodada: o checklist antes de rodar (gabinete, plano de energia, driver, BIOS, temperatura ambiente, programas abertos) com o aviso ISSO PODE AFETAR O SEU TESTE" width="100%"><br>
      <b>Rodada válida</b><br><sub>Antes de rodar, um checklist compara as condições com a rodada anterior, porque gabinete aberto ou driver novo mudam o resultado.</sub>
    </td>
    <td width="50%" valign="top">
      <b>E mais</b><br>
      <ul>
        <li><b>Ranking</b> com 15 builds de referência. Na escala, 10.000 é a melhor build do mundo hoje.</li>
        <li><b>FPS estimado</b> em faixas, em 1080p, 1440p e 4K: Fortnite, Cyberpunk 2077, PUBG, Warzone, CS2, Minecraft e Death Stranding.</li>
        <li><b>Histórico</b> de todas as rodadas, cada uma com as condições e a nota.</li>
        <li><b>Meu PC</b> com as peças e a troca por uma similar quando a sua não está na base.</li>
      </ul>
    </td>
  </tr>
</table>

## Próximos passos

Feito:

- [x] Interface com as 7 abas (Ranking, Nota, Nova rodada, Comparar, FPS estimado, Meu PC, Rodadas) e dados de exemplo
- [x] Cores e fontes da família das ferramentas de hardware (cinza neutro, verde-água de marca, cor fixa por peça)
- [x] Controles do shadcn/ui com animação (select, checkbox, radio, botões, campos)
- [x] Logo "Degrau de ganho" sem fundo, com a água no nome, na coluna das abas e no ícone do app
- [x] Lista de programas e dos formatos que cada um exporta
- [x] Boas-vindas na primeira abertura: iniciais em 3 caixas, peças do PC e jogos (logo com o nome em máscara de água)
- [x] Jogos acompanhados: FPS médio, 1% low, 0,1% low e mínimo por rodada, no Comparar e no FPS estimado
- [x] Perfil e rodadas salvos no navegador (no app de desktop vão pro SQLite)
- [x] Testes automáticos (Vitest) das funções puras e CI no GitHub (typecheck, lint, testes e build no Windows)

App de desktop:

- [x] Empacotar com Electron Forge 8 (janela, `.zip` com ícone `.ico`; o instalador fica pra depois)
- [x] Banco SQLite local (`node:sqlite` do Electron, sem módulo nativo): guarda o perfil e as rodadas
- [x] Ler as peças do PC sozinho (CPU, GPU, placa-mãe, RAM, discos; a fonte continua manual)
- [x] Salvar cada rodada numa pasta, com os arquivos originais copiados e um `resumo.json`
- [x] Processador só com o CPU-Z: o Cinebench saiu da bateria
- [x] Testes automáticos: o app baixa e roda o Blender Benchmark (processador e placa de vídeo) e o FurMark 2, lê o resultado e a telemetria e compara com o Blender Open Data

Importadores (antes de cada um, pegar arquivos reais de amostra em pt-BR e en-US):

- [x] HWiNFO: um log de sensores em CSV do começo ao fim da bateria; o app acha o trecho de cada teste (UTF-8 com BOM ou windows-1252, vírgula ou ponto e vírgula, ponto ou vírgula decimal: tudo detectado pelo arquivo; os nomes das colunas em inglês ainda sem amostra)
- [x] CPU-Z: fica digitado (o relatório TXT do CPU-Z não traz a pontuação do Bench)
- [x] FurMark 2: `_scores.csv` (a última linha, a mais recente)
- [x] CrystalDiskMark: TXT (ASCII, UTF-8 ou UTF-16)
- [x] Cyberpunk 2077: `summary.json` e `frames.csv` (jogo acompanhado, fora da nota; 1% low, 0,1% low e o pior quadro saem do `frames.csv`)
- [ ] Jogos acompanhados: CapFrameX (JSON/CSV) e PresentMon (CSV)
- [x] Arrastar o arquivo de verdade na área de soltar (os números são lidos no navegador e no desktop)
- [ ] Amostra real de um log do HWiNFO de uma bateria inteira (hoje o teste junta trechos reais)

Base de dados e nota:

- [ ] Base de peças (só DDR4 por enquanto)
- [ ] As 15 builds com nota tirada de médias públicas (pelo menos 3 fontes, mediana, fontes guardadas)
- [ ] Definir a build de menor pontuação da escala
- [ ] Pesos definitivos da nota (hoje são provisórios)
- [ ] "Procurar uma peça com desempenho parecido" quando a sua não está na base
- [ ] FPS estimado com dados de vídeos e reviews, calibrado pelo Cyberpunk medido

Depois:

- [ ] Temas: um seletor com o mesmo layout e outras cores (todas as cores já ficam em `src/styles/tokens.css`)
- [ ] Suporte a DDR5
- [ ] Letreiro do logo desenhado letra por letra

Verificação que falta:

- [ ] Detector do Impeccable na página servida
- [ ] Teste no Electron e com leitor de tela

## Bateria de testes

Todos os programas são gratuitos.

| Programa | Mede | Como entra no app |
|---|---|---|
| HWiNFO | Temperatura, uso e consumo durante a bateria toda | Log em CSV (um só, ligado do começo ao fim) |
| CPU-Z bench + stress | CPU (single e multi, seguido de 10 min de stress) | Pontuação digitada (aba Bench, "This Processor"); temperatura pelo HWiNFO |
| FurMark 2 | GPU (OpenGL, 1920×1080, 60 s) | `_scores.csv` |
| CrystalDiskMark | Leitura e escrita do disco (1 GiB, 3 passadas) | TXT |
| Cyberpunk 2077 (jogo acompanhado, opcional) | FPS real num jogo | `summary.json` e `frames.csv`; fica fora da nota |

O 3DMark ficou de fora: a versão grátis não salva o resultado em arquivo.

## Como a nota funciona

São duas coisas: a pontuação de cada peça e a **harmonia** do PC.

**Cada peça** fica com a pontuação do próprio benchmark, em duas escalas:

- **No mundo (absoluta):** a posição da sua peça entre todos os modelos que já rodaram o teste. Por exemplo: 37º de 506 modelos.
- **Entre iguais (relativa):** a sua peça contra outras do mesmo modelo. Por exemplo: melhor que 62% das RTX 3070 Ti.

**A harmonia** vai de 0 a 10.000 e diz se as peças estão equilibradas: 10.000 é um PC sem gargalo; 0 é um PC totalmente gargalado.

```text
harmonia = 10.000 × nível no mundo da peça mais fraca ÷ nível no mundo da peça mais forte
```

| Peça | Entra na harmonia | De onde vem |
|---|---|---|
| CPU | Sim | Blender Benchmark no processador, comparado com o Blender Open Data |
| GPU | Sim | Blender Benchmark na placa de vídeo, comparado com o Blender Open Data |
| Armazenamento | Ainda não | CrystalDiskMark: sem base pública compatível, compara só com as suas rodadas |
| RAM | Ainda não | Sem base pública compatível |
| Temperatura | Não (indicador à parte) | Picos no log do HWiNFO e no FurMark 2 |
| Fonte e placa-mãe | Não (indicador à parte) | Compatibilidade e segurança, não desempenho |

A peça mais abaixo no ranking mundial aparece como o gargalo. Os detalhes estão em [docs/metodologia.md](docs/metodologia.md).

## Como rodar

Precisa do Node.js.

```bash
npm install
npm run dev          # http://localhost:5173 (versão de navegador)
npm start            # app de desktop em desenvolvimento (Electron)
npm run make         # app de desktop em .zip, em out/make/zip/win32/x64/
npm run build        # checa os tipos e gera dist/
npm run typecheck    # o app (src/) e o processo do Electron (electron/)
npm run lint
npm test             # roda os testes uma vez (npm run test:watch deixa rodando)
```

No desktop, os dados ficam em `%APPDATA%\Benchmaxxing` (banco em `dados\benchmaxxing.db`, log de diagnóstico em
`logs\main.log`); o `npm start` usa outra pasta, `%APPDATA%\Benchmaxxing-dev`, pra não mexer nos dados do zip. O
ícone `build/icon.ico` sai de `node scripts/gerar-ico.mjs` (precisa do `ffmpeg` no PATH).

```text
src/App.tsx               a casca: coluna de abas e área da tela
src/screens/              uma pasta por aba
src/components/           placar, odômetro, barras, gráfico de temperatura
src/components/ui/        componentes do shadcn/ui, no tema do app
src/styles/tokens.css     todas as cores, fontes e medidas
src/data/exemplo.ts       os dados de exemplo
src/domain/               tipos, cálculo da nota e do FPS
src/platform/             a ponte com o sistema (navegador ou desktop)
electron/                 processo principal, preload e banco SQLite do app de desktop
forge.config.mts          empacotamento (Electron Forge 8, .zip pro Windows)
docs/                     pesquisa de interfaces, paletas e logos
_spec/spec.md             o spec que guia o código
```

## Versões

O app segue o [Versionamento Semântico](https://semver.org/lang/pt-BR/). Enquanto for beta, fica em `0.x`: o número do meio sobe quando entra coisa nova e o último, quando é só correção. A `1.0.0` sai quando a coleta e a pontuação real estiverem prontas (app de desktop, importadores e a base de peças).

O que mudou em cada versão está no [CHANGELOG](CHANGELOG.md). Cada versão tem uma tag no git (`v0.3.0`), e o número aparece no pé da coluna de abas do app.

Para lançar uma versão nova:

1. Mover o que está em "Não lançado" no `CHANGELOG.md` para uma seção nova, com o número e a data.
2. Subir o número com `npm version minor --no-git-tag-version` (ou `patch`).
3. Rodar `npm run typecheck`, `npm run lint`, `npm test` e `npm run build` e fazer o commit.
4. Enviar o commit (`git push`) e esperar o CI ficar verde no GitHub.
5. Criar a tag no commit que passou e enviar: `git tag -a v0.4.0 -m "v0.4.0: ..."` e `git push --tags`.

## Tecnologia

Vite 8 · React 19 · TypeScript (strict) · Tailwind CSS v4 · shadcn/ui (Radix) · Barlow e Barlow Semi Condensed (Fontsource, offline) · gráficos em SVG feito à mão · Electron 45 com Electron Forge 8 · SQLite embutido (`node:sqlite`, sem módulo nativo).

## Créditos

- O visual foi tirado das ferramentas que quem mexe no PC já usa: OCCT, AMD Adrenalin, NVIDIA app, Cinebench, 3DMark e o software dos dinamômetros. A pesquisa está em [`docs/pesquisa-interfaces-sintese.md`](docs/pesquisa-interfaces-sintese.md).
- Componentes de [shadcn/ui](https://ui.shadcn.com) (MIT) sobre [Radix](https://www.radix-ui.com) (MIT).
- Fontes [Barlow](https://fonts.google.com/specimen/Barlow) (OFL).
- Logo com máscara de água (cáusticas) feita por um shader WebGL próprio, sem imagem e sem biblioteca de animação. Sem placa de vídeo, a mesma conta roda no processador e mostra a água parada.
- Lista completa das bibliotecas de terceiros e das licenças: [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md).

## Licença

[MIT](LICENSE).
