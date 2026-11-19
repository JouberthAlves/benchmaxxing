# Pesquisa das interfaces: síntese (2026-11-19)

Gerada pelo workflow benchmark-ui-research. Dados brutos por app em `pesquisa-interfaces.json`.

# Benchmaxxing: síntese da pesquisa de interface e direções de redesign

## 1. A linguagem visual que as ferramentas de benchmark e monitoramento compartilham

- **Fundo cinza neutro em três degraus, sem azul e sem sombra.** A profundidade vem só da troca de cinza:
  - OCCT: #1C1C1E, #252528 e #2E2E31.
  - Adrenalin: #202020, #282828 e #303030.
  - NVIDIA app: #191919, #222222 e #292929.
  - NZXT CAM vai de #141414 a #2E2E2E, iCUE usa #1E1E1E e #262626, e o skin Win11 do Afterburner usa #202020 e #2B2B2B.
  - Só o Cinebench puxa para um cinza-azulado (#1B1F24). 3DMark, Procyon e Geekbench são claros.
  - O v1 usava #12151B, um navy, e isso destoa de quase todas essas ferramentas.
- **Uma única cor de marca, usada só para estado ativo, seleção e ação principal.** OCCT e Adrenalin usam vermelho, a NVIDIA usa verde #76B900, o NZXT usa roxo, o Cinebench 2026 usa ciano, o 3DMark usa laranja e o iCUE usa amarelo. O OCCT reserva o verde só para o botão START. O v1 tinha amarelo, vermelho e azul competindo entre si.
- **Cantos retos ou quase retos (0 a 2px), sem gradiente nem brilho.** Vale para OCCT, Adrenalin e NVIDIA app. O OCCT corta um canto dos botões e chips em chanfro.
- **O número segue sempre a mesma fórmula:** número grande, unidade pequena e cinza logo depois, dígitos tabulares alinhados à direita.
  - No OCCT, a unidade tem cerca de 55% do tamanho do número.
  - No Adrenalin, o número tem 26 a 30px em peso leve.
  - Na NVIDIA, o número tem cerca de 30px em peso médio.
  - No Afterburner e no RTSS, a unidade vira sobrescrito.
- **Rótulos curtos em CAIXA ALTA.** Aparecem na navegação e nos títulos de seção do OCCT, no overlay do Adrenalin ("GPU UTIL") e no HUD da NVIDIA. No Cinebench, os cabeçalhos de seção são caixa alta minúscula e espaçada.
- **Densidade média-alta, mas poucas decisões por tela.** É o caso de OCCT, Adrenalin e CrystalDiskMark. O excesso do HWiNFO, com centenas de linhas, é justamente a reclamação dos usuários dele.
- **Gráficos:**
  - Linhas finas e planas, sem preenchimento ou com preenchimento chapado. O Adrenalin usa minigráficos sem eixo, que mostram só a forma.
  - Uma cor fixa por subsistema: Adrenalin, RTSS e o monitoramento do 3DMark e do Procyon.
  - Vários gráficos empilhados sobre o mesmo eixo de tempo: Procyon, WinPEP e HP Tuners.
  - Marcadores de fase tracejados: 3DMark e Procyon.
- **Barras dentro da célula em vez de gráficos.** A barrinha de 3px abaixo de cada sensor no OCCT, a célula que se preenche no CrystalDiskMark, as barras do Geekbench e a faixa proporcional atrás de cada linha do ranking do Cinebench.
- **Navegação de dois tipos:**
  - Coluna lateral de ícone com rótulo, com uma barra de destaque no item ativo: OCCT, NVIDIA app e NZXT.
  - Abas no topo com sublinhado: Adrenalin, 3DMark e CapFrameX.
- **Rankings em tabela:**
  - No OCCT, a linha de cabeçalho é cheia na cor de marca, há medalhas no top 3, as linhas alternam de tom e a pontuação aparece na cor de marca.
  - No Cinebench, o PC do usuário entra na lista na sua posição, como uma linha cheia na cor de destaque.

## 2. O que pegar do OCCT e do AMD Adrenalin

**OCCT**
- **Faixa fixa de hardware no topo de todas as telas.** Um bloco por peça (CPU, RAM, GPU) com o modelo e 4 a 6 números grandes. A unidade é pequena e cada número tem embaixo uma barra de 3px proporcional ao valor: verde, ciano, ou amarelo-laranja quando o valor está alto. No Benchmaxxing, essa faixa pode mostrar a pontuação de cada peça e o delta antes x depois.
- **Navegação em dois níveis.** Coluna de ícone com rótulo em caixa alta (cerca de 150px), uma coluna de lista contextual (cerca de 200px) e o botão verde de rodar fixo no pé da lista. Para o Benchmaxxing, a coluna lateral teria Execuções / Comparar / Ranking / FPS e a lista mostraria as execuções ou as peças.
- **Estados de seleção.** Selecionado é preenchimento cheio na cor de marca; não selecionado é contorno de 1px na cor de marca. Títulos de seção levam uma barrinha vertical de 3 a 4px, em vez de caixas.
- **Tabela de ranking.** Cabeçalho cheio na cor de marca com rótulos pequenos e espaçados em caixa alta, medalhas de ouro, prata e bronze, pontuação na cor de marca, linhas alternando entre #1C1C1E e #232326. Os filtros são dropdowns contornados com o rótulo apoiado na borda. Falta acrescentar a linha "seu PC" destacada.
- **Posição global e posição entre PCs do mesmo modelo ("#106 / 982").** O Benchmaxxing pode melhorar isso transformando o texto em barra de percentil.
- **Gráfico de monitoramento.** Uma tabela à esquerda (Valor / Mín / Méd / Máx) com caixas de marcar, e cada caixa marcada abre um card de gráfico à direita. O card tem cabeçalho com o nome do sensor e o valor atual, e uma linha azul-clara sem preenchimento. No Benchmaxxing, cada card mostraria duas linhas: antes e depois.
- **Logomarca grande e apagada como marca d'água nas telas vazias**, e estado vazio claro ("Rode um benchmark e os resultados aparecem aqui").
- **Skins:** o mesmo layout com outra cor de marca (o skin LTT troca o vermelho por laranja #FF6A00). Dá personalização sem precisar de tema claro.

**AMD Adrenalin**
- **Anatomia do card de métrica.** No topo, o tipo de peça e o modelo exato em cinza. Embaixo, à esquerda, um anel de cerca de 28px com arco parcial na cor da métrica, o número grande em peso leve e a unidade cinza. À direita, um minigráfico plano sem eixos, num painel embutido mais escuro. Esse é o modelo direto para os cards de CPU / GPU / RAM / Disco com a pontuação de 0 a 10.000.
- **Uma cor por subsistema.** GPU vermelho #c8102e, temperatura de CPU laranja #e8752a, memória de vídeo amarelo #e8c02a, RAM violeta #8a2be2. A mesma cor se repete no anel, no minigráfico e na legenda. A cor de marca fica separada, só para ação e seleção.
- **Coluna lateral direita** com o botão principal largo ("Start Logging", que no Benchmaxxing seria "Rodar benchmark") acima de uma árvore de métricas. Cada métrica tem botões de ícone para mostrar, plotar e registrar.
- **Escolhas grandes e simples.** Blocos de predefinição com ícone e rótulo, com o selecionado em bloco cheio com um check (Rápido / Completo / Stress). Para modos que se excluem, chips segmentados.
- **Barra "Mais métricas / Menos métricas"** que expande o card e deixa a tela padrão curta.
- **Resumo compacto no estilo do overlay.** Tabela de duas colunas, rótulo curto em caixa alta à esquerda e valor alinhado à direita.
- **"N/A" quando o dado não existe**, em vez de mostrar 0.

## 3. O que evitar

- **Cara de "RGB gamer":**
  - Neon em gradiente, como as barras segmentadas azul, verde-água e violeta do skin clássico do Afterburner.
  - Chanfros metálicos, brilhos, fibra de carbono e marca d'água de dragão.
  - Várias cores saturadas disputando a mesma tela.
  - Fontes display arredondadas de fliperama. A Bungee do v1 cai nesse grupo.
- **Cara de "admin SaaS":** cards claros com sombra suave e cantos de 6px. É o que aparecem no Procyon e no Geekbench, e não combina com OCCT e Adrenalin.
- **Cromo datado:** o cabeçalho azul saturado com aba ativa verde do CapFrameX, e a faixa de ferramentas clara estilo Office do WinPEP e do HP Tuners.
- **Problemas de que os usuários reclamam:**
  - Elementos grandes demais: um usuário pediu escala de UI no Adrenalin. Ofereça controle de densidade.
  - App lento para abrir e pesado de memória: NZXT CAM ("30 segundos para carregar") e iCUE. Um app Electron precisa abrir rápido.
  - Centenas de sensores de uma vez, como no HWiNFO. Mostre uma lista curta e deixe "mostrar todos" como opção.
  - Pontuação sem escala ou referência: a página web do OCCT e as barras do Geekbench.
  - Resultado sem comparação visual: o ranking do OCCT é só texto.
  - Suavização que apaga detalhes da curva: um usuário relatou isso no WinPEP.
  - Gráfico que omite clock ou throttling: reclamação sobre o OCCT.
  - Números sem contexto: no CrystalDiskMark, usuários perguntam se o resultado deles está "ok".
- **Cópia direta:** não usar o vermelho da AMD nem o verde da NVIDIA como cor da marca. Escolher uma cor própria.

## 4. Três direções de redesign

### A) "Bancada de Teste"
**Por quê:** é a mesma gramática do OCCT. O app parece ferramenta e não brinquedo, e o lado dinamômetro x fliperama aparece no cabeçalho da folha de teste e no ranking com medalhas.

- **Paleta:**

| Token | Hex | Papel |
|---|---|---|
| `--canvas` | #1C1C1E | Área principal |
| `--list` | #252528 | Coluna de lista |
| `--chrome` | #2E2E31 | Coluna de navegação e faixa de hardware |
| `--accent` | #FF6A2B | Laranja de dinamômetro: ativo, seleção, cabeçalho do ranking, sua pontuação |
| `--go` | #4CAF3A | Só o botão RODAR |
| `--data2` | #29B6F6 | Ciano: segunda série de dados ("antes") |
| `--text` | #E8E8E8 | Texto. Secundário em #9A9A9A |

- **Fontes:** Chakra Petch (títulos, rótulos em caixa alta, números grandes) e JetBrains Mono (metadados e tabelas).
- **Navegação e layout:**
  - Uma barra de título fina.
  - A faixa fixa de hardware: CPU / GPU / RAM / SSD com a pontuação de cada peça, uma barra de 3px e o delta.
  - A coluna lateral de ícone com rótulo: INÍCIO, EXECUÇÕES, COMPARAR, RANKING, FPS, IMPORTAR, CONFIG.
  - A coluna de lista com as execuções, com RODAR em verde e canto chanfrado fixo embaixo.
  - O painel principal.
- **Pontuação e ranking:**
  - O total entra como número grande com espaço fino de milhar ("7 412") e uma barra de faixas nomeadas (Entrada / Médio / Alto / Entusiasta), com uma etiqueta apontando a posição, no estilo do Superposition.
  - O ranking é a tabela do OCCT: cabeçalho laranja, medalhas, linhas alternadas e a linha "SEU PC" cheia em laranja, inserida na posição certa. Há também a barra de percentil.
- **Antes x depois:**
  - Cabeçalho de folha de dinamômetro: nome da execução centralizado e, à direita, metadados pequenos ("Preset 1440p Ultra | 3 execuções | Driver ...").
  - Gráficos empilhados no mesmo eixo: pontuação ou FPS em cima, temperaturas e clocks embaixo. A linha "antes" vai em ciano e a "depois" em laranja.
  - Abaixo, uma tabela Antes | Depois | Δ | %, com a célula do delta preenchida, no estilo do HWiNFO.
- **App mais próximo:** OCCT.

### B) "Painel de Peças"
**Por quê:** é o app mais "nativo" ao lado do Adrenalin e do NVIDIA app. A competição fica no ranking em lista e na frase de delta, e o visual é o mais calmo das três.

- **Paleta:**

| Token | Hex | Papel |
|---|---|---|
| `--bg` | #202020 | Fundo |
| `--card` | #282828 | Cards |
| `--chrome` | #303030 | Barra de navegação |
| `--accent` | #2BB5C8 | Verde-água próprio: ativo, botão principal, linha "seu PC" |
| `--part-cpu` | #E8752A | CPU (laranja) |
| `--part-gpu` | #E04A5A | GPU (coral) |
| `--part-ram` | #8A6BE2 | RAM (violeta). SSD fica em #E8C02A |

- **Fontes:** Barlow (300 nos números grandes, 400/500 na interface) e Barlow Condensed (rótulos curtos em caixa alta).
- **Navegação e layout:**
  - Abas no topo sobre #303030, com sublinhado verde-água: Início / Comparar / Ranking / FPS / Histórico. Abaixo delas, subabas.
  - O corpo é uma grade de cards em duas colunas, um por peça, com a anatomia do card do Adrenalin.
  - Uma coluna direita com "Rodar benchmark" largo e a árvore de métricas.
  - Uma barra "Mais métricas" para expandir.
- **Pontuação e ranking:**
  - No alto, três blocos de destaque em números leves: Pontuação total / Posição / FPS estimado.
  - Embaixo do total, a frase do Procyon: "**+12,4%** acima da execução anterior".
  - O ranking é a lista do Cinebench: cada build de referência tem uma faixa proporcional discreta atrás e o seu PC entra como linha cheia verde-água.
- **Antes x depois:**
  - Barras agrupadas do CapFrameX: grupo Antes e grupo Depois, com o hardware no rótulo e o valor na ponta da barra.
  - Em cada card, um minigráfico com o histórico das execuções.
- **App mais próximo:** AMD Adrenalin, com o ranking do Cinebench.

### C) "Folha de Dinamômetro Arcade"
**Por quê:** é a que leva mais longe a ideia dinamômetro x recorde de fliperama, mas usa a estrutura e os cinzas das ferramentas de PC para não virar "RGB gamer".

- **Paleta:**

| Token | Hex | Papel |
|---|---|---|
| `--bg` | #121314 | Preto de instrumento |
| `--panel` | #1C1D1F | Painéis |
| `--grid` | #2E2F32 | Grade dos gráficos |
| `--brand` | #E0201B | Vermelho de marca: só a linha divisória e a palavra "MAXXING" |
| `--before` | #E8C547 | Cursor "antes" (âmbar) |
| `--after` | #4CD964 | Cursor "depois" (verde) |
| `--delta` | #2CC8E8 | Delta (ciano) |

- **Fontes:** Archivo (800/900, títulos em caixa alta) e JetBrains Mono (pequenos títulos de seção espaçados e números). A pontuação usa a mono com "88888" a cerca de 8% de opacidade por trás, imitando os segmentos apagados de um display de 7 segmentos.
- **Navegação e layout:**
  - Uma coluna esquerda estreita no estilo das teclas F do Dynapack (F1 Rodar, F2 Comparar...), com o item ativo aceso.
  - O gráfico de curva ocupa cerca de 70% da altura.
  - Uma linha vermelha fina separa o gráfico do bloco de leitura.
  - No rodapé, LEDs de status (Rodando / Sensores OK / Erros).
  - Durante a execução: uma árvore de largada (três âmbar e depois verde), cronômetro e barra de progresso, como no Hole Shot.
- **Pontuação e ranking:**
  - Cards no padrão do Accessport: rótulo no canto superior esquerdo, número grande, a linha "antes/depois" logo abaixo e a unidade "pts" no canto inferior direito.
  - Uma faixa de luzes de troca de marcha (verde, amarelo, laranja, vermelho) funciona como medidor de faixa. Um flash branco marca um NOVO RECORDE pessoal.
  - O ranking é uma tabela com medalhas e "SEU PC" em verde.
- **Antes x depois:** as curvas das duas execuções sobrepostas sobre preto, com dois cursores no estilo do Dynapack. Uma linha mostra os valores "antes" em âmbar, outra os valores "depois" em verde, e o Δ fica à direita em ciano. A legenda é uma faixinha de cor colada na borda do gráfico.
- **App mais próximo:** Dynapack e Dynojet, com a estrutura do OCCT.

## 5. Recomendação

Recomendo a direção A, "Bancada de Teste". Ela usa a mesma gramática do OCCT (cinza neutro em degraus, uma cor só, faixa fixa de hardware, ranking com medalhas) e resolve diretamente a queixa de que o v1 "não acompanha" as ferramentas que as pessoas já usam. Dela eu aproveitaria da C os dois cursores coloridos de antes x depois e o flash de novo recorde, e da B o card de peça com anel e minigráfico, para manter o dinamômetro x fliperama reconhecível sem perder a cara de ferramenta.
