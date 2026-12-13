# Bateria de testes da v0.13.0 ("acabamento")

Relatório de entrega da bateria de testes passada no app inteiro, nos 7 temas, de 12 a 13/12/2026.
Plano: seção "v0.13.0: acabamento" de `_spec/spec.md`. Nada foi commitado.

**Como foi feito.** Auditoria em paralelo por parte. Cada achado passou por um cético, que reproduziu o
problema e testou a correção proposta. Depois veio a correção, com um teste puro (Vitest) pra cada mudança de
comportamento, e por fim a conferência na versão de navegador (Chrome sem janela, puppeteer, em
`localhost:5173` e no `dist/` servido localmente).

**Resultado.** 37 achados confirmados (4 bloqueadores, 24 "corrigir", 9 menores). 34 foram corrigidos. Dos
outros três, um era só do ambiente (o servidor estava fora do ar na primeira passada; as passadas seguintes
foram feitas com ele no ar), um foi adiado (protocolo próprio pra CSP, item 7) e um foi resolvido por outra
correção (diálogo de jogos a 375 px, item 3).

**Testes.** 76 arquivos e 1.627 testes passando (`npx vitest run`). `tsc --noEmit` passa no app e no
`electron/`. Testes novos da v0.13.0: 57 em 7 arquivos novos (`electron/guardas`, `navegacaoAbas`,
`platform/navegador`, `jogos/outroJogo`, `MeuPc/fonteDigitada`, `Relatorio/RelatorioPdf`, `Rodadas/textos`),
mais 57 casos acrescentados nos arquivos que já existiam (`numeroDigitado`, `perfil`, `rodada`, `tokens`,
`decoracoes`, `blender`, `blenderCanais`, `pecas`).

---

## 1. Campos no pior caso

**O que foi testado e como.** Todos os campos de todas as telas: iniciais, nome da rodada, condições, os
resultados digitados de CPU-Z, FurMark, CrystalDiskMark, HWiNFO e Blender, Meu PC (RAM, fonte, discos), jogos,
"o que mudou" e a busca de peça. Os casos foram: colar 600 letras, letra em campo de número, negativo, `1e5`,
vírgula e ponto, campo vazio e clique duplo em salvar. Isso foi feito na tela (componentes montados numa página
de teste e no app servido) e pela ponte: os mesmos handlers de `perfil:salvar` e `rodadas:salvar`, chamados com
um `electron` falso.

**O que falhou e foi corrigido:**
- **Bloqueador: o ponto decimal sumia.** "559.6", que é como CPU-Z, CrystalDiskMark, HWiNFO e Blender mostram
  o número, virava 5596 (10 a 100 vezes maior). Agora um ponto sozinho é a vírgula decimal, e "1.234,5" e
  "1.234.567" continuam lidos como milhar. A tecla e a colagem seguem a mesma regra.
  Arquivos: `numeroDigitado.ts` e `Campo.tsx`.
- **A ponte aceitava o pior caso.** Eram aceitos RAM de -5 GB, fonte de 1e300 W, nome de CPU com 100.000
  letras, 500 jogos, CPU-Z de -5 e ambiente a -500 °C. Agora `perfilNosLimites`, `specsNosLimites` e
  `rodadaNosLimites` (em `perfil.ts` e `rodada.ts`) recusam isso no salvar. A leitura do banco não mudou.
- **Erro sem foco.** Ao salvar com campo vazio ou inválido, o foco não ia pro primeiro erro, e uma "," sozinha
  bloqueava sem marcar o campo. Agora o foco vai pro primeiro `aria-invalid` e a "," dá "Digite um número."
  Isso vale em `ItemBateria`, `ItemBlender` e `EditarPecas`.
- **O nome digitado em "+ Outro jogo" se perdia** ao clicar em "Salvar jogos" ou "Concluir". Agora ele vai
  junto; se não for válido, o erro aparece no campo (`outroJogo.ts`).
- **O PDF não quebrava o texto longo sem espaço.** No pior caso, o texto passava até 759 mm da folha A4. Agora
  passa 0 mm (`RelatorioPdf.css`, com `overflow-wrap: anywhere` só no texto livre).
- **Watts no Meu PC.** Cada tecla gravava: digitando "2500", o "250" do meio já ia pro perfil. Agora grava ao
  sair do campo ou no Enter, e só um valor válido (`fonteDigitada.ts`).

**O que ainda falha.** Nada conhecido nesta seção.

**O que não foi testado.** O clique duplo em salvar e a ponte não foram testados na janela real do Electron
(ver "Não testado").

## 2. Fluxos de ponta a ponta

**O que foi testado e como.** Na versão de navegador, com scripts puppeteer em perfis de navegador
descartáveis:
- a primeira abertura (boas-vindas nos 3 passos);
- duas rodadas Clássica (primeira e "pasta térmica") e uma rodada incompleta (sem FurMark);
- Nota, Ranking (Clássica e Blender), Comparar e Rodadas (excluir);
- exportar `.md` (baixado e conferido) e PDF;
- Configurações: os 7 temas, com e sem movimento reduzido, e a troca de bateria, também no meio de uma rodada;
- duas abas abertas ao mesmo tempo.

Todos os 12 roteiros terminaram com 0 erros no console. Os dados de teste ficaram só nesses perfis
descartáveis, que foram apagados ao fechar. Nada foi gravado no navegador nem no app do usuário.

**O que falhou e foi corrigido:**
- **Bloqueador, só no navegador: duas abas se apagavam.** Com o app aberto em duas abas, salvar numa delas
  apagava as rodadas salvas na outra, trazia de volta rodadas excluídas e desfazia edições do perfil. Agora
  cada gravação parte do que está gravado naquele momento: a rodada da vez entra ou sai da lista, e o perfil é
  mesclado campo a campo. As abas também se atualizam pelo evento `storage` (`platform/navegador.ts` e
  `App.tsx`).
- **Nome padrão repetido.** Depois de excluir uma rodada, a próxima sem nome repetia uma "Rodada 2" que já
  existia. Agora `nomePadraoRodada` pula os nomes que já existem (`rodada.ts`).
- **Beco sem saída com "Dados de exemplo" ligado** (o padrão no navegador). A rodada digitada não era salva e
  "Ver a nota" mostrava a nota do exemplo. Agora o passo 4 explica isso e tem o botão "Desligar os dados de
  exemplo", que mantém o que foi feito (`NovaRodada.tsx`).
- **Texto errado no navegador.** A confirmação de excluir falava da pasta de arquivos originais, que não
  existe no navegador. Agora essa frase aparece só no desktop (`Rodadas/textos.ts`).
- Os problemas de foco encontrados nesta seção estão na seção 5.

**O que ainda falha.** Nada conhecido nesta seção.

**O que não foi testado:**
- Os arquivos reais de exemplo não foram soltos na tela nesta passada; os resultados foram digitados. A
  leitura dos arquivos continua coberta pelos testes de leitura do Vitest.
- No navegador, a rodada Blender é só digitada. O Blender Benchmark de verdade (download e execução do
  launcher) não foi rodado, por regra.

## 3. Larguras

**O que foi testado e como.** As 8 abas foram abertas nos 7 temas em 375, 768 e 1280 px (a auditoria também
usou 1024, 1440 e 1920). Em cada combinação foram medidos a rolagem lateral (`scrollWidth` contra
`clientWidth`), os elementos que saem da tela e o tamanho de cada alvo clicável. Para checkbox, rádio e chave,
o rótulo conta como parte do alvo. Os diálogos foram abertos a 375 px.

| Medida | Antes (padrão e Mangá) | Depois (7 temas) |
|---|---|---|
| Telas com rolagem lateral a 375 px | 11 de 16 | 0 de 56 |
| Telas com rolagem lateral a 768 e 1280 px | 0 | 0 de 112 |
| Alvos abaixo de 44 px a 375 px | 256 de 318 (80%) | 0 de 1.225 |
| Alvos abaixo de 44 px a 1280 px | 318 de 350 (91%) | 385 de 1.225 (31%) |

**O que falhou e foi corrigido:**
- **Coluna de abas a 375 px.** A coluna de 168 px não encolhia, então 5 das 8 abas rolavam pro lado. Até
  760 px ela agora vira uma barra em cima, que rola na horizontal; a aba aberta fica sempre à vista e a lista
  passa a `aria-orientation="horizontal"` (`tokens.css` e `navegacaoAbas.ts`).
- **Diálogo "Jogos acompanhados" mais largo que a tela** a 375 px. Resolvido pela correção acima. A tela foi
  conferida e o `dialog.tsx` não precisou mudar.
- **Mangá em tela estreita.** O mascote e o "ドン" cobriam o texto do Ranking, e o balão "6º lugar!" ficava
  fora da tela. Agora a arte some até 760 px (`decoracoes.css`).
- **FPS estimado.** Textos escondidos ("não mediu", só pra leitor de tela) escapavam da caixa da tabela e
  faziam a página rolar pro lado. Corrigido com `position: relative` em `.fps-tabela-caixa`.
- **Alvos de toque.** Com toque ou até 760 px, botões, campos, chips, abas, itens e linhas do placar têm 44 px.
  No desktop, as linhas do placar têm no mínimo 24 px (`tokens.css`, `Placar.css`, `jogos.css`, `MeuPc.css` e
  `Rodadas.css`).

**O que ainda falha (pelo critério da bateria, 44 px).** Com mouse e acima de 760 px, 385 de 1.225 alvos
(31%) ainda têm menos de 44 px:
- os botões pequenos, com 28 px ("Testar introdução", "Trocar peça", "Ver nota", "Comparar com…", "Abrir
  passo");
- as linhas do placar, com 24 px;
- os checkboxes de condições e de "o que mudou", com 16 px mais o rótulo.

Todos passam no mínimo AA da WCAG 2.2 (24 px, critério 2.5.8). Os 44 px são do nível AAA (2.5.5). Foi uma
decisão manter o desktop denso; dá pra mudar se você quiser 44 px em tudo.

**O que não foi testado.** A janela mínima do desktop (960 × 640) não foi aberta no Electron. A largura mais
próxima testada no navegador foi 1024 px.

## 4. Desempenho

**O que foi testado e como.** A versão de navegador do `dist/` (build das 01:57 de 13/12, sem arquivo de `src/`
mais novo que ele) foi servida localmente e medida no Chrome a 1440 px, com a CPU normal e com a CPU 4x mais
lenta (emulada). Script: `correcoes-0130/desempenho/medir.cjs` no rascunho da sessão.

| Medida | CPU normal | CPU 4x mais lenta |
|---|---|---|
| Maior pintura (LCP) | 1,18 s | 1,90 s |
| DOMContentLoaded | 91 ms | 367 ms |
| Mudança de layout (CLS) | 0 | 0 |
| Tarefas longas na abertura | 1 (88 ms) | 2 (735 ms no total, a maior de 505 ms) |
| Troca de aba (até 2 quadros) | 7 a 34 ms | 7 a 25 ms; a Nota leva 215 ms (uma tarefa de 189 ms) |
| Memória JS depois das 8 abas | 5,2 MB | 6,2 MB |

O JS principal tem 594 KB (183 KB com gzip). O `dist/` inteiro tem 5,9 MB, a maior parte imagens WebP das
artes dos temas; a maior delas é o mascote animado do Mangá, com 739 KB. Com a tela parada, o app não pede
quadros: 0 `requestAnimationFrame` em 1,5 s, depois de 5,6 s de tela aberta.

**O que falhou e foi corrigido.** Nada nesta seção.

**O que ainda falha.** Nada bloqueante. Ponto de atenção: com a CPU lenta, abrir a Nota tem uma tarefa de
cerca de 190 ms (o odômetro e os gráficos montam juntos).

**O que não foi testado.** O desempenho da janela do Electron, a abertura a frio do app instalado e o uso de
memória do processo principal.

## 5. Acessibilidade (WCAG 2.2 AA)

**O que foi testado e como:**
- **Contraste.**
  - Teste automático dos pares de tokens dos 7 temas (`tokens.test.ts`, agora também com os pares que o app
    usa de fato).
  - Leitura do DOM nas 8 abas × 7 temas (1.779 itens, com os estados de foco, diálogo, menu e chave desligada).
  - Leitura dos pixels da tela de verdade, com arte e fundo, a 1024, 1440 e 1920 px (5.871 textos a 1440 px).
- **Teclado.** Tab, setas, Esc e Enter em todas as abas e diálogos: foco visível, ordem, foco preso no
  diálogo e devolvido ao fechar.
- **Nomes e papéis.** Pela árvore de acessibilidade: nenhum controle sem nome, um `h1` por tela, um `main`.
  Regiões vivas medidas em caracteres por anúncio.
- **Movimento.** `prefers-reduced-motion` ligado nos 7 temas: odômetro parado, placar sem animação de
  entrada, troca de tema sem transição, 0 animações 60 ms depois da troca, 0 `requestAnimationFrame` no
  Ranking.

**O que falhou e foi corrigido.** Contraste:
- **Cerejeira, Ranking.** O cabeçalho ficava sobre o galho claro, com 1,46:1 no pior ponto. O Ranking voltou
  ao galho apagado (`temas.css`).
- **Natureza (e um mascote do Mangá).** A arte de cada aba era pintada sobre células, um Select e texto. A
  vinha agora fica no espaço acima do card e só encosta na borda (`decoracoes.css`, com teste).
- **Tela estreita (até 760 px).** A arte ficava atrás do texto, com 1,21 a 1,35:1. Agora toda arte some até
  760 px.
- **Linha do tempo do log** ("Conferir os trechos do log"): os nomes dos trechos ficavam abaixo de 4,5:1 em 4
  temas. Cada cor de peça ganhou uma tinta própria (`--peca-*-tinta`, ≥ 4,5:1).
- **Mangá.** O vermelho `--brand-hi` só passa sobre branco puro, mas era usado em três textos sobre bege,
  trama ou rosa. Esses textos mudaram de cor.
- **Padrão.** A chave "Dados de exemplo" desligada tinha 2,91:1. Agora tem 3,03:1 (`--line-controle`
  `#797979`).
- **Claro.** A etiqueta "completa" tinha 4,46:1. Agora tem 4,76:1 (`--ok` `#1a7537`).

Depois das correções, a leitura dos pixels a 1440 px já não acha o cabeçalho da Cerejeira nem os "—" da
Natureza.

**O que falhou e foi corrigido.** Teclado e leitor de tela:
- **Setas na lista de abas.** Ao chegar na "Nova rodada" pelas setas, a tela inteira virava "Preparar a
  bateria" (mudança de contexto no foco, critério 3.2.1). Agora as setas só trocam o painel. A preparação
  abre no clique, no Enter ou no Espaço (`navegacaoAbas.ts`).
- **Foco caindo no `<body>`.** Isso acontecia:
  - ao fechar o diálogo de troca de bateria: agora o foco volta pro rádio marcado;
  - ao escolher ou tirar peça no Meu PC e na boas-vindas: agora vai pro botão "Trocar…" da linha, e uma linha
    de status anuncia "CPU: …";
  - ao adicionar jogo em "+ Outro jogo" ou desligar um jogo próprio: agora vai pro "+ Outro jogo" ou pro chip;
  - ao confirmar "Parar de acompanhar" dentro do diálogo de jogos: antes isso quebrava a armadilha de foco do
    diálogo aberto por baixo.
- **Nome acessível diferente do rótulo** (critério 2.5.3). "Ver nota" se chamava "Ver a nota da …". Agora é
  "Ver nota da …" e "Abrir pasta da …".
- **FPS estimado.** O painel inteiro era região viva e lia até 1.239 caracteres a cada célula. Agora uma linha
  de status anuncia só a célula escolhida.
- **Zoom no desktop** (critério 1.4.4). Ctrl + / - / 0 e Ctrl + roda não faziam nada. Agora o zoom vai de 50%
  a 300% (`electron/guardas.ts`). O relatório em PDF continua saindo em 100%.

**O que ainda falha.** A leitura dos pixels ainda aponta trechos que não são texto a ler:
- o logo "maxx" do Mangá (logotipos são isentos);
- os ideogramas decorativos 桜 (Cerejeira) e ドン (Mangá);
- 51 dígitos na Nota do Mangá, que são da fita do odômetro, recortados pela coluna (`overflow: hidden`) e
  fora da janela visível.

Nenhum desses foi tratado como falha.

**O que não foi testado:**
- **Leitor de tela de verdade.** Precisa de você (roteiro no fim).
- **Detector do Impeccable.** Não foi rodado porque `npx impeccable detect` precisa da sua liberação (foi
  barrado duas vezes). Para rodar com o servidor de dev no ar, em 1440 e 390 px:
  `npx impeccable detect http://localhost:5173` (contraste, texto abaixo de 11 px, palavra sozinha na última
  linha).
- **Teclado na janela real do Electron.** Não foi testado; o comportamento da página é o mesmo, mas a janela,
  o zoom e os atalhos não foram exercitados nela.

## 6. SEO e compartilhamento

**Não se aplica ao app de desktop.** Ele não é uma página pública: não tem busca, link nem prévia em rede
social.

Na versão de navegador, que hoje só roda local (`npm run dev` e o `dist/`, sem endereço público), o que vale
está presente:
- `lang="pt-BR"`;
- `<title>Benchmaxxing</title>`;
- `viewport`;
- favicons de 16, 32 e 192 px.

Não há `meta description` nem tags Open Graph. Elas só farão sentido se a versão de navegador for publicada.
Um detalhe: `color-scheme` está fixo em `dark`, e no tema Claro as barras de rolagem nativas continuam
escuras.

## 7. Segurança do desktop

**O que foi testado e como.** Leitura do código do processo principal e do preload:
- remetente de cada canal da ponte;
- entrada validada;
- CSP;
- navegação e janelas novas;
- conteúdo remoto;
- download do launcher do Blender.

As decisões foram passadas pra um módulo sem `electron` e testadas no Vitest. A ponte foi exercitada pelo
pior caso dos campos (seção 1).

**O que falhou e foi corrigido:**
- **Launcher do Blender sem conferência de integridade.** O zip baixado era extraído e o exe rodava sem hash
  fixo, e o endereço final depois dos redirecionamentos não era conferido. Agora:
  - o SHA-256 do `benchmark-launcher-cli.exe` 3.3.0 é fixo, e o exe só roda (nem o `--version`) se bater;
    senão é apagado, com a mensagem "integridade";
  - o endereço final tem de ser https no host oficial;
  - um launcher já na pasta é conferido uma vez por abertura do app (`electron/blender.ts`).
- **Ponte aceitava o pior caso.** Ver seção 1.
- **Diálogo da pasta do log.** Abria numa pasta qualquer mandada pela página. Agora só abre numa pasta
  conhecida (escolhida nesta sessão ou salva no perfil); senão abre em `Documentos\logs`.
- **Decisões da seção 7 sem teste.** O remetente, a página do app (`file://`, `%20` e `?relatorio=`), quem
  chama cada canal, as janelas novas e a navegação foram pra `electron/guardas.ts`, com testes.

**O que ainda falha (adiado).** Em `file://`, o `'self'` da CSP cobre qualquer arquivo local, porque a página
não é servida por um protocolo próprio. O próximo passo é `protocol.handle('app')`, servindo só a pasta do
renderer. Ficou anotado no `main.ts`. Foi adiado porque mexe no build, nos fuses e no endereço do relatório de
uma vez. O risco é baixo: a CSP já fecha `script-src` e não há conteúdo remoto.

**O que não foi testado:**
- A janela real do Electron não foi aberta (sem `npm start`, por regra), e o pacote instalado não foi
  inspecionado.
- O launcher do Blender não foi baixado nem rodado, e nenhum site do Blender foi acessado. O hash fixo vem da
  pesquisa da v0.12.0. Se o download falhar por "integridade" no seu teste, o hash precisa ser conferido.

---

## Não testado (precisa de você)

1. **Janela real do Electron.** Abra com `npm start` e confira:
   - Ctrl + / - / 0 e Ctrl + roda;
   - a janela no mínimo (960 × 640) sem rolagem lateral;
   - o FurMark pelo app;
   - a bateria Blender de verdade (download, conferência do SHA-256 e execução);
   - exportar PDF;
   - excluir uma rodada (a pasta de originais deve sumir).
2. **Detector do Impeccable** em 1440 e 390 px (seção 5).
3. **Leitor de tela:** o roteiro abaixo.

## Roteiro curto pro Narrador do Windows

Leva uns 15 minutos. Use o app de desktop (ou `npm run dev` no Edge). Comece com "Dados de exemplo" desligado
em Configurações. Atalhos:
- **Ctrl + Win + Enter** liga e desliga o Narrador;
- **Ctrl** cala a fala;
- **Caps Lock + Espaço** liga e desliga o modo de varredura;
- no modo de varredura, **H** pula pro próximo título e **B** pro próximo botão.

Em cada passo, anote o que for diferente do esperado.

1. **Abertura.** Ligue o Narrador e abra o app. Esperado: ele lê o título da janela e o título da tela.
2. **Lista de abas.** Tab até a lista de abas. Esperado: "Ranking, aba, 1 de 8, selecionada" (ou parecido).
   Desça com as setas até "Nova rodada". Esperado: o painel troca, mas a tela "Preparar a bateria" não abre
   sozinha. Aperte Enter: agora ela abre.
3. **Nova rodada, passo 1.** Tab pelas condições. Esperado: cada checkbox com nome e estado ("marcado" ou
   "não marcado"). Espaço marca e desmarca.
4. **Erro no formulário.** No passo 2, abra o CPU-Z, deixe um campo vazio, digite só "," no outro e salve.
   Esperado: o foco vai pro primeiro campo com erro, e o Narrador lê o campo e a mensagem ("Preencha este
   campo." ou "Digite um número.").
5. **Número com ponto.** Digite "559.6" e salve. Esperado: lido como 559,6, e o número salvo é 559,6 (não
   5596).
6. **Salvar a rodada.** No passo 4, salve e depois abra a Nota. Esperado: o título da Nota e a nota geral
   lidos uma vez, sem ler os dígitos do odômetro um por um.
7. **Meu PC.** Em "Trocar peça: CPU", busque uma CPU (o resultado da busca é anunciado: "N peças na base") e
   escolha. Esperado: "CPU: <nome>." e o foco no botão "Trocar peça: CPU".
8. **Jogos.** Em "+ Acompanhar outro jogo", digite um nome em "+ Outro jogo" e, sem adicionar, aperte "Salvar
   jogos". Esperado: o jogo fica salvo. Dentro do diálogo, o Tab não sai dele. No Esc, o foco volta pro botão
   que abriu.
9. **FPS estimado.** Escolha 2 ou 3 células da tabela. Esperado: uma linha curta por escolha ("<jogo> <preset>
   <resolução>. Detalhes no painel ao lado."), não o painel inteiro.
10. **Rodadas.** Em "Ver nota da <rodada>", confira que o nome falado começa com "Ver nota". Em "Excluir
    <rodada>", abra o diálogo. Esperado: o título e o texto lidos e o foco em "Cancelar". Cancele: o foco
    volta pro "Excluir".
11. **Configurações.** Troque o tema com as setas. Esperado: cada tema lido com nome e "selecionado", e o foco
    fica no rádio. Troque a bateria pra Blender e cancele. Esperado: o foco volta pro rádio "Clássica".
12. **Fim.** Desligue o Narrador (Ctrl + Win + Enter) e apague a rodada de teste em Rodadas.

## Detector do Impeccable (v1.0.0)

**O que rodou.** `npx impeccable detect` 4.13.11 contra a versão de navegador (`localhost:5173`, servidor de
dev), com o seu ok. Nenhuma chamada de IA. A telemetria ficou desligada pelas variáveis `DO_NOT_TRACK` e
`IMPECCABLE_NO_TELEMETRY`, sem mudar a configuração do Impeccable.
- **Boas-vindas** (primeira abertura), pela URL, em 1280 × 800 e 390 × 844 (`--viewport`).
- **O resto do app** pelo `--cdp`. Um Chrome sem janela, com perfil descartável, foi posto em cada estado e o
  detector leu a página como estava, sem navegar. Foram 8 abas × 7 temas × "Dados de exemplo" ligado e
  desligado, em 1280 e 390 px: 224 telas. Mais a "Preparar a bateria" nos 7 temas, nas duas larguras.
- **Por conta própria**, porque o detector não vê isso:
  - rolagem lateral a 390 px nas mesmas 112 telas;
  - texto abaixo de 11 px contando `::before`/`::after` e o `<text>` dos SVGs, na escala da tela.

**O que achou e foi corrigido:**
- **Palavra sozinha na última linha** (`straggler`), em texto corrido a 390 px. Exemplos: "peças." no
  Ranking, "concluir." na Nova rodada, "PC." em Rodadas, "detalhes." em Configurações, "nota." no Meu PC e
  "61,5)." na conta do FPS a 1280 px. Os títulos já usavam `text-wrap: balance`. Agora `p` e `li` usam
  `text-wrap: pretty` (`tokens.css`). Antes: 48 achados. Depois: 0.
- **Linha longa demais** (`line-length`). A explicação de cada item da Nota chegava a 90 a 98 letras por
  linha a 1280 px. Agora fica em `max-width: 60ch` (`Nota.css`). Antes: 11 achados. Depois: 0.
- **Texto abaixo de 11 px**, achado pela conferência própria. Os microrrótulos em katakana do Mangá ao lado
  dos títulos tinham 9 px ("スコア", na Nota) e 10,8 px (nas outras telas). Agora têm piso de 11 px
  (`font-size: max(11px, …)` em `temas.css`).
- **Teste novo:** `src/styles/leitura.test.ts`, com 6 testes:
  - `balance` nos títulos e `pretty` no texto corrido;
  - a medida da Nota em até 65 ch;
  - nenhum `font-size` em px ou rem abaixo de 11 px nos `.css` de `src/`;
  - o piso de 11 px nos rótulos em katakana.

**Aceito, e por quê.** Depois das correções sobram estes achados, os mesmos nas duas larguras:
- **Contraste baixo (`low-contrast`), 18 por largura:**
  - o "maxx" do logo do Mangá (texto vazado, que o detector lê como #111 sobre #111) e o mesmo logo na
    miniatura de Configurações. É logotipo, isento;
  - o carimbo 桜 da Cerejeira, com 3,5:1. É ideograma decorativo (`aria-hidden`) e, em 22 px semibold, é texto
    grande: passaria mesmo assim (≥ 3:1).
  Os dois já estavam aceitos na seção 5.
- **Escolhas de desenho dos temas**, não defeitos:
  - `side-tab`: o fio da aba ativa, o fio do passo atual e a borda à esquerda dos avisos;
  - `gradient-text`: os logos dos temas e as miniaturas deles;
  - `repeating-stripes-gradient`, `radial-halo` e `cream-palette`: a trama e o papel bege do Mangá, a
    fibra da Garagem e o halo da Natureza;
  - `nested-cards`: a caixa "o que mudou" e o aviso dentro do card do passo.
- **Cursor piscando (`blinking-cursor`)**, na boas-vindas. É o cursor do campo das iniciais (InputOTP), um
  campo de verdade: só aparece com foco e para com o movimento reduzido.
- **Logo das miniaturas de tema** em 10,8 px a 390 px (Configurações). É logotipo de amostra, `aria-hidden`.

**Resultado.** Nenhum achado de texto abaixo de 11 px pelo detector. Nenhuma tela com rolagem lateral a
390 px (0 de 112). As 224 telas, a boas-vindas e a "Preparar a bateria" estão sem achado que não seja um dos
aceitos acima.

**O que não foi coberto.**
- Os diálogos abertos (jogos, troca de bateria, excluir) e a tela cheia do Blender não passaram pelo
  detector.
- Com "Dados de exemplo" desligado, as telas foram lidas vazias, sem rodadas salvas.
