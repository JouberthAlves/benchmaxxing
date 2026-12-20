<div align="center">

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/logo-agua-dark.webp">
  <source media="(prefers-color-scheme: light)" srcset=".github/readme/logo-agua-light.webp">
  <img src=".github/readme/logo-agua-dark.webp" alt="Benchmaxxing" width="420">
</picture>

<br><br>

**Mexeu no PC? Prove no placar.**<br>
Compara suas rodadas de benchmark antes × depois, dá nota de 0 a 10.000 e põe o seu PC num placar.

<a href="CHANGELOG.md"><img src="https://img.shields.io/badge/versão-1.4.0-1fb8a8?style=flat-square" alt="Versão 1.4.0"></a> <img src="https://img.shields.io/badge/React-19-202020?style=flat-square&logo=react" alt="React 19"> <img src="https://img.shields.io/badge/Vite-8-202020?style=flat-square&logo=vite" alt="Vite 8"> <img src="https://img.shields.io/badge/TypeScript-strict-202020?style=flat-square&logo=typescript" alt="TypeScript strict"> <img src="https://img.shields.io/badge/Tailwind_CSS-v4-202020?style=flat-square&logo=tailwindcss" alt="Tailwind CSS v4"> <img src="https://img.shields.io/badge/shadcn-ui-202020?style=flat-square" alt="shadcn/ui"> <img src="https://img.shields.io/badge/Electron-45-202020?style=flat-square&logo=electron" alt="Electron 45"> <a href="LICENSE"><img src="https://img.shields.io/badge/licença-MIT-202020?style=flat-square" alt="Licença MIT"></a>

**[Baixar o Benchmaxxing](https://jouberthalves.github.io/benchmaxxing-download/)**<br><br>

[Roteiro](#roteiro) · [Próximos passos](#próximos-passos) · [Bateria de testes](#bateria-de-testes) · [Como a nota funciona](#como-a-nota-funciona) · [Como rodar](#como-rodar) · [Changelog](CHANGELOG.md)

</div>

---

Trocou a pasta térmica, pôs um SSD novo, mexeu na BIOS ou atualizou o driver? O Benchmaxxing guarda cada rodada de benchmark com as condições em que ela foi feita e mostra o que mudou em %. Dá nota por peça e geral (0 a 10.000) a partir de uma base de peças pesquisada, compara cada peça com a média do mesmo modelo e põe o seu PC num placar de 21 builds. E mostra quanto a sua placa de vídeo deve render em 6 jogos, com a fonte de cada número.

> **Versão 1.4.0.** O app de desktop (Windows) detecta as peças do PC, importa resultados de benchmarks executados externamente (o FurMark ele roda sozinho, se estiver instalado) e salva o perfil e as rodadas no SQLite local, com os arquivos originais em pastas por rodada. No navegador, também é possível importar resultados e salvar rodadas no armazenamento local, sem guardar os arquivos originais. A nota já sai da base de peças pesquisada (desde a 0.9.0). Desde a 0.10.0 dá para exportar os resultados em PDF e em `.md` (aba Nota) e escolher entre 7 temas (aba Configurações). Desde a 0.11.0 a aba FPS estimado mostra, para 6 jogos, o número publicado em reviews ou uma estimativa com faixa, sempre com a fonte (o Minecraft aparece na tabela, sem estimativa). Desde a 0.12.0 dá para escolher, em Configurações, a bateria Blender, opcional: o app de desktop baixa e roda o Blender Benchmark sozinho, e cada tema com arte tem um desenho diferente em cada aba. Desde a 1.0.0 a base de peças tem também os processadores Intel de desktop (da 6ª geração ao Core Ultra) e o formato dos dados está congelado. Desde a 1.1.0 a base tem os Ryzen AM5 de desktop, mais Core Ultra 200S com CPU-Z e os SSDs PCIe 5.0, e a placa-mãe dos PCs Intel tem nota; desde a 1.2.0 o tipo da memória segue o processador (DDR5 nos AM5 e nos Core Ultra 200S); desde a 1.3.0 o Ranking tem 6 builds AM5 e Intel com DDR5; desde a 1.4.0 o Claude (Desktop ou Code) lê o resumo do PC, as rodadas e as peças compatíveis por um MCP local, só de leitura (aba Configurações, "Ligar ao Claude"). Desde a 0.14.0 a Nota mostra os avisos da rodada (temperaturas, condições e peças fora do esperado), e no desktop dá para pedir dicas com IA, opcionais, com a sua chave da API da Anthropic, da OpenAI ou do Google (desde a 0.15.0). A chave **Dados de exemplo** começa ligada no navegador e desligada no desktop; os dados demonstrativos aparecem com o selo EXEMPLO.

<img src=".github/readme/ranking.webp" alt="Aba Ranking: a pontuação 7.482 pts em destaque, posição 8 de 16 e +6,1% acima da rodada 1; o placar com as 16 builds e a sua linha em verde-água; e as barras rodada 1 (listrada) × rodada 2 (cheia) de CPU, GPU, SSD, RAM e temperatura" width="100%">

## O que ele faz

As imagens abaixo ilustram também recursos em modo de demonstração. A comparação de medições, a nota real, o placar e o FPS estimado por jogo já funcionam.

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
        <li><b>Ranking</b> com 21 builds montadas com a base de peças, do Ryzen 3 3200G com vídeo integrado ao 9950X3D2 com RTX 5090, incluindo AM5 e Core Ultra 200S com DDR5, e uma Threadripper acima do topo ("+10.000").</li>
        <li><b>Acima ou abaixo da média</b>: cada peça testada comparada com a média pública do mesmo modelo.</li>
        <li><b>Histórico</b> de todas as rodadas, cada uma com as condições e a nota.</li>
        <li><b>Meu PC</b> com as peças e a troca por uma similar quando a sua não está na base.</li>
      </ul>
    </td>
  </tr>
</table>

### Ligar ao Claude

No app de desktop (a partir da 1.4.0), o cartão **Claude (MCP)** das Configurações liga o Benchmaxxing ao Claude por um servidor MCP local: dá para perguntar ao Claude sobre o resumo do PC, as rodadas, a comparação entre duas delas e as peças compatíveis da base, sem chave de API. O botão **Ligar ao Claude** abre a extensão `.mcpb` no Claude Desktop, que mostra a janela de instalação; para o Claude Code (precisa do Node.js), o cartão mostra o comando `claude mcp add` pronto para copiar. O servidor lê o resumo que o app grava em `%APPDATA%\Benchmaxxing\mcp\resumo.json` (ao abrir e a cada perfil ou rodada salva), não usa a internet e nunca manda as iniciais, nomes de arquivo nem caminhos de pasta.

O que dá para pedir ao Claude:

- **Ler os dados** (desde a 1.4.0, com o app aberto ou não): `resumo_do_pc`, `listar_rodadas`, `comparar_rodadas`, `detalhes_da_rodada` e `pecas_compativeis`.
- **Conduzir a bateria** (desde a 1.5.0, com o app aberto; quem já tinha a extensão da 1.4.0 clica em **Ligar ao Claude** de novo pra instalar a versão nova, porque o Claude Desktop guarda uma cópia da extensão): `estado_da_bateria` (a chave, o FurMark 2, o log do HWiNFO com a temperatura e o pedido em andamento), `pedir_teste` (só o FurMark 2), `cancelar_teste` e `guia_do_teste` (este também com o app fechado: o passo a passo do CPU-Z, do CrystalDiskMark e do log do HWiNFO, com os textos dos tutoriais do app). O Claude só pede testes com a chave **O Claude pode pedir testes** ligada no cartão (desligada por padrão), e o app pergunta a cada pedido ("Rodar agora?", com Recusar como padrão): sem o clique em Rodar, nada roda. O app roda o FurMark com os argumentos fixos dele, só com o log do HWiNFO sendo gravado, e fecha o FurMark sozinho se a placa de vídeo chegar a 90 °C, o hotspot a 105 °C ou o log parar por 15 s. O resultado volta pro Claude e, com a Nova rodada aberta no FurMark, entra como o do botão; nada é salvo como rodada sem você salvar. CPU-Z e CrystalDiskMark você roda: o Claude só passa o passo a passo. O servidor fala com o app aberto por um named pipe local (sem porta de rede), com um token que o app sorteia a cada abertura (`%APPDATA%\Benchmaxxing\mcp\ponte.json`, apagado ao fechar).

## Roteiro

O que já está pensado para as próximas versões, na ordem. Esta seção é atualizada a cada ideia aprovada e a cada versão lançada: se for codar algo, comece por aqui.

| Versão | O que entra | Situação |
|---|---|---|
| 1.5.0 | **MCP que conduz a bateria:** roda pelo app só o que ele já sabe rodar (FurMark e log do HWiNFO), com lista fixa de testes, confirmação a cada teste e parada por temperatura. CPU-Z e CrystalDiskMark seguem guiados. | Feita, aguardando release |
| 2.0.0 | **Migração para Tauri + Rust.** O processo principal (hoje em Node, na pasta `electron/`) passa para Rust, e a interface React continua a mesma. O app fica bem menor (usa o WebView2 do Windows em vez de levar um Chromium junto). Quem já tem a 1.x precisa ter o banco e as rodadas migrados sem perder nada. | Aprovada, sem data |

Também depois da 1.0.0, ainda sem versão: CapFrameX e PresentMon nos jogos acompanhados, e o letreiro do logo desenhado letra por letra.

Regra que não muda: o HWiNFO grava o log durante a bateria inteira, nas duas baterias. Temperatura, uso e potência vêm dele, não de leituras do Windows.

Ideias aprovadas, ainda sem versão:

- **Recorde pessoal por teste**, com uma comemoração própria de cada tema quando você bate o recorde (fitas, faíscas, pétalas, linhas de velocidade, bandeira quadriculada, folhas). Toca uma vez; com movimento reduzido, só o selo "NOVO RECORDE!".
- **Rodada rápida de ajuste:** um teste só, fora da nota e do ranking, para testar ajustes de BIOS e voltagem em minutos.
- **Pontos por watt e por °C:** mostra se o ajuste deixou o PC mais eficiente, não só mais rápido.
- **Caçador de instabilidade:** conta os erros de hardware (WHEA) durante a bateria, pelo HWiNFO. Pega overclock instável que passou no teste sem travar.
- **Linha do tempo do PC:** a nota ao longo do tempo, com cada "o que você mudou?" marcado.
- **Placar para compartilhar:** imagem do placar com a sua sigla, pronta para Discord ou fórum.
- **"Quanto falta pra subir?":** a troca de peça que leva o seu PC à próxima posição do ranking.
- **Instalador do Windows:** hoje o app sai só em `.zip`.
- **Log do HWiNFO em inglês:** conseguir um log com os nomes das colunas em inglês para testar o importador.
- **Aviso de versão nova:** o app avisa quando sai uma release nova, como o botão do site de download já faz.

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
- [x] Processador só com o CPU-Z: o Cinebench saiu da bateria (o app não roda programa pela linha de comando)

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

- [x] Base de peças: 523 processadores (186 Ryzen e 337 Intel), 83 placas de vídeo, 322 vídeos integrados (64 AMD e 258 Intel) e 90 discos, com selo (firme, fonte única, estimativa)
- [x] As 21 builds com nota calculada da base (6 AM5 e Intel desde a 1.3.0), mais uma Threadripper acima do topo
- [x] Pesos e regras da nota definidos (ver "Como a nota funciona")
- [x] "Procurar uma peça com desempenho parecido" quando a sua não está na base
- [x] "Entre iguais": melhor que X% das placas de vídeo do mesmo modelo
- [x] Processadores Intel: 337, da 6ª geração ao Core Ultra 200S (66 com CPU-Z de fontes verificadas: 9 firmes, 44 de fonte única e 13 estimativas no single; os outros entram pela ficha, sem média) e 258 vídeos integrados (70 com FurMark)
- [x] FPS estimado por jogo: número publicado em reviews ou estimativa com faixa, com o Cyberpunk medido como segunda estimativa (0.11.0)
- [x] Bateria Blender, opcional: o Blender Benchmark no processador e na placa de vídeo, com base tirada do Blender Open Data e placar próprio (0.12.0)
- [x] Conferir o launcher do Blender de verdade no Windows (0.12.1)

Depois:

- [x] Temas: 7 temas com o mesmo layout, na aba Configurações (as cores ficam em `src/styles/tokens.css`) (0.10.0)
- [x] Exportar os resultados em PDF e em `.md` (0.10.0)
- [x] Um desenho diferente em cada aba nos temas Garagem, Cerejeira e Natureza, e a garota do Mangá jogando na tela do Blender (0.12.0)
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

### Bateria Blender (opcional)

Escolhida na aba Configurações. Troca o CPU-Z e o FurMark 2 pelo Blender Benchmark: o Blender 4.5.0 renderiza 3 cenas (monster, junkshop e classroom) no processador e depois na placa de vídeo, e cada uma vira amostras por minuto. O CrystalDiskMark e o log do HWiNFO continuam.

- **No app de desktop**, o app roda tudo sozinho. Na primeira vez, ele pergunta antes de baixar o launcher, o Blender e as cenas (cerca de 0,9 GB, do site oficial da Blender). Nada é enviado ao Open Data.
- **No navegador**, você roda o Blender Benchmark por fora e digita as amostras por minuto de cada cena.
- O Blender 4.5 não roda nas RX 570 a 590 nem no vídeo integrado: com essas placas, a bateria Blender fica desligada.
- Rodadas das duas baterias não se comparam: a Nota, o Ranking e o Comparar separam por bateria.

## Como a nota funciona

Cada peça recebe uma nota de 0 a 10.000, comparando a sua medição com a melhor peça comum da base (CPU: Ryzen 9 9950X3D e 9950X3D2; GPU: RTX 5090; disco: Samsung 9100 PRO). A escala é comprimida pela raiz quadrada: metade do desempenho do topo vale 7.071, e um PC que funciona nunca fica perto de 0. A nota geral é a média ponderada:

```text
nota geral = soma(peso × nota da peça) ÷ soma dos pesos
```

| Peça | Peso | De onde vem a nota |
|---|---|---|
| CPU | 25% | CPU-Z bench |
| GPU | 30% | FurMark 2 |
| Armazenamento | 10% | CrystalDiskMark, NVMe × SATA |
| RAM | 10% | Quantidade, frequência e dual channel |
| Fonte | 5% | Folga de potência e certificação 80 Plus |
| Placa-mãe | 5% | PCIe, M.2 e chipset |
| Temperatura | 15% | Pico do processador no stress do CPU-Z (log do HWiNFO), pela distância até o limite do modelo |

Quando falta um teste, a peça usa a média pública do modelo (selo "pela base") e a nota avisa que está incompleta. A base de peças fica em `docs/pesquisa-base/` (pesquisa com as fontes) e vira `src/data/base/base.json` com `npm run base`.

Na bateria Blender, a CPU e a GPU usam a soma das amostras por minuto das 3 cenas, contra o topo da base Blender (CPU: Ryzen 9 9950X3D; GPU: RTX 5090), na mesma escala; as outras peças seguem as regras acima, e a temperatura é o pico do processador no render do Blender. A base Blender é a mediana das execuções do Blender 4.5.0 no snapshot do Blender Open Data (dados CC0) e vira `src/data/base/blender.json` com `npm run base:blender`.

## Como rodar

Precisa do Node.js.

```bash
npm install
npm run dev          # http://localhost:5173 (versão de navegador)
npm start            # app de desktop em desenvolvimento (Electron)
npm run make         # app de desktop em .zip, em out/make/zip/win32/x64/
npm run mcp          # servidor MCP (out-mcp/server/index.cjs) e a extensão do Claude (out-mcp/benchmaxxing.mcpb)
npm run build        # checa os tipos e gera dist/
npm run typecheck    # o app (src/ e o servidor MCP em mcp/) e o processo do Electron (electron/)
npm run lint
npm test             # roda os testes uma vez (npm run test:watch deixa rodando)
```

A cada versão lançada, o zip também vai pras Releases do repositório público [benchmaxxing-download](https://github.com/JouberthAlves/benchmaxxing-download), que guarda o [site de download](https://jouberthalves.github.io/benchmaxxing-download/): o botão "Baixar" do site pega o zip da release mais nova de lá. Este repositório é privado, então quem não tem acesso só baixa por lá.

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
mcp/                      servidor MCP (Node puro: leitura e a ponte com o app aberto) e o manifest da extensão do Claude
forge.config.mts          empacotamento (Electron Forge 8, .zip pro Windows)
docs/                     pesquisa de interfaces, paletas e logos
_spec/spec.md             o spec que guia o código
```

## Versões

O app segue o [Versionamento Semântico](https://semver.org/lang/pt-BR/). Desde a `1.0.0`, o número do meio sobe quando entra coisa nova e o último, quando é só correção. O primeiro só subiria se uma versão deixasse de ler os dados da 1.0, o que os testes de formato congelado impedem (ver `_spec/spec.md`, "v1.0.0: formatos congelados").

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
