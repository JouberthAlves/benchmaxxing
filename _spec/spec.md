# Benchmaxxing: spec (atual: 1.4.0)

Escrito pelo orquestrador em 2026-11-19. Quem coda lê só este arquivo (e `docs/` se quiser ver as
referências). Decisões do usuário: nota do vault `20 Projetos/Benchmaxxing.md`.

A base é a da 0.3.0 (v1.2). Cada versão seguinte entra numa seção própria no fim (da `# v0.4.0`
até a `# v0.11.0`) e vale por cima do que vem antes. As seções da base registram o contexto histórico.

## Estado atual (0.11.0)
- Desktop Windows: Electron, perfil e rodadas no SQLite, originais e `resumo.json` por rodada, leitura das peças (exceto fonte).
- Navegador: importação de resultados e armazenamento local de perfil e rodadas, sem guardar os originais.
- Bateria: HWiNFO (CSV), CPU-Z (pontuação digitada e stress de 10 min), FurMark 2 (CSV) e CrystalDiskMark (TXT).
- Cyberpunk 2077: importação de `summary.json` e `frames.csv`, fora da nota. Outros jogos continuam digitados.
- Dados de exemplo: ligados por padrão no navegador, desligados no desktop. Nota, médias e placar reais pela base de peças (v0.9.0, ver o fim).
- Bateria pelo app (v0.9.1): o FurMark 2 roda pelo app no desktop; "entre iguais" compara a placa de vídeo com as do mesmo modelo; plano de energia e driver da GPU lidos do Windows.
- Temas e exportar (v0.10.0, ver o fim): 7 temas com o mesmo layout na aba Configurações; a aba Nota exporta a rodada em PDF (sempre claro) e em `.md` para IA.
- FPS estimado por jogo (v0.11.0, ver o fim): tabela de 7 jogos × 3 resoluções com o número publicado ou a estimativa (âncora do jogo × índice da placa, ±22%) e o painel que explica cada número; o Cyberpunk importado guarda o preset e o ray tracing do arquivo. Transição própria de cada tema na troca de tema.
- Os detalhes e as limitações dos importadores estão nas seções da v0.8.0 abaixo; a nota, na v0.9.0.

## O que é
App de desktop (Electron, depois) que compara rodadas de benchmark do PC (antes × depois), guarda o
histórico, dá nota por peça e geral (0 a 10.000), põe o PC num ranking de 15 builds prontas e estima
FPS em jogos. Público: quem monta e mexe no próprio PC (pasta térmica, SSD, BIOS, driver).

## O que era a v1 (base histórica)
- **Só a interface, rodando no navegador** (`npm run dev`), com **dados de exemplo**. Nada de
  importador real, nada de Electron ainda.
- Todo dado de exemplo aparece com o selo **EXEMPLO** (pequeno, no canto do painel), pra ninguém
  achar que é medição real.
- Estruturar o código pra virar Electron sem refazer: a interface fala com uma interface
  `Plataforma` (ver Arquitetura); nesta v1 só existe a implementação do navegador.

## Stack
- Vite + React 19 + TypeScript (strict). CSS com variáveis (`tokens.css`) **+ Tailwind v4 + shadcn/ui** (v1.2): todo controle de formulário e botão vem do shadcn (ver seção "Componentes (v1.2)"). Sem biblioteca de ícones nem de gráfico.
- Fontes locais via `@fontsource/barlow` (300, 400, 500, 600) e
  `@fontsource/barlow-semi-condensed` (500, 600), pra funcionar offline no Electron depois.
  (v1.1: Bungee e Rubik saem do projeto e do `package.json`.)
- Gráficos em SVG feito à mão (são poucos e simples). Sem biblioteca de gráfico.
- Scripts: `dev`, `build`, `typecheck` (`tsc --noEmit`), `lint` (ESLint com regras padrão de
  React + TS) e, desde a v0.5.1, `test` (Vitest uma vez) e `test:watch`.

## Arquitetura
```
src/
  main.tsx, App.tsx            # casca: coluna de abas + área da tela
  styles/tokens.css            # cores, fontes, espaçamento, raio
  screens/                     # uma pasta por aba
    Ranking/ Nota/ NovaRodada/ Comparar/ FpsEstimado/ MeuPc/ Rodadas/
  components/                  # Placar, Odometro, BarrasRodadas, GraficoTemperatura, Selo, Campo...
  data/exemplo.ts              # TODOS os dados de exemplo (builds, rodadas, peças, FPS)
  domain/tipos.ts              # tipos abaixo
  domain/nota.ts               # cálculo da nota (pesos à mostra)
  platform/plataforma.ts       # interface Plataforma
  platform/navegador.ts        # implementação do navegador (arrastar arquivo, sem rodar programa)
```
`Plataforma` (assíncrona), 7 métodos desde a v0.4.0: `lerArquivo(arquivo)`, `podeRodarPrograma(): boolean`
(navegador = false), `lerSpecsDoPc(): Promise<Specs | null>` (navegador = null → usa exemplo),
`salvarRodada(r)`, `listarRodadas()`, `lerPerfil(): Promise<Perfil | null>` e `salvarPerfil(p)`. No navegador,
rodadas e perfil ficam no `localStorage` com try/catch e memória como reserva. O que falta nela pro Electron está
na seção `# v0.5.1`.

### Tipos (`domain/tipos.ts`)
- `Peca = { tipo: 'cpu'|'gpu'|'armazenamento'|'ram'|'fonte'|'placa'; nome: string; detalhes: Record<string,string> }`
- `Specs = { cpu, gpu, placa, fonte (watts, certificacao), ram (gb, mhz, modulos, ddr: 'DDR4'), armazenamento[] (nome, tipo: 'NVMe'|'SATA SSD'|'HD', gb) }`
- `ResultadoBench = { bench: 'cinebench2024'|'cpuz'|'furmark2'|'crystaldiskmark'|'hwinfo'; origem: 'importado'|'digitado'; valores: Record<string, number>; arquivo?: string }` (o `'cyberpunk'` saiu na v0.4.0: virou jogo acompanhado, em `MedicaoJogo`)
- `Rodada = { id, data (ISO), nome, condicoes: Condicoes, resultados: ResultadoBench[], completa: boolean }`
- `Condicoes = { gabineteFechado, planoEnergia, versaoDriverGpu, perfilBios, ambienteC?: number, programasFechados }`
- `NotaPeca = { tipo, nota: number (0..10000), peso: number, explicacao: string }`
- `Build = { id, nome, faixa: 'entrada'|'médio'|'alto'|'entusiasta'|'topo', pecas: Peca[], nota: number, fontes: string[] }`
- `FpsFaixa = { jogo, resolucao: '1080p'|'1440p'|'4K', preset: string, min: number, max: number }`

### Nota (`domain/nota.ts`)
Nota geral = soma de (peso × nota da peça) ÷ soma dos pesos, arredondada, de 0 a 10.000.
Pesos **provisórios** (mostrar na tela que são provisórios): CPU 25, GPU 30, armazenamento 10,
RAM 10, fonte 5, placa-mãe 5, temperatura 15. Função pura, com os pesos exportados.

## Tokens (v1.1: "B refinada · Painel de Peças", escolhida pelo usuário em 2026-11-19)
A paleta "Oficina à noite" (navy + amarelo + Bungee) foi reprovada: "cara de IA". A v1.1 troca
**só cor, fonte e alguns detalhes**; o layout de todas as telas fica igual ao da v1. Referência
visual: a primeira opção ("B refinada") de `docs/paletas-v2.html` (abrir o arquivo e ler o código:
é a tela de Ranking pronta em HTML). Família visual: AMD Adrenalin e NVIDIA app (cinza neutro em
3 degraus, uma cor de marca, cor fixa por peça, número grande leve com unidade pequena).

| Token | Valor | Uso |
|---|---|---|
| `--bg` | `#202020` | fundo do app (área da tela) |
| `--panel` | `#282828` | painéis |
| `--chrome` | `#303030` | coluna das abas (fundo) |
| `--sel` | `#3A3A3A` | fundo da aba ativa e de item selecionado/hover |
| `--line` | `#3A3A3A` | fios entre linhas, grade dos gráficos |
| `--line-controle` | `#767676` | borda de campo e de botão secundário (≥ 3:1 sobre `--panel` e `--bg`) |
| `--fg` | `#F2F2F2` | texto |
| `--muted` | `#A6A6A6` | texto secundário, rótulos, números de posição do placar |
| `--brand` | `#1FB8A8` | verde-água da marca: fio da aba ativa, fio da sua linha, botão primário, anel de foco, cursor das iniciais, link/ação. **Só isso.** |
| `--brand-fg` | `#04201C` | texto sobre `--brand` (botão primário) |
| `--brand-hi` | `#3FD3C2` | texto em verde-água sobre fundo escuro (posição e nota da sua linha, valor selecionado) |
| `--eu-bg` | `#163B37` | fundo da sua linha ("seu PC") no placar e em listas de build |
| `--prop` | `#2E2E2E` | faixa proporcional atrás do nome de cada build no placar |
| `--peca-cpu` | `#F07A2A` | cor fixa da CPU |
| `--peca-gpu` | `#EB3B55` | cor fixa da GPU |
| `--peca-ssd` | `#E8B511` | cor fixa do armazenamento |
| `--peca-ram` | `#8E5CF7` | cor fixa da RAM |
| `--peca-temp` | `#2F9CF2` | cor fixa da temperatura |
| `--peca-outra` | `#A6A6A6` | fonte, placa-mãe e qualquer peça sem cor própria |
| `--ok` | `#5CC27A` | melhorou / completa (semântico) |
| `--aviso` | `#E0A43A` | aviso (semântico) |
| `--erro` | `#F06A5F` | piorou / erro (semântico) |

- **Temas no futuro** (pedido do usuário): toda cor vive **só** em `styles/tokens.css`, declarada
  em `:root, [data-tema='padrao']`. Nenhum componente tem hex literal (nem SVG: usar
  `var(--…)` em `fill`/`stroke`). Um tema novo = um bloco `[data-tema='x']` trocando tokens.
  Não fazer seletor de tema agora.
- Sem `--hi`, `--acc`, `--r1`, `--r2` e `--fonte-placar`: remover e trocar todos os usos.
- **Sem pastel chapado:** cores de peça saturadas, sem opacidade baixa como "versão clara".
- App só escuro; `color-scheme: dark`.

### Fontes
- `--fonte`: `'Barlow', 'Segoe UI', system-ui, sans-serif` em todo o texto (400 normal, 500
  ênfase, 600 títulos de painel).
- `--fonte-num`: a mesma Barlow, peso **300**, nos números grandes (pontuação, nota geral, nota
  de cada peça na aba Nota, iniciais) e 500 nos números de tabela. `tabular-nums` em todo número.
- `--fonte-rotulo`: `'Barlow Semi Condensed', 'Barlow', sans-serif` 600, só nos rótulos curtos em
  caixa alta (cabeçalho de tabela, "PONTUAÇÃO", "DIGITE SUAS INICIAIS", selo EXEMPLO), com
  `letter-spacing: 0.03em` (exceção declarada: é o padrão do nicho, overlay do Adrenalin e da
  NVIDIA).
- Número grande sempre com **unidade pequena** em `--muted` logo depois quando houver unidade:
  "7.482 **pts**", "74 **°C**", "62 **FPS**". Unidade ~30% do tamanho do número, peso 500.
- O odômetro (pontuação rolando) continua, agora em Barlow 300; os dígitos continuam em células
  de largura fixa.

### Forma
- Raio 4 px em painel e controle. Painel **sem borda** (`--panel` sobre `--bg` já separa).
  Sem sombra, sem degradê, sem brilho, sem neon, sem emoji, sem ícone de biblioteca.
- Logo: ver a seção "Logo (v1.2)" (Degrau de ganho). "maxx" do nome em `--brand-hi`.

## O que muda em cada tela (v1.1)
Layout, textos e comportamento continuam os da v1, abaixo. Só isto muda. **Onde as seções da v1
abaixo citarem Bungee, Rubik, `--hi`, `--hi-fg`, `--acc`, `--r1`, `--r2`, amarelo, "07.482" com
zero à esquerda ou nome em caixa alta no placar, vale esta seção v1.1.**
- **Casca:** coluna das abas com fundo `--chrome`; aba ativa com fundo `--sel`, texto `--fg` 500 e
  fio de 3 px `--brand` à esquerda.
- **Ranking · pontuação:** rótulo "PONTUAÇÃO" (`--fonte-rotulo`, `--muted`); número "7.482" (sem
  zero à esquerda) em Barlow 300, `--fg`, ~104 px + "pts" pequeno; "posição **8** de 16" (o 8 em
  `--fg` 600, maior); embaixo, linha nova: "**+6,1%** acima da rodada 1" (o número em `--ok`;
  se piorou, "−x% abaixo da rodada 1" em `--erro`), calculada das rodadas de exemplo.
- **Ranking · iniciais:** letras em Barlow 300 ~68 px, `--fg`; cursor `_` em `--brand`; título em
  `--fonte-rotulo` `--muted`.
- **Placar:** posição em `--muted` (Barlow 500); nome em caixa normal ("Topo absoluto",
  "Custo-benefício"), 500; nota à direita, 500. Atrás do nome de cada build, a faixa
  proporcional `--prop` (largura = nota/10.000 da célula do nome, raio 2 px, altura da linha menos
  6 px), como o ranking do Cinebench. **Sua linha:** fundo `--eu-bg`, fio interno de 3 px
  `--brand` à esquerda, posição e nota em `--brand-hi` 600, nome "JBA · seu PC" em `--fg` 600,
  sem faixa proporcional. Build aberta (expandida): nome em `--brand-hi`.
- **Barras rodada 1 × rodada 2** (Ranking, Comparar e onde mais aparecerem): cada peça na sua
  cor fixa. **Rodada 1 = listras a 45°** (faixa de 2,2 px a cada 6 px, `<pattern>` SVG com id
  único por instância, ex. `useId`) com fundo da mesma cor a 14% e contorno de 1,5 px na cor da
  peça; **rodada 2 = cor cheia**. Em cima de cada par, a variação em % ("+6,1%", Barlow 600,
  11,5 px), `--ok` se melhorou, `--erro` se piorou (temperatura: menor é melhor, e a nota de
  temperatura já está em 0–10.000, então maior = melhor nas barras). Legenda: amostra listrada
  "Rodada 1 · 7.051", amostra cheia "Rodada 2 · 7.482" e "cor = peça". Eixo e grade em `--line`,
  rótulos em `--muted`.
- **Gráfico de temperatura (Comparar):** rodada 1 = linha **tracejada** (5 3) 1,5 px em `--muted`;
  rodada 2 = linha cheia 2 px em `--peca-temp`. Faixas de fundo dos testes em `--panel`/`--bg`
  alternados, nome do teste em `--muted`.
- **Nota:** nota geral em Barlow 300 + "de 10.000" pequeno; cada peça com um quadradinho de 10 px
  na cor da peça antes do nome, barra 0–10.000 **na cor da peça** (cheia, trilho `--line`), número
  em Barlow 300. Aviso de nota afetada em `--aviso`, como na v1.
- **Comparar:** tabela com diferença em `--ok`/`--erro`; seletores com borda `--line-controle`.
- **Nova rodada, Meu PC, Rodadas, FPS estimado:** só a troca de tokens e fontes (botão primário
  `--brand` com texto `--brand-fg`; passo atual marcado com fio `--brand`; etiquetas de estado em
  `--ok`/`--aviso`/`--muted`). Unidade depois de número em tabela ("842 pts", "110–135 FPS") em `--muted`, 0,85em. Rodada 1 listrada entra só com opacidade (escala deformaria as listras).
- Foco visível: anel 2 px `--brand`.
- **Movimento:** igual à v1 (odômetro, sua linha subindo da 16ª para a 8ª, cursor piscando, barras
  crescendo, troca de aba seca), só `transform`/`opacity`, tudo parado com
  `prefers-reduced-motion`. As listras não se movem.

## Casca
- Coluna de abas à esquerda (~168 px), nesta ordem: **Ranking, Nota, Nova rodada, Comparar, FPS
  estimado, Meu PC, Rodadas**. Abre em **Ranking**. Aba ativa: texto `--fg`, fundo `--panel` e
  barra de 3 px `--hi` à esquerda. Logo no topo da coluna: quadrado amarelo com "B" em Bungee +
  "Benchmaxxing" em Rubik 500.
- Área da tela à direita com padding 20 px. Janela alvo: 1280×800; tem de funcionar de **960 a
  1920 px** de largura sem rolagem lateral (abaixo de 1100 px a grade de 2 colunas vira 1).
- Teclado: abas navegáveis por Tab/setas, foco visível (anel 2 px `--acc`).

## Telas (texto final em português)

### 1. Ranking (tela principal)
Grade: em cima, faixa larga da pontuação + caixa das iniciais; embaixo, o placar (coluna maior) e o
gráfico rodada 1 × 2 (coluna menor).
- **Faixa da pontuação:** rótulo "PONTUAÇÃO" (Bungee pequena), número **"07.482"** (Bungee
  enorme, `--hi`, zero à esquerda como placar de fliperama, 5 dígitos), embaixo "posição **8** de
  16" (o 8 em `--acc`).
- **Iniciais:** título "DIGITE SUAS INICIAIS", 3 letras grandes em Bungee ("JBA") com cursor `_`
  piscando em `--acc`. É um campo de verdade: 3 letras A–Z, maiúsculas automáticas, Enter
  confirma; ao confirmar, a linha do seu PC passa a mostrar as iniciais. Embaixo, pequeno:
  "aparece quando o seu PC entra no placar".
- **Placar:** 16 linhas (15 builds + seu PC), colunas posição (Bungee, `--acc`), nome (Rubik 500,
  caixa alta), pontuação (alinhada à direita). **Sua linha**: fundo `--hi`, texto `--hi-fg`,
  "JBA · SEU PC". Clicar numa build abre embaixo dela as peças (CPU, GPU, RAM, armazenamento,
  fonte) e a lista de fontes da nota. Builds de exemplo (selo EXEMPLO no painel):
  01 TOPO ABSOLUTO 10.000 · 02 ENTUSIASTA 9.120 · 03 ALTO+ 8.870 · 04 ALTO 8.540 · 05 ALTO−
  8.210 · 06 MÉDIO++ 8.020 · 07 MÉDIO+ 7.910 · 08 SEU PC 7.482 · 09 MÉDIO 6.880 · 10 MÉDIO−
  6.240 · 11 CUSTO-BENEFÍCIO 5.710 · 12 ENTRADA+ 4.980 · 13 ENTRADA 4.120 · 14 BÁSICO+ 3.300 ·
  15 BÁSICO 2.600 · 16 ENTRADA ANTIGA 1.940. Inventar peças plausíveis **DDR4** pra cada uma
  (a v1 é só DDR4), exceto o TOPO ABSOLUTO, que é a referência dos 10.000 e pode ser DDR5
  (marcar "referência da escala").
- **Rodada 1 × Rodada 2:** legenda "Rodada 1 · 7.051" (`--r1`) e "Rodada 2 · 7.482" (`--r2`);
  barras lado a lado por peça: CPU 7.650/8.120, GPU 6.510/6.940, SSD 8.800/9.010, RAM
  6.100/6.300, Temp. 6.900/7.600; eixo 0 a 10.000 com fios em 2.500. **Barras, nunca linha**
  ligando categorias.

### 2. Nota
- Cabeçalho: "Nota do seu PC" + nota geral "7.482" (Bungee, `--hi`) + "de 10.000".
- Lista por peça (CPU, GPU, armazenamento, RAM, fonte, placa-mãe, temperatura): nome da peça e
  modelo, barra 0–10.000, número em Bungee, peso ("peso 25%") e uma linha de explicação
  (ex.: fonte "600 W para ~370 W estimados: folga de 38%"; armazenamento "NVMe PCIe 4.0";
  temperatura "pico de 74 °C na CPU no Cinebench").
- Bloco "Como a nota é calculada": a fórmula em texto simples e a tabela de pesos, com a frase
  "Pesos provisórios: vão mudar quando a base de peças estiver pronta."
- Aviso (estado `--aviso`) quando a rodada não está completa: "Sua nota será afetada: faltam
  testes da bateria (FurMark 2). Rode a bateria inteira pra entrar no ranking com a nota certa."
  Na v1, mostrar esse aviso numa rodada de exemplo incompleta (alternável por um seletor de
  rodada no topo).

### 3. Nova rodada
Três passos em sequência na mesma tela (passo atual destacado; os outros resumidos):
1. **Antes de rodar.** Se não há rodada anterior: aviso "Para realizar a sua primeira rodada
   recomendamos que reset as configurações para de fábrica dos componentes para usar como base".
   Se há: "Antes de rodar os benchs, confira se:" + checklist comparando com a rodada anterior:
   gabinete fechado (como na rodada 1); mesmo plano de energia (Alto desempenho); mesma versão
   do driver da GPU; mesmo perfil da BIOS; temperatura ambiente parecida; programas em segundo
   plano fechados. Em destaque: **"ISSO PODE AFETAR O SEU TESTE"**. Um seletor de exemplo no
   topo alterna "primeira rodada" / "rodada seguinte".
2. **Bateria.** Lista na ordem: HWiNFO (log de sensores, iniciar antes de tudo; importar CSV),
   Cinebench 2024 (multi e single; "o app roda sozinho na versão de desktop", no navegador:
   digitar), CPU-Z bench (importar TXT ou digitar single/multi), FurMark 2 (importar CSV),
   CrystalDiskMark (importar TXT). (O Cyberpunk 2077 saiu da bateria na v0.4.0 e virou jogo
   acompanhado: ver `# v0.4.0` > Jogos acompanhados.) Cada item: nome, o que mede, estado
   (pendente / importado / digitado), uma área de soltar arquivo ("Solte o arquivo aqui ou
   clique pra escolher") e o botão "Digitar resultado" que abre um formulário com os campos do
   programa (Cinebench: pontos multi, pontos single; CPU-Z: single, multi; FurMark 2: pontos,
   FPS médio; CrystalDiskMark: leitura e escrita sequencial e 4K em MB/s). Na v1, soltar arquivo
   só marca como "importado (exemplo)".
3. **Concluir.** Resumo do que foi feito; se faltar teste: o mesmo aviso de nota afetada; botão
   "Calcular nota" leva pra aba Nota.

Campos: número só aceita dígitos e vírgula (bloquear letra ao digitar e ao colar), limite de 7
dígitos; texto com `maxLength` 60; preset e resolução no `Select` do shadcn.

### 4. Comparar
- Topo: escolher **1 ou 2 rodadas** (dois seletores; o segundo tem "nenhuma"). Com 1 rodada a tela
  mostra só os valores dela; com 2, o antes × depois.
- Tabela: teste, rodada 1, rodada 2, diferença em % (verde `--ok` se melhorou, `--erro` se piorou;
  lembrar que em temperatura **menor é melhor**). Linhas: Cinebench multi/single, CPU-Z
  multi/single, FurMark 2 pontos, CrystalDiskMark leitura/escrita seq., temperatura máx. CPU,
  temperatura máx. GPU, nota geral.
- Gráfico de temperatura: linha da temperatura da CPU ao longo da bateria (eixo x = minutos, faixas
  de fundo com o nome de cada teste), rodada 1 em `--r1`, rodada 2 em `--r2`. Gerar a série de
  exemplo com ~180 pontos plausíveis.
- Barras por peça iguais às do Ranking.

### 5. FPS estimado
- Seletor de configuração: "Seu PC" ou qualquer build do ranking.
- Tabela jogos × resoluções (1080p, 1440p, 4K), cada célula uma **faixa** ("55–70 FPS"), com o
  preset escrito no cabeçalho da linha. Jogos: Fortnite, Cyberpunk 2077, PUBG: Battlegrounds,
  Call of Duty: Warzone, Counter-Strike 2, Minecraft, Death Stranding.
- Linha de conferência: "Cyberpunk 2077 medido na sua rodada: 62 FPS (1080p, Alto). Estimado:
  55–70." 
- Nota curta: "Estimativa feita com resultados públicos dessas peças (a GPU é o que mais pesa).
  Pode variar com driver, Windows e atualização do jogo."

### 6. Meu PC
- Specs (no app de desktop são lidas sozinhas; no navegador: exemplo): CPU Ryzen 7 5700X; GPU
  RX 9060 XT 16 GB; placa-mãe B550M-A PRO; RAM 2×16 GB DDR4 3200 MHz, dual channel; armazenamento
  Kingston NV3 1 TB NVMe e KODAK X120 PRO 512 GB SATA; fonte 600 W, 80 Plus (campo editável:
  watts e certificação).
- Cada peça com "Trocar peça": busca na base (lista de exemplo); se não achar: "Não achou a sua
  peça? Gostaria de procurar por uma com desempenho similar?" com sugestões.
- Aviso fixo pequeno: "Por enquanto só DDR4."

### 7. Rodadas
- Lista do histórico: nome ("Rodada 1 · antes da pasta térmica"), data, nota, selo
  completa/incompleta e as condições resumidas. Ações: "Ver nota", "Comparar com…". Exemplos:
  Rodada 1 (16/11, 7.051, completa), Rodada 2 (18/11, 7.482, completa), Rodada 3 (19/11, 6.990,
  incompleta, falta FurMark 2).
- Botão "Nova rodada" leva à aba Nova rodada.

## Movimento (referência: placar de fliperama)
- **Pontuação rolando:** ao abrir o Ranking (e a Nota), cada dígito rola como odômetro até
  assentar no valor; ~900 ms, os dígitos da direita param por último, `steps()` ou ease-out curto,
  toca **uma vez** por visita.
- **Sua linha entrando no placar:** depois da pontuação, a sua linha desliza da posição 16 até a 8
  empurrando as de baixo (transform translateY, ~450 ms, ease-out); uma vez.
- **Cursor das iniciais:** pisca 1 s com `steps(1)`.
- **Troca de aba:** seca (≤ 120 ms de opacidade, ou nenhuma).
- **Barras:** crescem do zero em ~400 ms na primeira vez que aparecem.
- Só `transform` e `opacity`. Com `prefers-reduced-motion: reduce`: nada rola nem desliza, tudo já
  no estado final.

## Regras
- Selo EXEMPLO em todo painel com dado de exemplo.
- Sem rolagem lateral em 960–1920 px; texto longo quebra dentro do painel (`min-width: 0`).
- Acessibilidade: contraste AA no texto; rótulo em todo campo; foco visível; tabelas com `<th>`.
- Palavra curta sozinha no fim da linha: evitar com `text-wrap: balance` nos títulos.
- Nada de: degradê, glow, sombra, emoji, ícone de biblioteca, numeração 01/02 fora do placar
  (no placar o número é a posição, então vale), cards de benefício, "status ao vivo" de enfeite.

## O que quem coda NÃO faz
Não sobe servidor, não abre navegador, não tira print (a revisão é de outro). Só `npm install`,
`npm run typecheck`, `npm run lint` e `npm run build`, e conferência de caminhos. Entrega com os
três passando e um resumo do que fez.

## Componentes (v1.2: shadcn/ui, pedido do usuário em 2026-11-19)
Regra do vault ([[Capacidades]]): componentes de biblioteca (shadcn) em vez de HTML puro. O select
nativo foi reprovado pelo usuário. **Layout, textos, tokens de cor e fontes da v1.1 continuam
iguais**; só os controles trocam de implementação.
- **Instalação** (doc oficial do shadcn para Vite, conferida no Context7): React e React DOM 19 (+
  `@types` 19; os componentes atuais do shadcn não usam `forwardRef`), `tailwindcss` +
  `@tailwindcss/vite` no `vite.config.ts`, alias `@` → `./src` no `vite.config.ts` e nos
  `tsconfig`, `npx shadcn@latest init` (base Radix, CSS variables) e `npx shadcn@latest add` dos
  componentes usados. O `cn` fica em `src/lib/utils.ts`; os componentes em `src/components/ui/`.
- **Tema do shadcn = tokens do app.** As variáveis do shadcn (`--background`, `--foreground`,
  `--card`, `--popover`, `--primary`, `--primary-foreground`, `--secondary`, `--muted`,
  `--muted-foreground`, `--accent`, `--accent-foreground`, `--destructive`, `--border`, `--input`,
  `--ring`, `--radius`) apontam para os tokens v1.1: fundo `--bg`, card e popover `--panel`,
  primary `--brand` com texto `--brand-fg`, accent (item em hover ou selecionado na lista) `--sel`,
  border `--line`, input `--line-controle`, ring `--brand`, destructive `--erro`, radius 4 px.
  Nada de cor nova; o tema escuro é o único (classe `dark` fixa ou valores direto no `:root`).
  A fonte continua Barlow.
- **Preflight do Tailwind não pode mudar o visual das telas:** conferir que títulos, margens,
  listas, tabelas e botões continuam como na v1.1 (o reset do Tailwind zera margens e estilos de
  `button`/`h1`). Se algo mudar, ajustar no CSS do app, não trocar o layout.
- **Trocas:**
  - todo `<select>` → `Select` (Comparar: as 2 rodadas; Nota: rodada; FPS: configuração; Meu PC:
    certificação; Nova rodada: preset e resolução do Cyberpunk; onde mais houver). O "nenhuma" do
    2º seletor do Comparar continua existindo.
  - `<input type="checkbox">` → `Checkbox` (checklist da Nova rodada).
  - radios (seletor "primeira rodada / rodada seguinte") → `ToggleGroup` (tipo single) ou
    `RadioGroup`, com o visual do segmento da v1.1.
  - `<input>` de texto e número → `Input`, mantendo **toda** a validação atual (só dígitos e
    vírgula, colar filtrado, `maxLength`, limite de 7 dígitos, contadores).
  - `<button>` → `Button` (variantes: `default` = primário `--brand`; `outline` = secundário;
    `ghost` onde for botão de texto). As abas da coluna podem continuar como estão (são
    `role=tab` com navegação por setas) ou virar `Tabs` do shadcn, desde que o visual da v1.1
    fique igual.
  - rótulos de campo → `Label`.
  - O campo das iniciais (input invisível por cima das letras grandes) continua como está: é um
    visual próprio, não um campo comum.
- Lista aberta do `Select` (`SelectContent`): fundo `--panel`, borda `--line`, item em hover
  `--sel`, item marcado com o check em `--brand-hi`; sem sombra grande (no máximo a sombra padrão
  do shadcn reduzida a `0 4px 12px rgb(0 0 0 / .4)`, porque a lista flutua sobre o conteúdo).
- Acessibilidade: o Radix já dá teclado e leitor de tela; manter rótulos ligados (`htmlFor`/`id`).

## Logo (v1.2: "Degrau de ganho", escolhido pelo usuário em 2026-11-19)
Duas lâminas inclinadas a 14°: a baixa listrada com contorno (rodada 1) e a alta cheia com o topo
cortado subindo (rodada 2), o mesmo código do gráfico. Arquivos prontos (não redesenhar):
- `src/assets/benchmaxxing-icon-escuro.svg`: quadrado `#202020`, lâminas `#1FB8A8`. **É o que
  aparece no app** (coluna das abas), porque o app é escuro.
- `src/assets/benchmaxxing-icon-claro.svg`: quadrado `#1FB8A8`, lâminas `#0B1F1C`, para fundo claro
  (instalador, site, tema claro no futuro).
- `public/favicon.svg`: troca sozinho entre as duas por `prefers-color-scheme`.
- Apagar `src/assets/benchmaxxing-icon.svg` (o antigo) e trocar o import em `App.tsx`.
- **Substituído na v0.5.0:** o app usa o logo com água (`components/LogoAgua.tsx`), o ícone ficou sem o quadrado, os
  SVGs de `src/assets/` e o `public/favicon.svg` saíram. Ver a seção v0.5.0, no fim.

## Movimento dos componentes (v1.2, pedido do usuário em 2026-11-19)
Regra do vault: toda interface sai com movimento planejado. Só `transform` e `opacity` (fundo e
borda podem ter transição de cor), curto, curva `cubic-bezier(0.2, 0.7, 0.2, 1)` (token `--curva`).
Com `prefers-reduced-motion: reduce`, tudo instantâneo (regra global de `tokens.css`, que também
pega a lista do Select, que abre num portal fora da casca). As animações que já existiam
(odômetro, linha subindo, barras, cursor) continuam iguais.
- **Select:** a lista abre com fade, escala 0,96 → 1 e `translateY` de 4 px a partir do lado do
  gatilho (`transform-origin` = `--radix-select-content-transform-origin`), 140 ms; fecha com fade
  em 100 ms (`data-state=open/closed`, keyframes próprios em `index.css`). O chevron gira 180° com a
  lista aberta (160 ms). O fundo do item tem transição de 120 ms. O check do item marcado entra
  com fade e escala 0,6 → 1.
- **Checkbox:** o fundo `--brand` entra com transição de cor de 120 ms; o check se desenha
  (`stroke-dasharray`/`stroke-dashoffset` no path do SVG inline, `pathLength` 1) em 180 ms; ao
  desmarcar, o check some com fade em 100 ms; no `:active`, a caixa vai a `scale(0.92)`.
- **RadioGroup** (primeira rodada / rodada seguinte, com o visual do segmento da v1.1): o fundo do
  segmento selecionado entra e sai com transição de 150 ms; a bolinha cresce de `scale(0)` a 1 com
  fade e some com fade (150 ms); o texto troca de peso (400 → 500) sem mudar de largura (a largura
  do 500 fica reservada por um `::after` invisível).
- **Button:** fundo e borda com transição de 120 ms; no `:active`, `scale(0.97)` em 80 ms; o
  primário fica `--brand-hi` no hover.
- **Input:** borda e anel de foco com transição de 120 ms; a mensagem de erro (`.campo-erro`) entra
  com fade e `translateY` de -2 px.
- **Abas da coluna:** o fio de 3 px da aba ativa entra com fade e `scaleY` 0,4 → 1 em 140 ms; fundo e
  cor da aba com transição de 120 ms. A troca de tela continua seca.
- **Placar:** a área da build aberta entra com fade e `translateY` de -4 px em 160 ms (sem animar a
  altura).

## Cuidados (0.3.0)
- **Ícones do shadcn:** o `components.json` diz `iconLibrary: "lucide"` porque o CLI não tem opção
  sem biblioteca. Depois de todo `npx shadcn@latest add`, trocar os ícones pelos de
  `src/components/ui/icones.tsx` e conferir que `lucide-react` não entrou no `package.json` nem no lock.
- **Foco no teclado:** item do Select com anel `--brand` no `:focus-visible` (o fundo `--sel` sozinho
  dá 1,3:1).
- **Estado entre abas:** as escolhas de rodada (Comparar, Nota) e de configuração (FPS) ficam em
  `useEstadoGuardado`; o valor que vem de uma navegação ("Comparar com…", "Ver nota") vence o guardado.
- **Tailwind lê só `src/`** (`@import 'tailwindcss' source('.')` em `src/index.css`).
- **Temas futuros:** o atributo `data-tema` vai no `<html>`, porque a lista do Select abre num portal
  fora de `.app`.
- **Versão:** `package.json` → `__VERSAO__` (define do Vite) → pé da coluna das abas.


---

# v0.4.0: boas-vindas e jogos acompanhados (pedido do usuário, 2026-11-19)
Esqueletos aprovados: `docs/boas-vindas.html`. Vale a opção **A · Passo a passo**, com o "Passo 1 com os ajustes" e o
efeito **Shuffle** do nome. As opções B e C e os efeitos Decrypted e Split ficam de fora. Visual, tokens, componentes do
shadcn e regras de movimento continuam os da 0.3.0.

## Perfil (dados do usuário)
- Tipo novo `Perfil` em `domain/tipos.ts`:
  - `iniciais` (3 letras A–Z);
  - `specs` (as peças, no mesmo formato de `Specs`, com `armazenamento[]`);
  - `jogos` (`JogoAcompanhado[]`);
  - `boasVindasConcluida: boolean`.
- `JogoAcompanhado = { id, nome, resolucao: '1080p'|'1440p'|'4K', preset: string, trecho: string }`. O `trecho` diz o que
  foi medido ("benchmark do jogo", "mapa de benchmark da comunidade", "1 minuto fixo na missão X"), texto com `maxLength` 80.
- A `Plataforma` ganha `lerPerfil(): Promise<Perfil | null>` e `salvarPerfil(p: Perfil): Promise<void>`. No navegador, o
  perfil fica no `localStorage`, chave `benchmaxxing.perfil.v1`, com try/catch e memória como reserva. No Electron vai ser
  o SQLite (depois). Um contexto React (`PerfilContexto`) dá o perfil e `atualizarPerfil` para o app inteiro.
- As iniciais do Ranking (campo das letras grandes), o Meu PC e a boas-vindas leem e gravam o mesmo perfil. O
  `useEstadoGuardado` de `meupc.*` some e vira o perfil.

## Boas-vindas (tela cheia, sem a coluna de abas)
- Aparece quando `boasVindasConcluida` é falso, ou quando a URL tem `?boas-vindas`. Ao concluir, grava o perfil e abre o
  Ranking. No Meu PC entra o botão "Ver a boas-vindas de novo", que reabre a tela já preenchida com os dados atuais.
- Barra de progresso de 3 segmentos no topo (o preenchido em `--brand`); "Voltar" (ghost) e "Continuar" (primário). `Esc`
  não fecha (não é diálogo). Texto, títulos e layout iguais aos esqueletos.
- **Passo 1 · Suas iniciais:**
  - em cima, o **logo** (`benchmaxxing-icon-escuro.svg`, ~104 px) e o nome **"Benchmaxxing"** com o componente
    **Shuffle do React Bits**: `npx shadcn@latest add https://reactbits.dev/r/Shuffle-TS-TW` ou `@react-bits/Shuffle-TS-TW`;
    se nenhum dos dois funcionar, copiar o fonte TS+TW do repositório `davidhdev/react-bits` (MIT) e citar no topo do arquivo;
  - o Shuffle roda com `shuffleDirection="right"`, `duration={0.35}`, `animationMode="evenodd"`, `stagger={0.03}`,
    `shuffleTimes={1}`, `triggerOnce`, `respectReducedMotion` e `triggerOnHover` ligado (repetir ao passar o mouse é
    resposta ao usuário, não loop);
  - "maxx" sai em `--brand-hi` dentro da mesma animação, nunca em 3 instâncias separadas. Se o componente não deixar
    colorir letras, estilizar pelos elementos de letra que ele gera;
  - o logo entra antes do nome: a lâmina listrada com fade de 300 ms e a cheia com `scaleY` 0,15 → 1 (origem embaixo),
    520 ms, atraso de 160 ms e curva `cubic-bezier(0.22,1,0.36,1)`; o nome começa 260 ms depois;
  - embaixo: "Bem-vindo ao Benchmaxxing", a linha "Digite as suas iniciais. É assim que o seu PC aparece no placar." e o
    **InputOTP do shadcn** (`npx shadcn@latest add input-otp`) com 3 caixas de ~80×96 px, letra Barlow 300 ~56 px, só
    letras (pattern A–Z, maiúscula automática, colar "jba" vira "JBA"). A caixa ativa tem borda `--brand` e cursor
    piscando só enquanto está em foco. A letra entra com `scale` 0,8 → 1 (120 ms). "Continuar" fica desabilitado até ter
    3 letras.
- **Passo 2 · Seu PC:** "Confira as peças do seu PC".
  - lista CPU, GPU, placa-mãe, RAM, armazenamento (um ou mais, com "+ Adicionar disco") e fonte (watts + certificação, os
    mesmos campos e validações do Meu PC);
  - cada peça tem "Trocar", que abre a busca na base que já existe (`BuscaPeca`);
  - no Electron, as peças vêm de `lerSpecsDoPc()`. No navegador vem `null`: a lista começa vazia ("Escolher" em cada
    linha) e há o botão "Usar o PC de exemplo", que preenche com o PC de exemplo e mostra o selo EXEMPLO;
  - "Continuar" exige CPU, GPU, RAM e um disco; placa-mãe e fonte podem ficar pra depois ("não sei").
- **Passo 3 · Jogos (opcional):** "Quais jogos você quer acompanhar?".
  - chips dos 7 jogos que o FPS estimado já conhece (estilo do chip ligado: fundo `--eu-bg`, borda `--brand`, texto
    `--brand-hi`);
  - "+ Outro jogo" abre um campo de nome (`maxLength` 60);
  - cada jogo escolhido mostra resolução e preset (`Select`) e o trecho (`Input`), já sugeridos: 1080p e o preset da
    tabela de FPS;
  - botões "Pular" (ghost) e "Concluir" (primário).
- **Movimento:** troca de passo com fade e `translateX` de 24 px (200 ms, curva do app), o segmento da barra preenchendo
  com `scaleX` (240 ms) e o chip ligando com fade de fundo e borda (120 ms). Tudo instantâneo com movimento reduzido.

## Jogos acompanhados
- Os jogos ficam fora da nota (decisão do usuário).
- **Bateria:** o Cyberpunk sai da lista da bateria e vira um jogo acompanhado, marcado por padrão no perfil de exemplo. O
  importador dele continua o `summary.json`.
- **Nova rodada:** passa a ter 4 passos: 1 · Antes de rodar → 2 · Bateria → **3 · Jogos (fora da nota)** → 4 · Concluir.
  - No passo 3, um bloco por jogo acompanhado: nome; "1080p · Alto · benchmark do jogo" vindo do perfil; o estado
    (pendente, importado ou digitado); e a tabela Métrica | Rodada anterior | Esta rodada | Diferença, com FPS médio, 1%
    low, 0,1% low e mínimo. A diferença vai em `--ok` ou `--erro` (maior = melhor); a unidade "FPS" é pequena e apagada.
  - Entrada: área de soltar "Solte o arquivo do CapFrameX (JSON ou CSV) ou do PresentMon (CSV) aqui, ou clique pra
    escolher" (no Cyberpunk, também o `summary.json`). No navegador, soltar só marca "importado (exemplo)", como na
    bateria. Ou "Digitar resultado" com os 4 campos numéricos, com as mesmas validações dos campos de número.
  - Resolução ou preset diferente da rodada anterior: aviso `--aviso`, "A comparação não vale: na rodada anterior foi
    1080p · Alto." O `Select` de resolução e preset fica no bloco pra quem quiser mudar.
  - "+ Acompanhar outro jogo" abre um `Dialog` do shadcn com o mesmo formulário do passo 3 da boas-vindas e grava no
    perfil. Cada bloco tem "Parar de acompanhar", que pede confirmação no próprio diálogo e não apaga as medições antigas.
  - Dica de cada métrica no rótulo (`title` e texto pra leitor de tela): "1% low: média do 1% de quadros mais lentos".
  - Concluir mostra quantos jogos foram medidos; jogo sem medição não bloqueia nada.
- **Comparar:** seção nova "Jogos", com uma tabela por jogo medido nas duas rodadas, igual à da Nova rodada. Se o jogo só
  foi medido em uma delas: "Sem medição na Rodada X". Com 1 rodada só, mostra os valores dela.
- **FPS estimado:** a "Conferência" vira uma lista, uma linha por jogo acompanhado e medido na rodada mais recente:
  "Cyberpunk 2077 medido: 62 FPS (1080p, Alto). Estimado: 55–70." Jogo fora da tabela de estimativa: "sem estimativa".
- **Meu PC:** seção "Jogos acompanhados" com a lista, "+ Acompanhar outro jogo" e "Parar de acompanhar"; mais o botão
  "Ver a boas-vindas de novo".
- **Dados de exemplo:** rodadas 1, 2 e 3 com Cyberpunk 2077 (1080p · Alto: r1 58/44/36/33, r2 62/48/39/35, r3 61/47/38/34)
  e Counter-Strike 2 (1080p · Muito alto: r1 290/180/140/120, r2 305/195/150/128; r3 sem medição), na ordem médio / 1% /
  0,1% / mínimo. O perfil de exemplo acompanha esses dois jogos.
- `Rodada` ganha `jogos?: MedicaoJogo[]`, com
  `MedicaoJogo = { jogoId, origem: 'importado'|'digitado', resolucao, preset, fpsMedio, low1, low01, minimo, arquivo? }`.
- **Movimento:** os blocos de jogo entram com fade e `translateY` de 6 px (160 ms, escalonado em 40 ms); o `Dialog` abre
  com fade e escala 0,96 → 1 (140 ms); a linha "importado" entra com fade.

## Versão
- `package.json` → `0.4.0` (MINOR: coisa nova que não quebra nada). O CHANGELOG fica com o orquestrador.

## Cuidados
- Componentes novos do shadcn (`input-otp`, `dialog` e o que mais entrar): trocar os ícones do Lucide pelos de
  `ui/icones.tsx` (o X do Dialog vira um SVG próprio) e conferir que `lucide-react` não entrou no `package.json`.
- O Shuffle usa GSAP (`gsap` e o plugin `SplitText`): instalar as dependências que ele pedir e conferir a licença no
  `package.json`.
- Nada de hex fora de `tokens.css` (o SVG do logo é exceção); `prefers-reduced-motion` desliga tudo, inclusive o Shuffle e
  o Dialog.
- Sem rolagem lateral de 960 a 1920 px, inclusive na boas-vindas.


---

# v0.5.0: logo com água no nome e no ícone (pedidos do usuário, 2026-11-19)
O Shuffle foi reprovado ("ficou muito ruim"). No lugar dele entra uma **máscara de água**: luz de piscina (cáusticas)
desenhada por um shader WebGL próprio, só dentro do "maxx" e das duas lâminas do ícone. Referência: seção "Máscara de
água no maxx e no ícone" de `docs/boas-vindas.html`.

Decisões do usuário, na ordem:
1. "Assentando" quer dizer a água mexer e parar. **Sem troca de cor** ("eu pedi sem troca de cor"): a água é sempre
   `--brand`, do começo ao fim. Os tons azuis e os tokens `--agua-*` saíram.
2. "A logo se tem GPU fica a mesma dentro do app": o topo da coluna das abas também usa o logo com água.
3. "Tira o BG do ícone": as lâminas sem o quadrado de fundo, em todo lugar.
4. "O ícone do app pode ser a versão com água, mas parada": favicon e ícone do app são as lâminas com a água parada.
5. "Sem GPU não fica a cor pastel, fica a imagem da água parada": sem aceleração (e com movimento reduzido), nunca
   `--brand` chapado.

## O que entra
- Componente `src/components/LogoAgua.tsx` (sai de `screens/BoasVindas/`, porque o app inteiro usa). Um `<canvas>` com
  as lâminas e o nome juntos: "Bench" e "ing" em `--fg`, "maxx" e as lâminas com a água. `role="img"` e
  `aria-label="Benchmaxxing"`. Dois tamanhos:
  - `grande`, no passo 1 da boas-vindas: lâminas de 104 px, nome em Barlow 600 de 80 px, até 820 px;
  - `barra`, no topo da coluna das abas (no lugar do `<img>` do ícone e do texto): lâminas de 26 px, nome de 15 px,
    encostado à esquerda.
  O canvas tem o tamanho do desenho e quem centraliza é o contêiner (`.bv-agua`): assim a água fica presa às letras
  quando a janela muda de largura. O CSS do canvas sai dos pixels do aparelho (nítido com DPR 1,25), e a altura já
  fica reservada antes da fonte, com a escala estimada pela largura.
  Cada tamanho tem a escala da água (células de cáustica por altura do canvas: 5,5 no grande, 1,6 na barra) e o
  "piso", o brilho do vale da água (0,55 no grande, 0,85 na barra, pra o "maxx" pequeno ler sobre o `--chrome`).
- **Máscara:** canvas 2D fora da tela, com R = água, G = branco e B = lâmina baixa (água 0,72 mais escura), vira
  textura. Lâminas na geometria de `docs/logo/benchmaxxing-icon-escuro.svg` (14°, lâmina baixa com contorno de 10 e
  listras de 6 em passo de 14, lâmina alta cheia). O texto é medido depois de `document.fonts.load`.
- **Tempo:** a água mexe 3,2 s, desacelera até parar em 1,5 s (ease-out) e o canvas não redesenha mais. Toca uma vez
  por montagem: na boas-vindas, uma vez por abertura (voltar ao passo 1 mostra a água parada); na barra, uma vez ao
  abrir o app. Depois de parar, ligar e desligar o movimento reduzido não toca de novo.
- **Água parada** (movimento reduzido, sem WebGL acelerado, shader que não compila, contexto perdido ou já tocada): o
  quadro final do shader (t = 3,7 s), calculado no processador num canvas 2D, pixel a pixel, só onde há água. É a mesma
  conta do shader, então sai igual ao quadro em que a GPU para e segue o tema (a cor vem de `--brand`). Uma imagem pronta
  não serviria: não acompanharia os temas futuros.
- **Desempenho e limpeza:** pausa fora da tela e com a aba oculta; no unmount, cancela o rAF, apaga buffer, textura,
  programa e shaders e chama `loseContext()`. A textura só é refeita quando o layout muda: largura do contêiner (no
  quadro seguinte, pra não dar o aviso de laço do `ResizeObserver`) ou DPR (`matchMedia` da resolução, assinada de novo
  a cada troca). `highp` quando a GPU tem. Em dev, o log do shader que não compila vai pro console.
- **Robustez:** `useLayoutEffect`, pra o canvas reservar a altura antes da 1ª pintura (o conteúdo não pula). Token de
  cor que falta ou que o canvas não lê cai na cor do texto, nunca em preto.
- **Ícone sem fundo:** os SVGs de `docs/logo/benchmaxxing-icon-{escuro,claro}.svg` perdem o quadrado
  (escuro = lâminas verde-água pra fundo escuro, claro = lâminas `#0B1F1C` pra fundo claro). Os de `src/assets/` saem
  (o app não usa mais).
- **Ícone do app:** `docs/logo/benchmaxxing-icon-agua-{1024,512,256}.png`, as lâminas com a água parada, sem fundo,
  com as mesmas contas do app (piso 0,75). Favicon: `public/favicon-16.png`, `favicon-32.png` e `icone-192.png` no
  `index.html`, no lugar do `favicon.svg`.
- **Remover:** `Shuffle.tsx`, `LogoNome.tsx`, `gsap` e `@gsap/react`, o CSS do `.bv-nome`, o do `.logo-icone`,
  `.logo-nome` e `.logo-maxx`, e as entradas da GSAP e do React Bits no `THIRD_PARTY_NOTICES.md`.
- README: o logo animado vira a versão com água (`.github/readme/logo-agua-{dark,light}.webp`, só verde-água).
- `package.json` → `0.5.0`.

## Histórico da v0.5.0
- 1ª versão: a água passava por azul-escuro, azul e ciano (`--agua-1/2/3`, 1,6 s cada) antes de assentar no
  verde-água, e sem GPU ficava `--brand` chapado. Corrigido pelo usuário: sem troca de cor, e água parada no lugar do
  chapado.

---

# v0.5.1: arrumar a casa antes do Electron (2026-11-19, PC de casa)
Sem tela nova nem mudança visível no app. Entra: o spec, o README e a pesquisa corrigidos com o que foi conferido
em 2026-11-19, o Vitest com os primeiros testes das funções puras e o CI no GitHub. O mapa completo da 1.0.0 está na
nota do vault (`20 Projetos/Benchmaxxing.md` > "Mapa da 1.0.0").

## Testes e CI
- `npm test` roda o Vitest uma vez (`vitest run`); `npm run test:watch` deixa rodando. Ambiente `node` (as funções
  testadas não usam DOM). Os testes ficam ao lado do arquivo, em `*.test.ts`: por enquanto em `src/domain/`, nas
  funções puras de `src/components/` e no `migrarPerfil` de `src/platform/navegador.ts`.
- `.gitattributes`: texto com LF no repo e no checkout (também no runner Windows) e as pastas `fixtures/` sem
  conversão nenhuma, pra amostra real dos importadores manter os bytes (BOM, UTF-16, CRLF ou LF).
- O Vitest lê o `vite.config.ts` (mesmo `define` do `__VERSAO__` e mesmo alias).
- `.github/workflows/ci.yml`: em todo push e pull request no `main`, num runner Windows (o app é só Windows), roda
  `npm ci`, `npm run typecheck`, `npm run lint`, `npm test` e `npm run build`.
- Daqui pra frente, todo importador entra com testes que usam os arquivos reais de amostra como fixtures, limpos de
  dados pessoais (nome de usuário em caminho, número de série).

## Fatos conferidos pra 0.6.0 em diante (valem por cima do checklist antigo do vault)
- **Forge 8.0.1** (29/09/2026): o template `vite-typescript` não existe mais. Comando do projeto modelo:
  `npx create-electron-app@latest modelo --template=vite --typescript`. Copiar dele `forge.config.mts`,
  `vite.main.config.mts`, `vite.preload.config.mts`, `main.ts`, `preload.ts` e `declarations.d.ts` (ele referencia
  `@electron-forge/plugin-vite/forge-vite-env` e declara `MAIN_WINDOW_VITE_DEV_SERVER_URL` e `MAIN_WINDOW_VITE_NAME`,
  que o `main.ts` usa; sem ele o typecheck quebra). O `main` do `package.json` vira `.vite/build/main.cjs` e o
  preload sai como `preload.cjs` (combina com o `"type": "module"` daqui).
  - O `renderer` do `forge.config.mts` aponta pro `vite.config.ts` atual, no lugar do `vite.renderer.config.mts`
    do modelo (que não entra, nem o `renderer.ts` e o `index.html` dele).
  - `main.ts`, `preload.ts` e `declarations.d.ts` vão numa pasta própria (ex.: `electron/`), com tsconfig próprio
    (tipos do Node, sem DOM) e globals do Node no ESLint: em `src/` o `main.ts` cairia ao lado do `src/main.tsx` do
    React e seria checado com a lib DOM.
  - Não copiar oxlint/oxfmt nem as makers squirrel/deb/rpm, e tirar o `electron-squirrel-startup` do main.
  - O plugin Vite é estável na 8 e aceita o Vite 8. Versões exatas: `electron` 45.4.1 e `@electron-forge/*` 8.0.1.
- **SQLite:** com o plugin Vite, só a pasta `.vite` vai pro pacote (sem `node_modules`), e o rebuild do Forge tenta
  compilar o better-sqlite3 13 (pede Python e VS Build Tools). Se ficar o better-sqlite3: `packagerConfig.ignore`
  próprio que mantenha `/node_modules/better-sqlite3` e `rebuildConfig: { onlyModules: [] }`. Alternativa sem módulo
  nativo: `node:sqlite` do Electron 45 (Node 24.22.3, estágio RC). A escolha é do usuário; testar no app empacotado.
- **App empacotado:** `base: './'` no Vite e ícones do `index.html` com caminho relativo (hoje `/favicon-16.png`
  quebra no `file://`); CSP no `index.html` que deixe passar o WebGL do `LogoAgua`; com `sandbox`, o `File` não tem
  `.path`: o preload expõe `webUtils.getPathForFile`.
- **HWiNFO:** o CSV real (HWiNFO 8.60, Windows pt-BR) sai em UTF-8 com BOM, LF, vírgula como separador e ponto
  decimal. Data `DD.MM.AAAA`, segundos às vezes com 1 dígito (`21:32:9.780`), vírgula sobrando no fim da linha,
  nomes de coluna repetidos (2 discos) e um rodapé com o cabeçalho repetido e uma linha de grupos ("Sistema: …",
  "CPU [#0]: …"). Detectar codificação (BOM), separador e decimal pelo próprio arquivo, nunca pela região do Windows.
- **Cyberpunk:** a pasta do benchmark traz `summary.json` (média, mínimo e máximo, mais `cpuName`, `gpuName`,
  driver e memória) e `frames.csv` (tempo de cada quadro, que dá o 1% e o 0,1% low). O cabeçalho do `frames.csv` tem
  7 nomes e as linhas 6 valores: ler por posição (coluna 2 = tempo do quadro em ms). Pasta de benchmark vazia existe e
  deve ser ignorada. Qual "mínimo" vale (o `minFps` do summary ou o pior quadro do CSV) é decisão do usuário.
- **Cinebench:** a Maxon só oferece o Cinebench 2026 (lançado em 29/12/2025), e as notas dele não se comparam com as
  do 2024. Até o usuário decidir qual fica na bateria, o código continua com `cinebench2024`.
- **Plataforma pro Electron:** `lerArquivo` precisa saber qual bench é e devolver valores; faltam rodar o Cinebench
  (com progresso e cancelamento), copiar os originais pra pasta da rodada, abrir e excluir rodada, e ler a base de
  peças e as builds. `lerSpecsDoPc` deveria devolver as specs sem a fonte (o PC não sabe os watts).
- **Telas:** Nota, Comparar, FPS estimado, Ranking, Meu PC, BuscaPeca, BoasVindas, JogosRodada, EscolhaJogos e
  Rodadas importam `data/exemplo.ts`; Nova rodada lê o exemplo por `data/derivados.ts`. A `Plataforma` hoje só é
  usada pra perfil (`App.tsx`), specs do PC (BoasVindas), `podeRodarPrograma` e `lerArquivo` (Nova rodada) e
  `listarRodadas` (Rodadas, que ainda tira `testesFaltando` do exemplo). O "Calcular nota" não chama `salvarRodada`.
  Isso entra na 0.7.0.

---

# v0.6.0: casca do Electron e banco (2026-11-22, PC de casa)
Decisões do usuário: **Electron com o `node:sqlite`** (não o better-sqlite3) e entrega em **`.zip`** (o instalador fica
pra depois). Nenhuma tela muda: o app de desktop mostra a mesma interface, e a única coisa que passa a ser de verdade é
o **perfil, salvo no SQLite**. Rodadas, arquivos, specs do PC e Cinebench continuam como no navegador (0.7.0 e 0.8.0).

Prova feita antes deste spec (2026-11-22, modelo do Forge 8.0.1 em pasta à parte): no Electron 45.4.1 **empacotado**
(Node 24.22.3, SQLite 3.54.1), `new DatabaseSync(...)` em `userData/dados/`, `PRAGMA journal_mode = WAL`, migração por
`PRAGMA user_version` dentro de `BEGIN…COMMIT`, e os dados persistiram entre duas aberturas, com o zip extraído numa
pasta com acento e espaço. Sem módulo nativo, sem rebuild, sem Python. O zip do modelo deu 151 MB.

## Estrutura
```
electron/
  main.ts            # processo principal (janela, IPC, banco, segurança)
  preload.ts         # contextBridge: expõe window.benchmaxxing
  banco.ts           # abrir o banco, migrações, ler/gravar perfil (sem import de 'electron': testável no Vitest)
  banco.test.ts
  declarations.d.ts  # /// <reference types="@electron-forge/plugin-vite/forge-vite-env" />
  tsconfig.json      # tipos do Node, sem DOM; include electron/**/*.ts e o que ele importar de src/domain
forge.config.mts
vite.main.config.mts
vite.preload.config.mts
build/icon.ico       # gerado por scripts/gerar-ico.mjs (16, 24, 32, 48, 64, 128, 256)
scripts/gerar-ico.mjs
src/platform/ponte.ts      # tipo PonteBenchmaxxing (só tipos), usado pelo preload e pelo renderer
src/platform/electron.ts   # Plataforma do desktop
src/domain/perfil.ts       # migrarPerfil/ehPerfil saem de navegador.ts e vêm pra cá (main e renderer usam)
```
O modelo do Forge 8 (`npx create-electron-app@latest modelo --template=vite --typescript`) é a referência; os arquivos
dele vão adaptados como abaixo. **Não** entram: `vite.renderer.config.mts`, `src/renderer.ts`, o `index.html` dele,
oxlint/oxfmt, makers squirrel/deb/rpm, `electron-squirrel-startup`, `plugin-auto-unpack-natives`.

## package.json
- `"main": ".vite/build/main.cjs"`, `"productName": "Benchmaxxing"`, `"description"` (uma linha em pt-BR), `"author":
  "JouberthAlves"`. O `name` continua `benchmaxxing`. O `productName` decide a pasta `userData`
  (`%APPDATA%\Benchmaxxing`): **não mudar depois da 1.0.0** (o usuário perderia o banco).
- Scripts: `start` (`electron-forge start`), `package` (`electron-forge package`), `make` (`electron-forge make`). O `dev`
  (Vite no navegador) continua. `typecheck` passa a checar as duas partes: `tsc --noEmit && tsc --noEmit -p electron`.
- devDependencies com **versões exatas**: `electron` 45.4.1, `@electron-forge/cli`, `plugin-vite`, `maker-zip`,
  `plugin-fuses` e `shared-types` 8.0.1, `@electron/fuses` 2.1.3. Nada novo em `dependencies` (o main não tem
  dependência de runtime).

## forge.config.mts
- `packagerConfig`: `asar: true`, `icon: 'build/icon'` (sem extensão), `executableName: 'Benchmaxxing'`,
  `appCopyright: 'Copyright (c) 2026 JouberthAlves'`, `win32metadata: { CompanyName: 'JouberthAlves', ProductName:
  'Benchmaxxing', FileDescription: 'Benchmaxxing' }`.
- `makers`: só `new MakerZIP({}, ['win32'])`.
- `VitePlugin`: build `electron/main.ts` (`vite.main.config.mts`, target main) e `electron/preload.ts`
  (`vite.preload.config.mts`, target preload); renderer `[{ name: 'main_window', config: 'vite.config.ts' }]`.
- `FusesPlugin` igual ao modelo (RunAsNode off, cookie encryption on, NODE_OPTIONS off, inspect off, asar integrity on,
  OnlyLoadAppFromAsar on).

## Renderer (vite.config.ts e index.html)
- `base: './'` no `vite.config.ts` (o `file://` do app empacotado não acha `/assets/...`). O `npm run dev` e o build do
  navegador continuam funcionando.
- Ícones do `index.html` com caminho relativo (`./favicon-16.png` etc.).
- **CSP só no build**: um plugin pequeno no `vite.config.ts` (`apply: 'build'`, `transformIndexHtml`) põe no `<head>`:
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'
  data:; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'`. No dev fica sem CSP (o HMR do
  Vite usa websocket). O `LogoAgua` (WebGL e canvas 2D) e as fontes do Fontsource precisam funcionar com ela.

## Processo principal (electron/main.ts)
- `app.requestSingleInstanceLock()`: sem a trava, `app.quit()`. Na `second-instance`, restaura e foca a janela.
- `app.setAppUserModelId('io.github.jouberthalves.benchmaxxing')`.
- `Menu.setApplicationMenu(null)`.
- Janela: 1280×800, `minWidth` 960, `minHeight` 640, `backgroundColor` `#202020` (o `--bg` do `tokens.css`, sem piscar
  branco), `title: 'Benchmaxxing'`, `show: false` e mostra no `ready-to-show`. `webPreferences`: `contextIsolation:
  true`, `nodeIntegration: false`, `sandbox: true`, `webSecurity: true`, `preload` = `preload.cjs` ao lado do main.
- Navegação: `setWindowOpenHandler` → `deny` (link `https:` abre no navegador do sistema com `shell.openExternal`, outros
  esquemas são ignorados); `will-navigate` bloqueia tudo que não for a própria página.
- DevTools só quando `!app.isPackaged`.
- Banco: abre no `app.whenReady`, antes da janela. Fecha no `will-quit`. Se abrir o banco falhar, a janela abre do
  mesmo jeito e o perfil fica só em memória (o renderer não pode travar); o erro vai pro log.
- **Log de diagnóstico** em `userData/logs/main.log` (texto, uma linha por evento, com data ISO; sem dados pessoais:
  nada de iniciais, nomes de peça ou caminhos com o nome do usuário, trocar `os.homedir()` por `~`). Passou de ~200 KB,
  recomeça o arquivo.
- IPC com `ipcMain.handle`, canais `benchmaxxing:perfil:ler` e `benchmaxxing:perfil:salvar`. Cada handler confere que
  o pedido veio da janela principal (`event.sender` / `senderFrame`), valida a entrada e nunca deixa exceção vazar crua.
  `perfil:salvar` valida com `migrarPerfil` antes de gravar e recusa o que não passar.

## Banco (electron/banco.ts)
- Arquivo `userData/dados/benchmaxxing.db`. `PRAGMA journal_mode = WAL`, `PRAGMA foreign_keys = ON`,
  `PRAGMA busy_timeout = 2000`.
- Migrações numa lista ordenada; cada uma roda em `BEGIN IMMEDIATE … COMMIT` (ROLLBACK em erro) e termina com
  `PRAGMA user_version = N`. Banco com `user_version` maior que o que o app conhece: não migra nem grava, e loga (app
  velho abrindo banco novo); o perfil fica só em memória.
- Migração 1: `CREATE TABLE perfil (id INTEGER PRIMARY KEY CHECK (id = 1), dados TEXT NOT NULL, atualizado_em TEXT
  NOT NULL)`. O perfil vai como JSON (o mesmo formato versionado do navegador, `versao: 1`); uma linha só.
- Funções exportadas, sem `import` de `electron`: `abrirBanco(caminho)`, `migrar(db)`, `lerPerfil(db): Perfil | null`
  (JSON inválido ou perfil que não passa no `migrarPerfil` → null), `salvarPerfil(db, perfil)` (upsert).
- O `node:sqlite` não tem `transaction()`: escrever um `emTransacao(db, fn)` pequeno.
- `electron/banco.test.ts` (Vitest, `:memory:` ou arquivo temporário): banco novo chega a `user_version = 1`; migrar
  duas vezes não quebra; perfil grava e lê igual; JSON corrompido na tabela dá null; `user_version` maior que o
  conhecido não é tocado. O Vitest roda no Node do sistema (26), que também tem `node:sqlite`.

## Ponte (preload e renderer)
- `src/platform/ponte.ts`: `export interface PonteBenchmaxxing { lerPerfil(): Promise<unknown>; salvarPerfil(p: Perfil):
  Promise<void> }` e `declare global { interface Window { benchmaxxing?: PonteBenchmaxxing } }`.
- `electron/preload.ts`: `contextBridge.exposeInMainWorld('benchmaxxing', { lerPerfil, salvarPerfil })`, cada um um
  `ipcRenderer.invoke`. Nada além disso; nunca expor o `ipcRenderer`.
- `src/platform/electron.ts`: `criarPlataformaElectron(ponte)`. `lerPerfil` chama a ponte e passa por `migrarPerfil` (o
  renderer não confia no que vem); `salvarPerfil` chama a ponte (erro → mantém em memória e segue). O resto
  (`lerArquivo`, `podeRodarPrograma`, `lerSpecsDoPc`, `salvarRodada`, `listarRodadas`) faz o mesmo que o navegador por
  enquanto, **sem** localStorage pro perfil.
- `App.tsx`: `window.benchmaxxing ? criarPlataformaElectron(window.benchmaxxing) : criarPlataformaNavegador()`.
- Primeira abertura do desktop: banco vazio → `lerPerfil` null → boas-vindas, igual ao navegador. O perfil do navegador
  (`localhost:5173`) não passa pro desktop (origem diferente; o navegador é só demonstração).
- `src/domain/perfil.ts` recebe `ehPerfil`, `migrarPerfil` e `VERSAO_PERFIL` (e as funções `eh*` que eles usam), sem
  mudar comportamento; `navegador.ts` importa de lá. O `navegador.test.ts` vira `src/domain/perfil.test.ts`.
- `src/platform/electron.test.ts`: com uma ponte falsa, perfil inválido vindo da ponte vira null; erro da ponte ao
  salvar não derruba.

## Ícone
`scripts/gerar-ico.mjs` (rodar à mão, precisa do `ffmpeg` no PATH): redimensiona
`docs/logo/benchmaxxing-icon-agua-1024.png` pra 16, 24, 32, 48, 64, 128 e 256 (lanczos, alfa preservado) e monta
`build/icon.ico` com as entradas em PNG (ICONDIR + ICONDIRENTRY, formato aceito desde o Vista). O `.ico` vai pro git.

## Ferramentas
- `eslint.config.js`: bloco pra `electron/**/*.ts` com `globals.node` (sem react-refresh); ignora `out/`, `.vite/` e
  `build/`.
- `.gitignore`: `out/` e `.vite/`.
- `vite.config.ts` > `test.include`: também `electron/**/*.test.ts`.
- CI: depois do build, `npm run package` (confere que empacota; não gera zip nem sobe artefato).
- `THIRD_PARTY_NOTICES.md`: Electron (MIT) e a nota de que o pacote leva o Chromium e outras bibliotecas, com as
  licenças em `LICENSES.chromium.html` e `LICENSE` dentro do zip.
- README: "Como rodar" ganha `npm start` (desktop em desenvolvimento) e `npm run make` (zip em
  `out/make/zip/win32/x64/`); a tecnologia cita Electron 45 e o SQLite embutido; no checklist, marcar "Empacotar com
  Electron Forge 8" (como `.zip`) e "Banco SQLite local (`node:sqlite`)" como feitos.

## O que quem coda NÃO faz
Não roda `npm start`, `npm run package` nem `npm run make`, não abre navegador nem tira print (o orquestrador testa o
zip). Roda só `npm run typecheck`, `npm run lint`, `npm test` e `npm run build`, e o `scripts/gerar-ico.mjs` uma vez.
Não mexe em `CHANGELOG.md`, na versão do `package.json` nem no `_spec/`.

---

# v0.7.0: rodada real de ponta a ponta (2026-11-22, PC de casa)
Pedidos e decisões do usuário (2026-11-22):
- Juntar tudo numa 0.7.0: a rodada real, a leitura das peças, o F11 e os ajustes de tela abaixo.
- **Nota antes da 0.9.0 ("Os dois, com chave"):** uma rodada real ainda não tem nota (a conta bench → nota chega com a
  base de peças, na 0.9.0). No desktop, o padrão é **vazio honesto**: o que depende de nota mostra um estado vazio que
  explica isso. Uma **chave "Ver com dados de exemplo"** mostra o app como hoje, com os dados de exemplo e o selo EXEMPLO.
- **Iniciais:** "a barrinha depois do M faz parecer que tem espaço pra mais uma letra, quando não tem".
- **Ranking:** os 2 painéis de cima com a mesma altura; embaixo, à direita, sobra espaço: entra um **gráfico de linha
  com 2 opções que o usuário escolhe**: "Evolução da nota" e "Temperatura de pico".
- **Durante o desenvolvimento**, um botão pra testar a introdução (boas-vindas).
- F11 não funciona no app de desktop (o menu padrão saiu na 0.6.0 e levou os atalhos).

Continua igual: as notas, as 15 builds, os fatores de FPS e o "desempenho" das peças são de exemplo até a 0.9.0. Os
importadores (ler o conteúdo dos arquivos) são da 0.8.0: na 0.7.0, soltar um arquivo guarda o **original** na pasta da
rodada, mas os números ainda entram digitados.

## 1. Dados reais × dados de exemplo
- Novo contexto `src/dados.tsx` (`DadosContexto`, `useDados()`), alimentado pela `Plataforma`:
  `{ rodadas: Rodada[]; carregando: boolean; verExemplo: boolean; setVerExemplo(v); salvarRodada(r, arquivos); excluirRodada(id);
  abrirPastaRodada(id) | undefined; recarregar() }`. O `App.tsx` provê.
- `verExemplo`: **desligado por padrão no desktop**, **ligado por padrão no navegador** (o navegador é a demonstração;
  os prints do README continuam iguais). Fica só em memória (volta ao padrão ao reabrir).
- A chave fica no pé da coluna de abas, acima da versão: um `Switch` do shadcn (instalar pelo registro; animação de
  120 ms no polegar, instantâneo com movimento reduzido) com o rótulo "Dados de exemplo". Os estados vazios também têm
  o botão "Ver com dados de exemplo".
- Com `verExemplo` ligado: tudo como na v0.6.0 (dados de `data/exemplo.ts`, selo EXEMPLO, seletor de cenário na Nova
  rodada). As rodadas reais não aparecem misturadas.
- Com `verExemplo` desligado (dados reais):
  - **Rodadas:** lista as rodadas salvas (data, nome, testes feitos/digitados/importados, completa ou incompleta, jogos).
    Ações por rodada: "Abrir pasta" (só desktop) e "Excluir" (Dialog de confirmação do shadcn: "Excluir a rodada X?
    A pasta com os arquivos originais também é apagada. Não dá pra desfazer."). Vazio: "Nenhuma rodada ainda." +
    botão "Fazer a primeira rodada" (vai pra Nova rodada).
  - **Nova rodada:** sem o seletor de cenário; "primeira rodada" = não há nenhuma rodada salva. O checklist do passo 1
    usa as condições da rodada completa mais recente **salva**. O passo 1 passa a **gravar as condições desta rodada**
    (ver item 3).
  - **Comparar:** escolhe 1 ou 2 rodadas reais; mostra os **valores medidos** por teste (e a diferença em %) e as
    medições dos jogos. O que depende de nota (barras de nota por peça) e a série de temperatura (vem do log do
    HWiNFO, 0.8.0) mostram estado vazio curto. Menos de 1 rodada: estado vazio com o botão da Nova rodada.
  - **Nota, Ranking (pontuação e placar), FPS estimado e "Evolução da nota":** estado vazio — título "A nota ainda não
    existe", texto "Sua rodada está salva. A nota de cada peça sai quando a base de peças estiver pronta (versão 0.9.0).
    Até lá, veja como vai ficar com os dados de exemplo." + botão "Ver com dados de exemplo". No FPS estimado, a
    tabela de estimativa fica vazia, mas a parte dos jogos medidos (se houver) mostra os valores reais.
  - **Meu PC:** o perfil, como já é (real).
- O selo EXEMPLO passa a depender do dado (aparece só com `verExemplo` ligado, ou onde o dado mostrado for de exemplo).
- As telas param de importar `data/exemplo.ts` direto pra **rodadas**: leem `useDados()`. As funções de
  `data/derivados.ts` recebem as rodadas por parâmetro (sem padrão escondido em `rodadasExemplo`). Builds, base de
  peças e fatores de FPS continuam vindo do exemplo (só aparecem com `verExemplo`).

## 2. Plataforma (interface)
- `salvarRodada(rodada, arquivos: ArquivoDaRodada[])` com `ArquivoDaRodada = { chave: string; arquivo: File }`
  (`chave` = id do bench ou `jogo:<id>`). Navegador: grava a rodada no `localStorage` como hoje e ignora os arquivos.
- `excluirRodada(id)`; `abrirPastaRodada?(id)` (só no desktop; o navegador não tem).
- `listarRodadas()`: **só as salvas** (o navegador deixa de misturar o exemplo; quem mostra o exemplo é o `verExemplo`).
- `lerSpecsDoPc()`: no desktop, lê de verdade (item 5); devolve `SpecsPerfil` (fonte = null, o PC não sabe os watts) ou
  null se falhar.
- `podeRodarPrograma()` continua false (Cinebench é 0.8.0).

## 3. Rodada salva
- Função pura `montarRodada(...)` em `src/domain/rodada.ts`: a partir dos estados da bateria, das medições dos jogos,
  das condições e do nome, monta a `Rodada`: `id` (`crypto.randomUUID()`), `data` (ISO com hora), `nome` (vazio →
  "Rodada N", N = quantas rodadas salvas + 1), `resultados` (digitado → `valores` numéricos via `lerNumero`;
  importado → só o nome do `arquivo`), `jogos`, `completa` = os 5 testes da bateria feitos.
- `Condicoes` ganha campos opcionais: `windows?: string` (no desktop, preenchido sozinho: a versão/build do Windows,
  `os.release()` + `os.version()` no main, devolvida junto com as specs) e `versoesProgramas?: Partial<Record<IdBench,
  string>>` (campo opcional "Versão do programa" em cada item da bateria, ao digitar ou importar). O passo 1 ganha os
  campos das condições desta rodada (gabinete fechado, plano de energia, driver da GPU, perfil da BIOS, temperatura
  ambiente opcional, programas fechados), pré-preenchidos com os da rodada anterior.
- Botão do passo 4: **"Salvar rodada"** (com dados reais) → salva, limpa o rascunho da Nova rodada e vai pra Rodadas
  com a rodada nova em foco. Com `verExemplo`, continua "Calcular nota" indo pra Nota (demonstração, não salva).
- Os `File` soltos ficam em memória (no estado da Nova rodada) até salvar.

## 4. Desktop: pasta e banco das rodadas
- Pasta de cada rodada: `userData/rodadas/<AAAA-MM-DD_HH-mm>_<8 primeiros do id>/` com `originais/` (cópia de cada
  arquivo solto, nome original preservado; nomes repetidos ganham sufixo) e `resumo.json` (a `Rodada` inteira,
  indentada, mais `versaoApp`).
- Migração 2: `CREATE TABLE rodadas (id TEXT PRIMARY KEY, data TEXT NOT NULL, nome TEXT NOT NULL, pasta TEXT NOT NULL,
  completa INTEGER NOT NULL, dados TEXT NOT NULL, criada_em TEXT NOT NULL)` e índice por `data`. `dados` = JSON da
  `Rodada`. `pasta` = só o nome da pasta (relativo a `userData/rodadas`).
- Salvar: o renderer manda a rodada e, pra cada arquivo, `{ chave, caminho }`, com o caminho tirado no preload por
  `webUtils.getPathForFile(file)`. O main **valida** a rodada (função `ehRodada` em `src/domain/rodada.ts`, com teto de
  tamanho como no perfil) e cada caminho (absoluto, arquivo comum existente, até 500 MB, no máximo 20 arquivos),
  copia pra `originais/`, grava o `resumo.json` e insere no banco **numa transação**; se algo falhar, apaga a pasta
  criada e devolve erro simples.
- Excluir: confere que a pasta resolvida fica **dentro** de `userData/rodadas` (sem `..`, sem link), apaga a pasta
  (`fs.rmSync recursive`) e a linha. Abrir pasta: `shell.openPath` na pasta validada.
- Canais IPC novos (mesma conferência de remetente da 0.6.0): `rodadas:listar`, `rodadas:salvar`, `rodadas:excluir`,
  `rodadas:abrirPasta`, `pc:lerSpecs`. A ponte do preload ganha só esses métodos.
- O log registra "rodada salva (N arquivos)", "rodada excluída", sem nomes nem caminhos.

## 5. Desktop: ler as peças do PC
- No main, `electron/pecas.ts`: roda `powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -Command
  <script>` (comando, não arquivo de script), com tempo limite de 20 s, e o script devolve um JSON só com:
  CPU (`Win32_Processor`: Name, NumberOfCores, NumberOfLogicalProcessors); placa (`Win32_BaseBoard`: Manufacturer,
  Product); RAM (`Win32_PhysicalMemory`: Capacity, ConfiguredClockSpeed, SMBIOSMemoryType, por módulo); discos
  (`Get-PhysicalDisk`: FriendlyName, BusType, MediaType, Size); GPU (`Win32_VideoController`: Name, e a VRAM real do
  registro `HKLM:\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}\0000…` valor
  `HardwareInformation.qwMemorySize`, porque o `AdapterRAM` trava em 4 GB). **Nunca** números de série.
- Função pura `specsDoWindows(json)` (testada com um JSON de exemplo no formato real deste PC: Ryzen 7 5700X, RX 9060
  XT 16 GB, MSI B550M, 2×16 GB DDR4 3200, Kingston NV3 NVMe e um SSD SATA) → `SpecsPerfil`: RAM `ddr` por
  `SMBIOSMemoryType` (26 = DDR4, 34 = DDR5; outro → DDR4 com aviso no log), `modulos` = quantos, `mhz` = o
  configurado; disco `BusType` 17 = NVMe, 11 = SATA (`MediaType` 4 = SSD, 3 = HD); GPU sem a GPU integrada da Microsoft
  ("Microsoft Basic Display Adapter") e, havendo duas, a de mais VRAM.
- Casar o nome lido com a base (`basePecas`): normalizar (minúsculas, sem "AMD", "Intel", "NVIDIA", "Processor",
  "-Core", "(R)", "(TM)", "Graphics") e achar a peça da base cujas palavras estão todas no nome lido. Sem par: fica o
  nome lido, e o Meu PC mostra a peça como "fora da base" com o "procurar uma parecida" que já existe.
- Se falhar (PowerShell bloqueado, tempo esgotado, JSON estranho): `lerSpecsDoPc` devolve null, a boas-vindas segue
  com o "Escolher" de cada peça, e o log registra só o tipo de falha.
- **DDR5:** `Specs.ram.ddr` passa a `'DDR4' | 'DDR5'`; a conferência do perfil aceita DDR5. Meu PC e boas-vindas
  mostram um aviso: "Memória DDR5: ainda sem nota (a base é só DDR4 por enquanto). O resto funciona." Atualizar o teste
  que hoje espera o descarte.

## 6. Ranking
- **Iniciais:** sem o 4º espaço. A barrinha só aparece enquanto falta letra (e com o campo em foco, piscando): fica na
  posição da próxima letra. Com as 3 letras, nada depois do "M".
- **Grade:** os dois painéis de cima com a **mesma altura** (a linha de cima estica; o conteúdo do painel das iniciais
  fica centralizado na vertical). Embaixo, a coluna da direita empilha o "Rodada 1 × Rodada 2" e o painel novo, sem
  esticar o placar.
- **Painel novo, gráfico de linha:** título conforme a opção, com um seletor de segmentos (o mesmo padrão de
  segmentos do app, do shadcn) com 2 opções: **"Evolução da nota"** (a nota geral de cada rodada, de 0 a 10.000; com
  dados reais, estado vazio da nota) e **"Temperatura de pico"** (duas linhas: CPU e GPU, máxima de cada rodada em °C,
  dos valores `tempMaxCpu` e `tempMaxGpu` do HWiNFO, digitados ou de exemplo; rodada sem o valor = ponto faltando, a
  linha liga os que existem). Eixo X = rodadas em ordem de data (rótulo curto "R1", "R2"… com o nome completo na
  dica), eixo Y com 4 marcas. Pontos com o valor ao lado do último; o melhor (maior nota / menor temperatura) marcado.
  Cores dos tokens (`--cor-cpu`, `--cor-gpu` ou os nomes que existirem em `tokens.css`; a nota na cor da marca).
  Componente `src/components/GraficoLinha.tsx` em SVG feito à mão (sem biblioteca), com a geometria numa função pura
  testada (`pontosDaLinha`), tabela `sr-only` com os números, e a linha se desenhando em 400 ms
  (`stroke-dashoffset`), instantânea com movimento reduzido. A escolha fica guardada como as outras do app
  (`useEstadoGuardado`). Com 1 rodada só: o ponto e o texto "Faça outra rodada pra ver a linha".

## 7. Botão de testar a introdução (só em desenvolvimento)
- No pé da coluna de abas, só quando `import.meta.env.DEV` (aparece no `npm run dev` e no `npm start`; nunca no build
  nem no zip): botão pequeno, variante `ghost`, "Testar introdução".
- Abre a boas-vindas **do zero** (campos vazios) em **modo teste**: uma faixa no topo "Modo teste: nada é salvo" com o
  botão "Sair do teste" (volta pro app sem mudar nada). Ao concluir, mostra "Teste concluído. Nada foi salvo." e volta.
  O perfil salvo nunca muda no modo teste.

## 8. F11 (desktop)
- No `before-input-event` da janela: F11 liga/desliga a tela cheia (`setFullScreen(!isFullScreen())`); Esc sai da
  tela cheia **só se** estiver em tela cheia (senão o Esc segue pra página, que usa Esc nos diálogos). Funciona no
  pacote e no dev. Nada de recarregar com Ctrl+R (perderia o rascunho da rodada).

## Testes (Vitest)
`montarRodada` e `ehRodada`; migração 2 (do 1 pro 2 e do 0 pro 2); salvar/listar/excluir no banco; a conferência de
caminho do excluir (pasta fora de `rodadas`, `..`, link) e dos arquivos do salvar; `specsDoWindows` (DDR4, DDR5,
2 GPUs, GPU integrada, disco SATA e HD, JSON estranho); casar nome com a base; `pontosDaLinha` (pontos faltando, 1
ponto, escala); o perfil com DDR5 aceito.

## O que quem coda NÃO faz
O mesmo da 0.6.0: não roda `npm start`, `package` nem `make`, não abre navegador nem tira print, não commita, não mexe
em `CHANGELOG.md`, versão do `package.json` nem `_spec/`. Pode rodar o comando do PowerShell do item 5 uma vez pra
copiar o formato do JSON pro teste (sem números de série). Fecha com `npm run typecheck`, `lint`, `test` e `build`.

---

# v0.8.0: importadores e tutoriais (2026-11-26, PC de casa)
Decisões do usuário (2026-11-26):
- **Processador só com o CPU-Z** ("Sim, só o CPU-Z"): o Cinebench sai da bateria do app. Some a dúvida 2024 × 2026 e o
  app não roda programa pela linha de comando.
- **HWiNFO: um log só**, ligado do começo ao fim da bateria. O app acha o trecho de cada teste e mostra pra conferir.
  Ligado sempre, em todas as rodadas (o efeito no CPU-Z, se houver, fica igual dos dois lados).
- **CapFrameX e PresentMon: depois.** Outros jogos seguem digitados.
- **Mínimo do Cyberpunk = o pior quadro do `frames.csv`** (o `minFps` do summary não é o pior quadro).
- **Tutoriais de como tirar cada arquivo**, os três jeitos juntos (A: tela "Preparar a bateria"; B: "Como pegar o
  arquivo" em cada teste; C: o app procura os arquivos sozinho). Imagens em desenho simples no estilo do app, não print.
  **A parte de tela (A, B, C) está na seção "Parte 2" abaixo, escrita depois dos esqueletos aprovados.**

## Parte 1: leitores de arquivo (sem tela nova)
Tudo em funções puras em `src/domain/importar/` (uma por formato), recebendo os **bytes** (`Uint8Array`) e o nome do
arquivo, devolvendo `{ ok: true, valores, detalhes, avisos } | { ok: false, erro }` com `erro` em português simples
pra mostrar na tela. Usadas igual no navegador (`File.arrayBuffer()`) e no desktop. Fixtures reais em
`src/domain/importar/fixtures/` (o `.gitattributes` já guarda `fixtures/` byte a byte), recortadas pra ficarem
pequenas e **sem dados pessoais** (nome de usuário em caminho, número de série).

### Bateria
- `BATERIA` fica com 4 itens: HWiNFO, CPU-Z bench, FurMark 2, CrystalDiskMark. `completa` = os 4 feitos.
- `IdBench` continua aceitando `'cinebench2024'` só pra ler rodada antiga (exemplo ou salva); não aparece na Nova
  rodada. Ajustar dados de exemplo, telas e textos que citam Cinebench (README, tabela da bateria e da nota: "CPU =
  CPU-Z bench").
- CPU-Z: **só digitado** (o relatório TXT do CPU-Z não traz a pontuação do Bench; conferido na amostra de 2026-11-26).
  `importa: null`. O texto do item explica onde ler os números (aba Bench, "This Processor", single e multi).

### HWiNFO (CSV de sensores) — `lerHwinfo`
- Codificação pelo arquivo: BOM UTF-8 (`EF BB BF`) → UTF-8; sem BOM → tenta UTF-8 e, se tiver byte inválido,
  windows-1252. Separador: vírgula ou ponto e vírgula, decidido pela 1ª linha. Decimal: ponto ou vírgula, decidido
  pelos valores (nunca pela região do Windows). Fim de linha CRLF ou LF. Vírgula sobrando no fim da linha.
- Data `DD.MM.AAAA` e hora `H:M:S.mmm` com campos sem zero à esquerda (`21:32:9.780`). Linhas de rodapé (cabeçalho
  repetido e linha de grupos "Sistema: …", "CPU [#0]: …") ignoradas como dado, mas a linha de grupos serve pra separar
  colunas de nome repetido (2 discos).
- Colunas achadas por **apelidos pt-BR e en-US** (en-US não verificado: não há amostra; deixar os apelidos em inglês
  num lugar só pra ajustar depois): uso total da CPU (`Uso total da CPU [%]` / `Total CPU Usage [%]`); temperatura da
  CPU (`CPU (Tctl/Tdie) [°C]`, senão `CPU Package [°C]` pra Intel); PPT/potência da CPU (`CPU PPT [W]` / `CPU Package
  Power [W]`); estrangulamento (`Estrangulamento térmico (HTC)`, `(PROCHOT CPU)` / `Thermal Throttling (HTC)`, `(PROCHOT
  CPU)`, e o equivalente Intel se achar); uso da GPU (`Utilização de GPU [%]` / `GPU Utilization [%]`, ou D3D);
  temperatura da GPU (`Temperatura GPU [°C]` / `GPU Temperature [°C]`); hotspot (`GPU Hot Spot Temperatura (Max)` /
  `GPU Hot Spot Temperature`); potência da GPU (a maior coluna `[W]` da GPU que tiver "total"/"máxima"/"board", senão
  a do núcleo); temperatura dos discos (`Temperatura do disco` / `Drive Temperature`, todas). Coluna que não existe:
  o valor fica `null`, com aviso, sem derrubar a leitura.
- Série: `{ t: segundos desde o início, cpuUso, gpuUso, tempCpu, tempGpu, hotspot, pptCpu, potGpu, tempDiscoMax,
  estrangCpu: boolean }` por linha.
- **Trechos (função `acharTrechos(serie, marcas?)`):**
  - `parado`: o primeiro bloco contínuo de ≥ 30 s com CPU < 15% e GPU < 15% (base de temperatura).
  - `cpuz`: blocos de ≥ 10 s com CPU ≥ 80% e GPU < 30%. O mais longo (stress) e o anterior mais curto (bench) entram
    juntos como "CPU-Z".
  - `furmark`: blocos de ≥ 20 s com GPU ≥ 85%.
  - `crystaldiskmark`: depois dos outros, bloco em que a temperatura de algum disco sobe ≥ 3 °C com CPU < 50% e GPU <
    30%.
  - Pequenas quedas (< 5 s) dentro de um bloco não o quebram.
  - `marcas` opcionais (hora em que o usuário marcou cada teste como feito na Nova rodada, ver Parte 2) desempatam: o
    trecho achado mais perto da marca, antes dela, ganha.
  - Cada trecho: `{ teste, inicio, fim, confiança: 'alta' | 'baixa' }` (baixa = achado sem marca ou fora do padrão).
- **Valores tirados** (vão em `ResultadoBench.valores` do `hwinfo`, chaves estáveis):
  `tempParadoCpu`, `tempParadoGpu` (média do trecho parado); `tempMaxCpu`, `tempMediaCpu`, `pptMaxCpu` (no CPU-Z);
  `tempMaxGpu`, `hotspotMaxGpu`, `potMaxGpu` (no FurMark); `tempMaxDisco` (no CrystalDiskMark); `estrangulou` = 1 se
  houve HTC ou PROCHOT em qualquer trecho de carga (0 se não; ausente se a coluna não existe). `tempMaxCpu` e
  `tempMaxGpu` continuam com o mesmo nome (o gráfico de linha do Ranking já usa).
- `detalhes`: a série reduzida (no máximo ~600 pontos, média por janela) e os trechos, pra o Comparar e a conferência.
  Guardar no `ResultadoBench` um campo opcional novo `serie?` e `trechos?` (tipo novo, validado no `ehRodada`).
- Amostras: `Documentos/logs/log_cpuz.CSV` (CPU-Z com carga), `log_idle.CSV` (parado), `log_1min.CSV` (2026-11-26).
  Não há log de uma bateria inteira: montar no teste uma série sintética juntando trechos reais (parado + CPU-Z) e
  uma rampa de GPU, e marcar no código que falta uma amostra real de bateria inteira.

### FurMark 2 (`_scores.csv`) — `lerFurmark`
- CSV com cabeçalho `date,demo,platform,vendor,renderer,api_version,width,height,fullscreen,antialiasing,duration,
  max_gpu_temp,score,avg_fps,min_fps,max_fps`; data `AAAA.MM.DD@HH:MM:SS`. O arquivo guarda o histórico: pega a
  **última linha** (a mais recente) e avisa se ela é de antes do início da rodada.
- `valores`: `pontos` (score), `fpsMedio` (avg_fps), `fpsMin`, `tempMaxGpu` (max_gpu_temp, só do núcleo).
  `detalhes`: `demo` (ex. `furmark-gl`), API, resolução (`width×height`), duração em s, nome da GPU (`renderer`).
- Aviso quando a linha não é OpenGL 1080p de 60 s (as condições fixas da bateria): "Este teste não foi no padrão da
  bateria (OpenGL, 1920×1080, 60 s): a comparação pode não valer."
- Amostras: `C:/Users/alves/Desktop/www/antes/furmark-_scores.csv` (27 linhas, NVIDIA 3440×1440 e AMD 1080p).

### CrystalDiskMark (TXT) — `lerCrystalDiskMark`
- Texto ASCII/UTF-8 (ou UTF-16 com BOM, por garantia), CRLF. Os rótulos saem em inglês mesmo com o programa em
  português (conferido): blocos `[Read]` e `[Write]`, linhas `SEQ 1MiB (Q= 8, T= 1): 5388.055 MB/s [...]` e `RND 4KiB
  (Q= 1, T= 1): 48.633 MB/s`, depois `Profile`, `Test: 1 GiB (x3) [C: 49% (459/930GiB)]`, `Date: 2026/11/26 3:22:27`,
  `OS: …`.
- `valores` (os 4 que o app já usa): `leituraSeq` = Read SEQ1M Q8T1, `escritaSeq` = Write SEQ1M Q8T1, `leitura4k` =
  Read RND4K Q1T1, `escrita4k` = Write RND4K Q1T1. `detalhes`: os 8 resultados, perfil, tamanho e passadas, unidade
  testada (`C:`), data.
- Aviso quando não é 1 GiB × 3 ("fora do padrão da bateria").
- Amostra: `C:/Users/alves/Documents/logs/CrystalDiskMark_20261126032219.txt`.

### Cyberpunk 2077 (`summary.json` + `frames.csv`) — `lerCyberpunk`
- Aceita os dois arquivos da mesma pasta de benchmark (soltar os dois juntos, ou um de cada vez). Do `summary.json`:
  `averageFps`, `gameVersion`, `cpuName`, `gpuName`, preset e resolução se houver. Do `frames.csv` (cabeçalho com 7
  nomes e linhas com 6 valores: ler por posição; coluna 2 = tempo do quadro em ms; aceitar espaço depois da vírgula):
  `low1` = média do 1% de quadros mais lentos (em FPS), `low01` = o mesmo pro 0,1%, `minimo` = FPS do pior quadro.
- Só o summary: `fpsMedio` e aviso "Sem o frames.csv não dá pra calcular 1% low, 0,1% low e mínimo: solte também o
  frames.csv da mesma pasta". Só o frames: calcula tudo, inclusive o FPS médio.
- Conferência com o PC: se `cpuName`/`gpuName` não batem com o perfil, aviso "Este arquivo parece ser de outro PC".
- Pasta de benchmark vazia é ignorada (vale pra Parte 2, procura automática).
- Amostra: `C:/Users/alves/Documents/CD Projekt Red/Cyberpunk 2077/benchmarkResults/benchmark_2026-11-17_21-52-24/`
  (média 44,32; 1% low ≈ 35,50; 0,1% low ≈ 33,96; pior quadro ≈ 33,61).

### Ligar na Nova rodada
- Soltar/escolher arquivo: lê (navegador e desktop), preenche os números e marca **"importado"**; mostra os avisos
  embaixo do item; erro de leitura vira mensagem no item, sem travar, e o item segue pendente (o original ainda vai
  pra pasta, no desktop, se o usuário salvar). Os números importados podem ser corrigidos à mão ("Editar números").
- Arquivo no item errado (ex.: o CSV do FurMark solto no HWiNFO): o leitor do item falha, e a mensagem sugere o item
  certo se algum outro leitor reconhecer o arquivo (`reconhecer(bytes, nome)` testa os 4 formatos).
- Jogos (passo 3): o Cyberpunk usa `lerCyberpunk`; outros jogos seguem digitados.
- Comparar: o gráfico de temperatura usa a `serie` e os `trechos` reais quando existirem (faixas por teste), senão o
  que já faz hoje.
- Os textos "Os números dele entram na versão 0.8.0" saem.

### Testes (Vitest)
Cada leitor com as fixtures reais (e casos quebrados: arquivo vazio, cortado no meio, cabeçalho de outro programa,
vírgula decimal, sem BOM em windows-1252, UTF-16 no CDM); `acharTrechos` com a série sintética e com marcas;
`reconhecer`; o Cyberpunk batendo 44,32 / 35,50 / 33,96 / 33,61 (2 casas, tolerância 0,01).

### O que quem coda NÃO faz (Parte 1)
Não mexe nas telas de tutorial (Parte 2, ainda não escrita), não roda `npm start`/`package`/`make`, não abre navegador,
não commita, não mexe em `CHANGELOG.md`, versão nem `_spec/`. Fecha com `typecheck`, `lint`, `test` e `build`.

## Parte 2: tutoriais (esqueletos aprovados pelo usuário em 2026-11-26)
Referência visual: `docs/tutoriais.html` (artifact https://claude.ai/artifact/G9wHVUZxhrnYDUw3ph968C). Seguir o layout,
os textos e a ordem de lá, com os controles do shadcn (Checkbox, Button, Collapsible/Accordion pro "Como pegar o
arquivo" — instalar pelo registro se faltar) e as regras de movimento do app. Imagens = **desenhos** (componente
`DesenhoJanela` em SVG/HTML com os tokens: janela, menu, botões e o alvo numerado com o anel da marca), nunca print.
Textos dos passos num arquivo só, `src/tutoriais/passos.ts`, por programa, fáceis de ajustar.

### A · Preparar a bateria
- Tela nova `src/screens/Preparar/Preparar.tsx`, sem aba própria: abre **antes da primeira rodada** (ao entrar na Nova
  rodada sem nenhuma rodada salva e sem a preparação concluída) e pelo botão "Preparar a bateria" no Meu PC.
- Um cartão por programa: HWiNFO, CPU-Z, FurMark 2, CrystalDiskMark, Cyberpunk 2077 (opcional; só se o jogo estiver
  nos acompanhados). Cada um: o que mede, passos numerados, desenho quando houver o que clicar, botão "Abrir o site
  oficial" (desktop: `shell.openExternal` pela ponte, só `https:` de uma lista fixa de domínios oficiais; navegador:
  link normal) e o "Já fiz" (Checkbox). Contagem "N de M prontos" com barra. "Pular por agora" e "Concluir".
- HWiNFO: um passo "Escolha a pasta do log" (desktop: diálogo de pasta do sistema pelo main, `dialog.showOpenDialog`
  com `openDirectory`; o padrão é `Documentos\logs`); a pasta escolhida fica salva (é a que o C procura).
- CPU-Z: mostra a versão em uso se o usuário informou numa rodada anterior ("use sempre a mesma versão").
- Estado salvo no perfil (campo novo opcional `preparacao?: { feitos: string[]; pastaLogHwinfo?: string; concluida:
  boolean }`, validado em `domain/perfil.ts`, versão do perfil continua 1 porque é opcional).
- Links oficiais: HWiNFO `https://www.hwinfo.com/download/`, CPU-Z `https://www.cpuid.com/softwares/cpu-z.html`,
  FurMark 2 `https://geeks3d.com/furmark/downloads/`, CrystalDiskMark
  `https://crystalmark.info/en/software/crystaldiskmark/`.

### B · "Como pegar o arquivo" em cada teste
- Em cada item da bateria (passo 2) e no Cyberpunk (passo 3): bloco recolhível fechado por padrão, aberto sozinho no
  item que ficou pendente depois do C. Passos numerados + desenho + caminho em fonte mono + botão "Abrir a pasta"
  (desktop: abre a pasta onde o arquivo sai, validada; navegador: não aparece).
- Conteúdo:
  - **HWiNFO:** antes de começar a bateria, clique no botão de log (desenho) e salve em `<pasta do A>`; ao terminar
    tudo, clique de novo pra parar; solte o CSV.
  - **CPU-Z:** aba Bench → Bench CPU; os números ficam em "This Processor" (single e multi); digite aqui. (Sem
    arquivo.)
  - **FurMark 2:** rode no padrão; o resultado vai sozinho pro `_scores.csv` na pasta do FurMark; o app pega a última
    linha.
  - **CrystalDiskMark:** All (1 GiB × 3) → Arquivo → Salvar (Texto) → `Documentos\logs`; alternativa: Ctrl+C e colar
    no Bloco de Notas.
  - **Cyberpunk:** Configurações → Gráficos → Executar benchmark; os arquivos saem em
    `Documentos\CD Projekt Red\Cyberpunk 2077\benchmarkResults\benchmark_<data>`: solte o `summary.json` e o
    `frames.csv` juntos.
- O item do HWiNFO ganha o botão **"Marcar início da bateria"** (grava a hora) e cada teste grava a hora em que foi
  marcado como feito: são as `marcas` que o `acharTrechos` usa.

### C · O app procura sozinho (só desktop)
- No topo do passo 2, ao abrir: o main procura arquivos **de hoje** (modificados desde o início da rodada, ou nas
  últimas 12 h se não houver marca):
  - HWiNFO: `*.csv` na pasta do log escolhida no A (o mais recente);
  - FurMark 2: `_scores.csv` nas pastas comuns de instalação (`C:\Program Files\Geeks3D\FurMark2_x64` e
    `%LOCALAPPDATA%`), se a última linha for de hoje;
  - Cyberpunk: a pasta `benchmark_*` mais recente em `Documentos\CD Projekt Red\Cyberpunk 2077\benchmarkResults` que
    tenha `summary.json` (pasta vazia é ignorada);
  - CrystalDiskMark: `CrystalDiskMark_*.txt` de hoje na pasta do log.
- Cartão "Achei N arquivos de hoje" com Checkbox por arquivo (marcados), nome, de onde veio e para qual teste vai;
  "Usar os N" (lê cada um com os leitores da Parte 1 e preenche os itens, como se tivessem sido soltos) e "Escolher à
  mão" (fecha o cartão). Nada entra sem esse clique. Nenhum arquivo achado: o cartão não aparece.
- IPC novo `arquivos:procurar` (devolve só caminho, nome, data e tamanho; caminhos validados nas pastas permitidas) e
  `arquivos:ler` (bytes de um caminho que veio do `procurar`, até 100 MB). `dialog:escolherPasta` e
  `abrir:siteOficial` (lista fixa). Mesma conferência de remetente da 0.6.0.
- **Conferência dos trechos do HWiNFO:** depois que o log entra (solto ou achado), um painel com a linha do tempo
  (faixas coloridas por teste nas cores das peças, horário nas pontas) e as etiquetas dos valores (pico da CPU no
  CPU-Z, pico e hotspot da GPU no FurMark, estrangulamento). Ajuste: arrastar as bordas de uma faixa **ou** (acessível
  por teclado) dois campos de horário início/fim por trecho; "Confirmar trechos". Trecho de confiança baixa vem
  marcado "confira".

### Testes
Validação do `preparacao` no perfil; a lista de domínios oficiais (recusa outro host, `http:`); a procura (função pura
que filtra uma lista de arquivos por pasta, padrão e data, testada sem disco); a validação de caminho do
`arquivos:ler` (fora das pastas → recusa).

### Interface real dos programas (prints do usuário, 2026-11-26) — vale por cima dos passos acima
Os textos dos passos e os desenhos seguem estes nomes exatos:
- **HWiNFO 8.60 (em português):** janela "Estado dos sensores"; o log começa e para no botão da **folha com o "+"
  verde** da barra de baixo, à direita do relógio do tempo decorrido (os outros botões: setas, rede, relógio de
  zerar, engrenagem, X). Desenho: a barra de baixo com esse botão marcado.
- **CrystalDiskMark 9.0.3:** no topo, três campos: **3** (passadas), **1GiB**, **C:** (disco) e **MB/s**; botão verde
  **All** à esquerda. Menu **Arquivo → "Save (text)"** (atalho **Ctrl+T**; o menu fica em inglês mesmo com o programa
  em português). Alternativa: **Arquivo → Copiar** (Ctrl+Shift+C) e colar no Bloco de Notas. Desenho: os 3 campos e o
  All marcados (1, 2), depois Arquivo → Save (text) (3).
- **FurMark 2.11:** à esquerda, **Graphics Test: FurMark**, **3D API: OpenGL**, **Resolution: 1920x1080 (FHD)**; o
  resultado com pontuação sai do botão laranja **"BENCHMARK Preset 1920x1080"** (60 s fixos do preset). O botão
  "RUN TEST" é só stress e **não** grava pontuação: avisar. Desenho: 3D API e o botão do preset marcados.
- **CPU-Z (o usuário usa a edição MSI 2.20.2; a edição padrão da CPUID tem as mesmas abas):** aba **Bench** → botão
  **Bench CPU**; os números ficam em **"This Processor"** em **CPU Single Thread** e **CPU Multi Thread**; ao lado,
  **Stress CPU**. Embaixo, "CPUID Benchmark Version 17.01.64": é **essa** versão que precisa ser a mesma entre rodadas
  (guardar em `versoesProgramas.cpuz`; o app sugere o valor da rodada anterior).
- **Protocolo do CPU-Z na bateria** (com o log do HWiNFO ligado): 1) **Bench CPU** e digitar single e multi; 2)
  **Stress CPU** por **10 minutos** e parar (é o trecho que dá a temperatura de carga do processador). O passo do item
  e a Preparação dizem isso; o `acharTrechos` já trata bench + stress como "CPU-Z".
- Links oficiais da Preparação: além da CPUID, mencionar que a edição da MSI também serve se a versão do benchmark for
  a mesma.

## Parte 3: "O que você mudou?" (pedido do usuário de 2026-11-23, incluído na 0.8.0 em 2026-11-27)
Pedido (nota do vault, spec da IA aberta, hoje 0.14.0 e na época 0.11.0, Abertos ponto 4): campo novo na Nova rodada, **obrigatório**, com **texto
livre** e **por peça** (a pasta térmica pode ter sido trocada só na GPU; detalhes do overclock). Ficou de fora da
0.8.0 por erro do agente e entra antes da tag. Serve de contexto pros resumos com IA (hoje 0.14.0) e pra reiniciar avisos.

### Tela (passo 1 da Nova rodada, depois das condições)
- Bloco "O que você mudou desde a última rodada?" com uma lista de mudanças. Cada mudança:
  - **tipo** (Select do shadcn): Pasta térmica · Disco (SSD/HD) · Overclock ou ajuste da BIOS · Driver ou Windows ·
    Refrigeração ou fans · Peça nova · Limpeza · Outro;
  - **peças afetadas** (Checkbox, várias): CPU · GPU · Disco · RAM · Placa-mãe · Fonte · Fans/gabinete;
  - **detalhes** (texto livre, até 300 caracteres; obrigatório só no tipo "Outro").
- Botão "+ Adicionar outra mudança" e remover (ícone com rótulo). Opção **"Nada mudou, só quero medir de novo"**
  (Checkbox) que esconde a lista e conta como resposta.
- **Obrigatório:** "Continuar para a bateria" fica desabilitado, com a dica "Diga o que mudou, ou marque 'Nada
  mudou'", até haver pelo menos uma mudança com tipo e ao menos uma peça, ou o "Nada mudou" marcado.
- **Primeira rodada** (nenhuma rodada salva): o bloco não aparece; a rodada é salva como "linha de base".
- Com "Dados de exemplo" ligado, o bloco aparece (demonstração) mas não trava.
- Movimento: entrada e saída de cada mudança com a animação do app (opacidade/altura curta, instantâneo com
  movimento reduzido).

### Dados
- `Rodada.mudancas?: Mudancas` com `Mudancas = { tipo: 'linhaDeBase' } | { tipo: 'nada' } | { tipo: 'lista';
  itens: { tipo: TipoMudanca; pecas: PecaAfetada[]; detalhes?: string }[] }` (1 a 10 itens). Opcional no tipo (rodadas
  antigas não têm); `montarRodada` sempre preenche nas novas; `ehRodada`/`limparRodada` validam e copiam (textos com
  teto). O `resumo.json` leva junto.
- Mostrar: na aba Rodadas, uma linha por rodada ("Mudou: pasta térmica (GPU), driver" / "Nada mudou" / "Linha de
  base"); no Comparar, sob o nome de cada rodada escolhida, o mesmo texto com os detalhes.

### Testes
Validação (tipos, peças, limites, "Outro" exige detalhes); `montarRodada` com cada forma; a trava do botão (função
pura que diz se o passo 1 pode seguir); rodada antiga sem `mudancas` continua válida.

---

# v0.9.0: base de peças e nota de verdade (2026-12-08, PC de casa)
Aprovada pelo usuário em 2026-12-08 ("Aprovo"). Pronto quando: **nenhum número digitado chega à tela.** Toda nota, build e média vem da base de peças (pesquisa de
27/11 e 08/12/2026, em `docs/pesquisa-base/`) ou das medições da rodada, por regras escritas aqui.

Decisões do usuário (nota do vault, 2026-11-19 a 2026-12-08; resumo em `docs/pesquisa-base/decisoes.json`):
- **Escala de 0 a 10.000; o 0 é inexistente** ("é impossível um PC ter nota 0 se ele consegue funcionar"): toda peça que
  funciona tem nota acima de 0. Única exceção, pedida pelo usuário: a temperatura no limite do processador vale 0.
- **10.000 = o PC de peças comuns que tiraria a maior pontuação na bateria.** Uma build **Threadripper** entra no
  ranking acima do topo, mostrada como **"+10.000"** (fora da escala).
- **Pesos mantidos:** CPU 25, GPU 30, armazenamento 10, RAM 10, temperatura 15, fonte 5, placa-mãe 5.
- **Âncoras:** CPU = topo AMD de PC comum na base (single 9950X3D, multi 9950X3D2); GPU = RTX 5090; disco = Samsung
  9100 PRO 1 TB; Threadripper = TR PRO 9985WX (amostra pequena).
- **Fonte única aceita, marcada na tela** (validador do CPU-Z, gpumagick, ssd-tester). **Menos de 3 fontes = selo
  "estimativa".** Os valores com selo aparecem; o selo fica visível.
- **Temperatura = a do processador**, pelo pico no Stress do CPU-Z e pelo limite (TjMax) do modelo: 20 °C ou mais
  abaixo do limite = 10.000; 10 °C abaixo = 5.000; no limite ou acima = 0; proporcional no meio. As builds do ranking
  recebem **5.000 de referência**, marcado "referência".
- **Peças sem bench:** fonte pela folga + selo 80 Plus; placa-mãe pelo chipset (PCIe, M.2); RAM por quantidade,
  frequência e dual channel.
- **Vídeo integrado:** build ou PC sem placa de vídeo usa a nota do vídeo integrado (valor do grupo "2 pentes").
- **"Acima ou abaixo da média"** por peça com teste (CPU, GPU, disco): ±3% "na média"; abaixo de −10% vira aviso.
- **FurMark ≠ jogos:** a ordem do FurMark difere da dos jogos em vários pares; a tela avisa.
- **Ryzen primeiro**, Intel depois. Peça fora da base continua medida e com nota; só some a comparação com a média.
- **FPS estimado** precisa de uma pesquisa própria (por jogo e resolução), que não entra na 0.9.0.

Continua igual: bateria (HWiNFO, CPU-Z, FurMark 2, CrystalDiskMark), Cyberpunk e jogos fora da nota, leitores,
tutoriais, "O que você mudou?", banco (sem migração nova), visual e regras de interface das versões anteriores.

## 1. Base de peças no app
### 1.1 Gerador (`scripts/gerar-base.mjs`, Node puro, sem dependência nova)
Lê `docs/pesquisa-base/{cpus,threadripper,gpus-nvidia,gpus-amd,igpus,discos-nvme,discos-sata}.json` e
`docs/pesquisa-base/complementos.json` (abaixo) e escreve, **ordenado e determinístico** (rodar duas vezes dá o mesmo
arquivo), `src/data/base/base.json`:
```
{ versao: "2026-12-08", ancoras: {...}, cpus: [...], gpus: [...], igpus: [...], discos: [...] }
```
Cada peça: `{ id, nome, apelidos: string[], ...campos do tipo, metricas: Record<IdMetrica, MetricaBase> }` com
`MetricaBase = { valor: number; selo: 'firme' | 'fonte-unica' | 'estimativa'; fontes: number; amostra?: number }`.
- `valor` = `valor` da pesquisa ou, se null, `medianaProvisoria`. Métrica sem nenhum dos dois **não entra**.
- `selo`: `'estimativa'` se `estimativa === true` ou se veio da `medianaProvisoria`; senão `'fonte-unica'` se
  `fonteUnica` existe ou `nFontesIndependentes === 1`; senão `'firme'` (3 ou mais fontes).
- `fontes` = `nFontesIndependentes`; `amostra` = `n` quando existir.
- Nomes curtos e limpos (`"Ryzen 7 5700X"`, `"GeForce RTX 3060 12 GB"`, `"Radeon RX 6600"`, `"Kingston NV3 1 TB"`):
  tirar "AMD ", "NVIDIA ", "Processor"; capacidade de disco e VRAM com espaço antes de "GB"/"TB".
- `apelidos` (para casar com o que o Windows lê): CPU = `extras.nomeAmd` sem "Processor"; GPU = `extras.deviceIds` /
  `extras.pciDevice` normalizados como `"10DE:2504"`; iGPU = `extras.nomeNoWindows` e o nome do CPU (`extras.cpu`);
  disco = `extras.sku` e o código do modelo quando a pesquisa tiver.
- Campos por tipo:
  - CPU: `soquete`, `nucleos`, `threads`, `tjmaxC`, `tdpW`, `igpuId?` (id da iGPU da base, quando houver),
    `threadripper?: true`. Métricas `cpuzSingle` (de `cpuz_st`) e `cpuzMulti` (de `cpuz_mt`).
  - GPU: `fabricante`, `vram?`, `tbpW?`. Métrica `furmark` (de `furmark2_gl_1080p`).
  - iGPU: `cpu` (nome), `umPente?: number` (mediana do grupo de 1 pente, se houver). Métrica `furmark` (valor do grupo
    de 2 pentes).
  - Disco: `tipo: 'NVMe' | 'SATA SSD' | 'HD'`, `classe` (`nvme_gen3|nvme_gen4|nvme_gen5|sata|hd_7200|hd_5400`),
    `gb`, `classeMedia?: true` nas linhas "Classe …". Métricas `leituraSeq`, `escritaSeq`, `leitura4k`, `escrita4k`
    (de `cdm_seq_q8t1_r/_w`, `cdm_rnd4k_q1t1_r/_w`).
- **Só entram** peças com pelo menos uma métrica, e as linhas de classe dos discos. CPUs PRO, GE e OEM entram igual
  (servem pra casar o nome), mesmo sem single.
- `ancoras` (calculadas, nunca digitadas): `cpuzSingle` = maior single entre CPUs não-Threadripper; `cpuzMulti` =
  maior multi entre não-Threadripper; `furmark` = valor da peça com `extras.ancoraGpu` (RTX 5090); `disco` = as 4
  métricas da peça com `extras.ancoraDisco` (9100 PRO 1 TB). Guardar também o `id` de cada âncora. O gerador falha
  (sai com erro) se alguma âncora não existir.
- Corrigir no gerador: no `threadripper.json`, o 9960X tem `cpuz_st` com unidade "multi (48T)" e o valor está no
  `cpuz_mt`; a unidade não entra no app, só conferir que o single fica vazio.
- Sem `fontes[]`, `observacao`, `extras` crus nem caminhos de snapshot no app. Alvo: `base.json` abaixo de 300 kB.
- `npm run base` roda o gerador. O `base.json` gerado **vai pro git** (o CI não roda o gerador).

### 1.2 Complementos (`docs/pesquisa-base/complementos.json`, escrito pelo orquestrador)
Dados oficiais que a pesquisa não coletou, cada um com URL do fabricante:
- `tdpW` e `tjmaxC` dos 2 topos AM5 e dos 7 Threadripper (os AM4 já têm `tdp_w` e `tjmax_c`);
- `tbpW` (potência da placa) das GPUs usadas nas builds (seção 4);
- `apelidosDisco`: códigos de modelo que o Windows mostra (ex.: `"SNV3S1000G"` → `kingston-nv3-1tb`), para os discos
  das builds e os mais vendidos no Brasil.
O arquivo já existe (pesquisado em 2026-12-08). Além dos campos acima ele tem `url`, `fonteOficial`, `obs` por item,
`naoAchei` e, dentro de `apelidosDisco`, as chaves `_fontes` e `_fontesNomeWindows` (pular chaves que começam com "_").
Quem coda **não inventa** número que falte aqui: a peça fica sem o campo, e a regra que usaria o campo segue a
alternativa escrita na seção 2.

### 1.3 Módulo (`src/domain/base.ts`)
- Tipos `PecaBaseCpu`, `PecaBaseGpu`, `PecaBaseIgpu`, `PecaBaseDisco`, `MetricaBase`, `Ancoras`, `BaseDePecas`.
- `import base from '../data/base/base.json'` (JSON no bundle, com `resolveJsonModule`), exposto como `BASE` tipado
  e conferido na carga por uma função `ehBase(x: unknown): x is BaseDePecas` (teste garante que o arquivo passa).
- Casamento:
  - `normalizar(nome: string): string` (minúsculas, sem "(r)", "(tm)", "processor", "with radeon … graphics",
    "-core", "nvidia", "amd", "geforce" opcional, espaços e hífens únicos).
  - `acharCpu(nomeLido: string): PecaBaseCpu | null`, `acharGpu(nomeLido: string, deviceId?: string, vramGb?: number)`,
    `acharIgpu(nomeCpu: string)`, `acharDisco(nomeLido: string, gb?: number)`.
  - Ordem: id de hardware exato (device PCI da GPU, código do disco) → apelido exato → todas as palavras do nome da base
    presentes no nome lido (o mais específico vence: "5700X3D" não casa com "5700X", "Ti" e "SUPER" contam, VRAM
    desempata) → `null`. Linhas "Classe …" **nunca** casam por nome.
- `pecaPorId(id)` e listas por tipo para a busca do Meu PC.

## 2. Nota (`src/domain/nota.ts`, funções puras)
Notação: `r(x, ref) = √(min(x/ref, …))` — a escala é **comprimida pela raiz quadrada** (metade do desempenho do topo dá
7.071, não 5.000; um PC fraco que funciona nunca chega perto de 0). Toda nota de peça é arredondada ao inteiro e tem
**mínimo 1** (exceto temperatura). `NotaPeca` ganha:
```
{ tipo; nota: number; peso; explicacao: string; selo: 'medida' | 'pela-base' | 'estimativa' | 'referencia' | 'sem-dado';
  detalhes: { rotulo: string; valor: string }[] }
```
- `'medida'`: veio das medições da rodada. `'pela-base'`: teste faltou e o valor veio da mediana pública do modelo.
  `'estimativa'`: pela base, mas a métrica tem selo estimativa. `'referencia'`: só builds (temperatura). `'sem-dado'`:
  não há medição nem base; a peça fica fora da conta e os pesos das outras são reescalados (ver 2.9).

### 2.1 CPU (peso 25)
`nota = 5.000 × r(single, âncora single) + 5.000 × r(multi, âncora multi)`, sem teto (um Threadripper passa de 10.000
na parte do multi; é o que leva a build dele ao "+10.000"). Fonte dos números: CPU-Z da rodada (`single`, `multi`);
faltando, o modelo casado na base.

### 2.2 GPU (peso 30)
`nota = 10.000 × r(pontos FurMark, âncora furmark)`, sem teto. Sem placa de vídeo (o Windows só lê a iGPU, ou a peça é
uma iGPU da base): o FurMark medido já é o do vídeo integrado; pela base, usar a iGPU casada pelo CPU. A explicação
cita o FurMark e o aviso fixo: **"O FurMark mede a placa no limite, não em jogo: algumas placas ficam em ordem diferente
nos jogos."**

### 2.3 Armazenamento (peso 10)
Do CrystalDiskMark da rodada (o disco testado), cada métrica contra a âncora de disco, **com teto 1 por métrica**:
`nota = 10.000 × (0,25 × r(leituraSeq) + 0,15 × r(escritaSeq) + 0,40 × r(leitura4k) + 0,20 × r(escrita4k))`.
O 4K de fila 1 pesa mais porque é o que se sente no uso (abrir programa, carregar jogo). Faltando o teste: o disco do
sistema casado na base; sem casar, a linha "Classe …" do tipo lido (NVMe sem geração conhecida = Gen3; SATA SSD =
`sata`; HD = `hd_7200`), com selo `'pela-base'`/`'estimativa'` conforme a métrica.

### 2.4 RAM (peso 10)
Do perfil: `nota = 10.000 × capacidade × velocidade × canais`, com
- capacidade: até 4 GB 0,25 · 8 GB 0,45 · 16 GB 0,70 · 32 GB 0,90 · 64 GB ou mais 1,00 (degrau pelo total, o
  menor degrau que o total alcança);
- velocidade: `√(min(MT/s ÷ 6.000, 1))` (DDR5-6000 é a referência; DDR4-3200 dá 0,73);
- canais: 2 pentes ou mais 1,00 · 1 pente 0,60.
O perfil passa a aceitar **DDR5** (tirar "Por enquanto só DDR4" e o `AVISO_DDR5`; `ramDaBase` não força DDR4).

### 2.5 Placa-mãe (peso 5)
Pelo chipset, tirado do nome lido (`/\b(A320|B350|X370|B450|X470|A520|B550|X570|A620|B650E?|X670E?|B850|X870E?|TRX50|WRX90)\b/i`)
ou escolhido no Meu PC:
A320 0,45 · B350 0,55 · A520 0,55 · X370 0,65 · B450 0,65 · X470 0,72 · B550 0,82 · X570 0,88 · A620 0,70 · B650
0,90 · B650E 0,94 · X670 0,94 · X670E 0,97 · B850 0,95 · X870 0,97 · X870E 1,00 · TRX50 1,00 · WRX90 1,00.
`nota = 10.000 × fator`. A explicação diz por quê (PCIe 3.0/4.0/5.0 e M.2 de cada chipset, tabela fixa no código com
uma frase por chipset). Chipset desconhecido: `'sem-dado'` com o texto "Escolha o chipset da placa no Meu PC".
v1.0.0: processador Intel (id `intel-…` na base; fora dela, "Intel" no nome): `'sem-dado'` com o texto "A nota da
placa-mãe ainda não cobre chipsets Intel.", mesmo com um chipset AMD escolhido; o Meu PC e a boas-vindas não mostram o
Select de chipset (só o modelo da placa).

### 2.6 Fonte (peso 5)
`nota = 10.000 × folga × selo80Plus`:
- consumo: `pptMaxCpu + potMaxGpu + 75` (HWiNFO da rodada, em W); faltando algum, `tdpW` do CPU da base + `tbpW` da
  GPU da base + 75; faltando ainda, folga neutra 0,80 com selo `'estimativa'`;
- `u = consumo ÷ watts da fonte`; folga: `u ≤ 0,6` → 1,00; até 0,8 → `1 − (u − 0,6)`; até 1,0 → `0,8 − 2,5 × (u − 0,8)`;
  acima de 1,0 → 0,20;
- selo 80 Plus: sem selo 0,70 · White 0,80 · Bronze 0,85 · Silver 0,88 · Gold 0,92 · Platinum 0,96 · Titanium 1,00.
Sem fonte no perfil: `'sem-dado'` com "Informe a fonte no Meu PC".

### 2.7 Temperatura (peso 15)
Pico do processador no Stress do CPU-Z (`tempMaxCpu` do trecho CPU-Z do HWiNFO; digitado vale) e `tjmaxC` do CPU
casado. `d = tjmax − pico`: `d ≥ 20` → 10.000; `10 ≤ d < 20` → `5.000 + 500 × (d − 10)`; `0 < d < 10` → `500 × d`;
`d ≤ 0` → 0. CPU fora da base ou sem `tjmaxC`: usar 95 °C com o aviso "Limite do processador não confirmado (usei
95 °C)". Sem pico na rodada: `'sem-dado'`. Explicação: "Pico de X °C no stress; o limite do Ryzen Y é Z °C (N °C de
folga)". Builds: 5.000 com selo `'referencia'` e o texto "Temperatura de referência: o ranking não sabe o cooler de
cada build."

### 2.8 Média pública ("acima ou abaixo da média")
`compararComMedia(medido, base): { delta: number; faixa: 'acima' | 'na-media' | 'abaixo' | 'muito-abaixo' } | null`:
`delta = medido ÷ base − 1`; |delta| ≤ 3% → `'na-media'`; > 3% → `'acima'`; < −3% → `'abaixo'`; < −10% →
`'muito-abaixo'`. Por peça: CPU (single e multi, separados), GPU (FurMark), disco (as 4 métricas; a faixa da peça é a
da **média dos deltas**). Null quando a peça não casou ou a métrica não existe na base (e linhas "Classe …" não contam
como média do modelo). Texto: "Na média do Ryzen 7 5700X (+1%)", "14% acima da média", e para `'muito-abaixo'` o
aviso "Bem abaixo da média deste modelo: confira temperatura, plano de energia e BIOS." Se a métrica da base tiver selo
estimativa, a frase termina com "(média estimada)".

### 2.9 Nota geral
`calcularNotaGeral(notas)`: média ponderada só das peças que não são `'sem-dado'` (pesos reescalados para somar 100),
**sem teto em 10.000**. A tela mostra "+10.000" quando passar. Se alguma peça for `'sem-dado'` ou `'pela-base'`, a
nota vem com o aviso "Nota incompleta: faltou X" (lista). `notaDaRodada(rodada, pecas, base)` monta tudo; nenhuma nota
é guardada no banco (é sempre recalculada, assim a base nova vale para as rodadas antigas).

## 3. Peças na rodada e no perfil
- `Peca` e `Armazenamento` ganham `baseId?: string` (id da base casado ou escolhido). `ehPeca`/`ehDisco`/`limparPerfil`
  (electron/banco.ts) e `migrarPerfil` aceitam e copiam o campo. `Specs.placa` ganha `detalhes.chipset` quando achado.
- `Rodada` ganha `pecas?: SpecsPerfil` (cópia das peças do perfil na hora de salvar). `montarRodada` preenche;
  `ehRodada`/`limparRodada`/`conferirRodada` validam e copiam (cabe nos 256 kB). Rodada antiga sem `pecas`: a nota usa o
  perfil atual, com o aviso "Peças do perfil atual (esta rodada é de antes da 0.9.0)".
- `electron/pecas.ts`: ler também `PNPDeviceID` do `Win32_VideoController` e guardar `detalhes.deviceId` como
  `"10DE:2504"`; quando houver GPU dedicada, não escolher a iGPU AMD (corrige `pecas.test.ts:62`); RAM DDR5 lida pelo
  SMBIOS já existe. `specsComBase` passa a usar `BASE` (casamento da seção 1.3) e grava `baseId`.

## 4. Builds do ranking (`src/data/builds.json` + `src/domain/builds.ts`)
Arquivo digitado **só com ids e especificações** (nenhuma nota): `{ id, nome, faixa, cpu, gpu?, igpu?, disco, ram: {
gb, mts, pentes, ddr }, placa: { nome, chipset }, fonte: { watts, selo } }`. A nota de cada build é calculada com as
mesmas regras da seção 2 (valores da base, temperatura 5.000 de referência). Quem coda confere num teste que todo id
existe na base e que a ordem por nota é a da lista. As 15 builds + a Threadripper:

| # | Build | CPU | Vídeo | RAM | Disco | Placa | Fonte |
|---|---|---|---|---|---|---|---|
| 1 | Básico (vídeo integrado) | Ryzen 3 3200G | Vega 8 | 8 GB DDR4-2666, 1 pente | WD Blue 1 TB (HD) | A320 | 400 W sem selo |
| 2 | Básico com placa | Ryzen 3 1200 | GTX 1050 Ti | 8 GB DDR4-2400, 1 pente | A400 240 GB | A320 | 400 W sem selo |
| 3 | Entrada com integrado | Ryzen 5 5600G | Vega 7 | 16 GB DDR4-3200, 2 | BX500 480 GB | A520 | 450 W White |
| 4 | Entrada antiga | Ryzen 5 1600 | GTX 1060 6 GB | 16 GB DDR4-2666, 2 | A400 480 GB | B350 | 500 W White |
| 5 | Entrada | Ryzen 5 2600 | RX 580 | 16 GB DDR4-3000, 2 | MX500 500 GB | B450 | 550 W Bronze |
| 6 | Entrada mais | Ryzen 5 3600 | GTX 1660 SUPER | 16 GB DDR4-3200, 2 | SN570 500 GB | B450 | 550 W Bronze |
| 7 | Custo-benefício | Ryzen 5 5500 | RX 6600 | 16 GB DDR4-3200, 2 | NV2 500 GB | B550 | 550 W Bronze |
| 8 | Médio menos | Ryzen 5 5600 | RTX 3060 12 GB | 16 GB DDR4-3200, 2 | NV3 1 TB | B550 | 600 W Bronze |
| 9 | Médio | Ryzen 7 5700X | RX 6750 XT | 32 GB DDR4-3200, 2 | SN770 1 TB | B550 | 650 W Bronze |
| 10 | Médio mais | Ryzen 7 5700X3D | RTX 4070 | 32 GB DDR4-3600, 2 | SN850X 1 TB | B550 | 650 W Gold |
| 11 | Alto menos | Ryzen 7 5800X3D | RX 7800 XT | 32 GB DDR4-3600, 2 | 990 PRO 1 TB | X570 | 750 W Gold |
| 12 | Alto | Ryzen 9 5900X | RTX 4070 Ti SUPER | 32 GB DDR4-3600, 2 | 990 PRO 1 TB | X570 | 750 W Gold |
| 13 | Alto mais | Ryzen 9 5950X | RX 7900 XTX | 32 GB DDR4-3600, 2 | 990 PRO 1 TB | X570 | 850 W Gold |
| 14 | Entusiasta | Ryzen 9 9950X3D | RTX 4090 | 64 GB DDR5-6000, 2 | T705 1 TB | X870E | 1000 W Gold |
| 15 | Topo | Ryzen 9 9950X3D2 | RTX 5090 | 64 GB DDR5-6000, 2 | 9100 PRO 1 TB | X870E | 1200 W Platinum |
| + | Threadripper | TR PRO 9985WX | RTX 5090 | 256 GB DDR5-6400, 8 | 9100 PRO 1 TB | WRX90 | 1600 W Platinum |

(15 de PC comum + 1 Threadripper. A "Topo" fica perto de 9.200, não
10.000: a temperatura de referência é 5.000 e a fonte não está na folga ideal. O 10.000 é o teto teórico.)
- Cada build mostra no detalhe a nota de cada peça com o selo da métrica que usou, e a frase "Notas calculadas da base
  de peças (versão AAAA-MM-DD)".
- `faixa` sai da nota: < 4.000 entrada · < 6.000 médio · < 7.500 alto · < 9.000 entusiasta · resto topo; a
  Threadripper é `'acima'` e mostra "+10.000".

## 5. Telas
Regra geral: o modo real e o modo "Dados de exemplo" usam **as mesmas funções**. O exemplo só troca as rodadas (e as
peças, `specsExemplo`); notas, builds, médias e placar saem das contas em ambos. Some de `src/data/exemplo.ts`:
`notasPorRodada`, `notas()`, `ID_RODADA_ATUAL`, `testesFaltando`, `modelosSeuPc`, `DefBuild`/`montar`/`buildsExemplo`,
`FAIXAS_FPS`/`jogosFps`/`fatorFps`, `PecaBase`/`basePecas`. Ficam as rodadas, as specs e a série sintética do Comparar.
- **Selos** (componente `SeloNota`, mesmo estilo do `.selo` atual, texto curto): "fonte única", "estimativa", "pela
  base", "referência". Cada um com `title` explicando ("Valor de uma fonte só", "Menos de 3 fontes: estimativa",
  "Esta rodada não mediu; usei a média pública do modelo", "A build não tem medição de temperatura"). O selo EXEMPLO
  continua onde a rodada é de exemplo.
- **Nota:** a mesma tela nos dois modos. Rodada escolhida (padrão: a última); odômetro com a geral ("de 10.000", ou
  "+10.000"); por peça: rótulo, modelo do perfil da rodada, barra, número, "peso N%", selo, explicação, os `detalhes` e,
  em CPU/GPU/disco, a linha da média (2.8). Painel "Como a nota é calculada": os pesos (sem "provisórios"), a escala
  pela raiz em uma frase, e as tabelas de RAM, placa e fonte. Aviso de nota incompleta.
- **Ranking/Placar:** as 15 builds da seção 4 e o "Seu PC" (nota da última rodada). Caption: "Placar: 15 builds
  montadas com a base de peças e o seu PC." A linha do Threadripper mostra "+10.000". "Posição N de 17" (15 builds, a Threadripper e o seu PC).
  `VariacaoRodada1` compara a última rodada com a primeira (ids reais, não 'r1'/'r2'). Sem rodada: o estado vazio
  atual, com texto novo: "Faça uma rodada para o seu PC entrar no placar."
- **Rodadas e Comparar:** "Nota geral" e as barras por peça (`BarrasRodadas`, eixo até 10.000, valores acima passam do
  fim com "+") agora reais. `serieBarras` e `linhas.ts` recebem a nota calculada.
- **Gráfico do Ranking:** "Evolução da nota" real.
- **Meu PC:** embaixo de cada peça com teste, a linha da média da **última rodada** (some sem rodada ou fora da
  base); a placa mostra o chipset (Select com a lista da 2.5 quando não for achado); a RAM aceita DDR5; a "Trocar peça"
  busca na base real (CPU, GPU, disco; placa por chipset; RAM e fonte digitadas como hoje). "Fora da base" usa
  `baseId` ausente, não o nome exato.
- **BuscaPeca:** lista da base real; "Similares" ordenados pela métrica principal (CPU: multi; GPU: FurMark; disco:
  4K leitura); texto "N peças na base (versão AAAA-MM-DD)."
- **FPS estimado:** some a tabela estimada (nos dois modos). Fica o painel "Jogos medidos" e um estado vazio honesto:
  "A estimativa de FPS por jogo chega numa próxima versão: ela precisa de uma pesquisa de FPS por jogo e por placa,
  que ainda não foi feita." Some o texto `NotaFps`.
- **Nova rodada:** o botão final é "Salvar rodada" nos dois modos (no exemplo ele só leva à aba Nota, como hoje, mas
  com o texto "Ver a nota"); "testes da nota feitos" e "Sua nota será afetada" seguem, agora verdadeiros.
- **Textos que somem:** `NotaAindaNaoExiste` (trocar pelo estado vazio sem rodada: "A nota sai da sua primeira
  rodada."), "Pesos provisórios…", "base de exemplo", "15 builds de exemplo", os comentários "até a 0.9.0".

## Testes (Vitest)
- Gerador: rodar sobre uma mini pasta de fixtures (`scripts/fixtures/pesquisa-mini/`) e conferir selos, nomes,
  apelidos, âncoras, ordem determinística e o erro de âncora faltando. E um teste que o `base.json` versionado passa no
  `ehBase` e tem as âncoras esperadas (869, 17182, 30172,5, 9100 PRO).
- Casamento: nomes reais do Windows (`"AMD Ryzen 7 5700X 8-Core Processor"`, `"AMD Ryzen 7 5700X3D 8-Core Processor"`,
  `"NVIDIA GeForce RTX 4060 Ti"` com 8 e 16 GB, `"AMD Radeon RX 9060 XT"` 16 GB, `"AMD Radeon(TM) Graphics"` com o CPU
  5600G, `"KINGSTON SNV3S1000G"`, device `"10DE:2504"`), e que "Classe …" nunca casa.
- Cada regra da seção 2 com números à mão (incluindo: raiz, teto por métrica do disco, sem teto na CPU/GPU, mínimo 1,
  temperatura em 0/5/10/20 °C de folga, RAM 1 pente, folga da fonte em 0,5/0,7/0,9/1,1, chipset desconhecido, pesos
  reescalados com `'sem-dado'`).
- `compararComMedia` nas 4 faixas e nos limites (±3%, −10%).
- Builds: todo id existe; ordem crescente na lista; a Threadripper passa de 10.000; a "Topo" fica entre 9.000 e 10.000.
- Rodada com `pecas` (validação, cópia, rodada antiga sem o campo).
- Os testes presos ao exemplo (`pecas.test.ts`, `nota.test.ts`, `linhas.test.ts`, `mudancas.test.ts`) são reescritos
  para a base real.

## O que quem coda NÃO faz
- Não edita `docs/pesquisa-base/` (exceto rodar o gerador, que só lê) nem inventa número que falte na base ou nos
  complementos.
- Não roda `npm start`, `package` nem `make`; não abre navegador nem tira print; não commita; não mexe em
  `CHANGELOG.md`, na versão do `package.json` nem em `_spec/`.
- Fecha com typecheck, lint, test e build passando.

---

# v0.9.1: tela da bateria limpa, prints reais, "entre iguais" e FurMark pelo app (2026-12-08, PC de casa)
Decisões do usuário (2026-12-08):
- **Do PR #2 do Gabriel (bielxdh3) entram só duas ideias**, reescritas sobre a 0.9.0: o **"entre iguais"** e o
  **FurMark rodando pelo app**. Blender, download de programas e telemetria ficam fora. Os commits levam
  `Co-Authored-By: GabrielM <bielxdh3@gmail.com>`.
- **Prints reais no lugar dos desenhos** dos tutoriais (HWiNFO, CPU-Z, FurMark 2, CrystalDiskMark), tirados no PC do
  usuário em 2026-12-08, já em `src/assets/tutoriais/*.webp`. O Cyberpunk fica com o desenho (é opcional).
- **Tela da bateria: opção B, "só o próximo aberto"** (escolhida no artifact
  https://claude.ai/artifact/X569Kna6K37QMs4ZhiEKv1): o teste da vez abre com o passo a passo e o print; o feito vira
  uma linha com o número lido; os outros ficam fechados, com "Ver como".

Continua igual: nota, base, builds e tudo da 0.9.0.

## 1. Tela da bateria (Nova rodada, passo 2)
- Ordem: HWiNFO → CPU-Z → FurMark 2 → CrystalDiskMark (a de `BATERIA`).
- **Teste da vez** = o primeiro item pendente na ordem, com uma exceção: o HWiNFO conta como "em andamento" (não é o da
  vez) depois de "Marcar início da bateria"; quando os outros três estiverem feitos, a vez volta pro HWiNFO (parar o log
  e soltar o CSV). Função pura `testeDaVez(estados, inicioMarcado): IdBateria | null` em `screens/NovaRodada/`, com teste.
- **Item da vez:** borda `--brand`, etiqueta "agora", o "Como pegar…" aberto (passos + print) e a área de soltar.
- **Item feito:** uma linha só: nome, etiqueta "feito" (cor `--ok`) e o resumo do que foi lido (CPU-Z "single 559,6 ·
  multi 6.049,1"; FurMark "11.915 pontos"; CrystalDiskMark "5.786 / 5.207 MB/s · 4K 50,4 / 49,5"; HWiNFO "log de N min ·
  N trechos"), mais "Editar números" e "Trocar arquivo" como links pequenos. Avisos do item continuam visíveis.
- **Item pendente fora da vez:** linha com nome, descrição curta, etiqueta "próximo" (o seguinte) ou "pendente", a área
  de soltar (quem já sabe só solta) e "Ver como ›", que abre o mesmo bloco do item da vez.
- O `abertoSozinho` atual (abrir todos depois da procura do app) **sai**; abre só o da vez. Abrir/fechar à mão continua
  valendo e não fecha sozinho enquanto a pessoa lê. Movimento curto (altura e opacidade), instantâneo com movimento
  reduzido. Sem rolagem lateral de 960 a 1920 px.
- Jogos (passo 3) e Preparar a bateria mantêm o comportamento de hoje, só trocam desenho por print.

## 2. Prints reais (`src/tutoriais/`)
- Componente `PrintJanela({ imagem, alt, alvos })`: a imagem (`<img>` com `width`/`height` reais e `loading="lazy"`)
  e os alvos numerados por cima em `%` da imagem, no estilo do `Alvo` atual. Legenda pequena: "Print real, números de
  exemplo." O `Desenho` passa a escolher print para hwinfo, cpuz, furmark e crystaldiskmark, e desenho só para cyberpunk.
- Posição dos alvos (`left%`, `top%`):

| Imagem | Tamanho | Alvo → posição |
|---|---|---|
| `hwinfo.webp` | 564×346 (só a parte de baixo da janela) | `log` → 79, 94 |
| `cpuz-bench.webp` | 417×425 | `aba` → 67, 14 · `bench` → 17, 63 · `numeros` → 60, 40 · `stress` → 42, 63 · `versao` → 72, 89 |
| `furmark.webp` | 543×760 | `api` → 35, 10 · `preset` → 77, 17 |
| `cdm-resultado.webp` | 486×345 | `campos` → 54, 19 · `all` → 10, 23 |
| `cdm-menu.webp` | 486×345 | `salvar` → 14, 24 |

- O CrystalDiskMark mostra as duas imagens quando o passo cita salvar (`alvos.salvar` presente); senão só o resultado.
- Os números dos alvos continuam vindo de `passos.ts` (o mesmo `alvos` de hoje); conferir que cada texto de passo cita
  o número certo.
- `alt` descritivo em português (ex.: "CPU-Z na aba Bench, com Bench CPU, Stress CPU e os números de This Processor").
- Apagar o código de desenho dos 4 programas que viraram print (fica o do Cyberpunk e o que ele usa).

## 3. "Entre iguais" (placa de vídeo)
- **Dados:** `scripts/envios-furmark.mjs` lê os envios salvos da pesquisa (pasta passada por argumento; hoje em
  `C:/Users/alves/AppData/Local/Temp/claude/e1a984586be7f29f/1084024d-9e25-4308-b2f7-5819c06d2235/scratchpad/base-v2/snapshots/gpus/envios/`,
  9.026 páginas; o parser já existe em `.../base-v2/scripts/gpus/fundir.mjs`) e, para cada GPU dedicada de
  `gpus-nvidia.json`/`gpus-amd.json`, pega a pontuação de cada envio listado em `extras.idsEnvios`/`idsEnviosUsados`.
  Grava `docs/pesquisa-base/furmark-envios.json` = `{ "<id da GPU>": number[] }` (só pontuações, ordenadas) e confere
  que a mediana de cada lista bate com o `valor` da pesquisa (±0,5; se não bater, avisa e não grava aquela GPU).
- **Gerador:** `gerar-base.mjs` lê esse arquivo (se existir) e põe em cada GPU `quantis?: number[]` (21 valores, de 0%
  a 100% de 5 em 5) quando houver **30 ou mais** envios, e `amostra` = quantidade. O `base.json` continua abaixo de 300 kB.
- **Conta:** `percentilEntreIguais(valor, quantis): number` (0 a 100, interpolação linear entre quantis, preso nas
  pontas) em `src/domain/nota.ts` ou módulo próprio, com teste.
- **Tela:** embaixo da GPU na Nota e no Meu PC, depois da linha da média: "Melhor que 62% das GeForce RTX 3060 12 GB
  (300 resultados)". Sem quantis: "Poucos resultados desta placa para comparar." Fora da base: nada. Uma frase fixa no
  `title`: "Comparação com os envios públicos do FurMark 2 (1080p, OpenGL). Muita gente envia com overclock." Só GPU
  dedicada (iGPU não tem envios suficientes).

## 4. FurMark rodando pelo app (só desktop)
- `electron/benchs.ts` (novo, sem `import` de 'electron'): acha o FurMark 2 instalado só em caminhos fixos
  (`%ProgramFiles%\Geeks3D\FurMark2_x64\furmark.exe` e `FurMark2_x86`), sem download. Argumentos fixos (do PR #2):
  `['--demo','furmark-gl','--width','1920','--height','1080','--fullscreen','--max-time','60','--benchmark','--no-score-box']`.
  Tempo limite 3 min; "Cancelar" mata a árvore do processo (`taskkill /PID <pid> /T /F`). O FurMark sai com código 1
  mesmo num teste completo: vale como concluído se saiu sozinho e o `_scores.csv` (na pasta do executável) ganhou uma
  linha nova (`furmarkConcluiu` do PR #2).
- IPC `benchmaxxing:bench:furmarkStatus` (instalado? caminho) e `benchmaxxing:bench:rodarFurmark` / `cancelarFurmark`,
  com a checagem de remetente de sempre. O renderer só manda o comando; caminho e argumentos saem do main. Ponte
  `window.benchmaxxing` ganha os 3 métodos; navegador não tem (botão não aparece).
- **Tela (item FurMark):** botão "Rodar pelo app" ao lado da área de soltar, só no desktop e com o FurMark achado.
  Antes de rodar, um diálogo: "O FurMark vai abrir em tela cheia por 60 s e esquentar a placa de vídeo. Deixe o PC
  parado até ele fechar." [Rodar] [Cancelar]. Durante: "Rodando o FurMark… (até 60 s)" com "Cancelar". No fim, o app lê
  o `_scores.csv` com o importador que já existe (mesmos avisos) e marca o item como importado. Falha: mensagem simples
  ("O FurMark fechou sem gravar a pontuação. Rode de novo ou solte o arquivo.").
- Sem FurMark achado: no lugar do botão, nada (o tutorial já ensina a baixar).

## Testes (Vitest)
`testeDaVez` (ordem, HWiNFO em andamento, volta pro HWiNFO no fim, tudo feito → null); resumo do item feito por teste;
`PrintJanela` não precisa de teste de tela, mas os alvos de cada programa existem nas posições da tabela (teste de dado);
`envios-furmark` em fixture pequena; quantis no gerador (≥30 sim, <30 não); `percentilEntreIguais` (pontas, meio,
interpolação); benchs: argumentos fixos, caminho só da lista, `furmarkConcluiu`, comando de cancelar.

## O que quem coda NÃO faz
Igual à 0.9.0 (não commita, não roda start/package/make, não abre navegador, não mexe em CHANGELOG, versão, `_spec/`,
nem edita os JSONs da pesquisa além de gerar `furmark-envios.json` pelo script). Fecha com typecheck, lint, test e build.

## 5. Plano de energia e driver da GPU lidos do PC (pedido do usuário, 2026-12-08)
- Só desktop. Canal novo `benchmaxxing:pc:lerCondicoes` (checagem de remetente) que roda, a cada chamada, sem admin e
  com tempo limite de 10 s:
  - plano: `powercfg /getactivescheme` → o nome entre parênteses (ex.: "Desempenho Máximo"; o Windows devolve no idioma
    dele, guardar como veio);
  - driver: a versão do pacote do fabricante na lista de programas instalados (chaves `Uninstall` de HKLM, 64 e 32 bits):
    `DisplayName` "AMD Software" → "AMD Software 26.11.2"; "NVIDIA Graphics Driver" → "NVIDIA 566.14"; Intel "Intel®
    Graphics Driver" → "Intel 32.0.101.xxxx". Escolher o da GPU que está no perfil (fabricante pelo nome). Sem pacote
    achado: `DriverVersion` do `Win32_VideoController` da GPU do perfil, com o texto "driver 32.0.32029.2010".
  - Devolve `{ planoEnergia: string | null; driverGpu: string | null }`; qualquer falha vira `null` (nunca erro na tela).
- Nova rodada, passo 1: ao abrir, chama uma vez e **preenche** os campos de plano de energia e driver que a pessoa não
  digitou nesta rodada (o valor que veio da rodada anterior é trocado pelo de hoje; o digitado nunca é sobrescrito). Ao lado de cada um, a dica pequena "lido do Windows". O checklist que
  compara com a rodada anterior passa a usar esses valores (marca sozinho quando é igual; quando muda, o item fica desmarcado com " · hoje: X" na cor `--aviso`;
  driver lido do Windows × pacote do fabricante não se comparam, a pessoa confere à mão). Botão pequeno "Ler de novo" junto do campo do driver.
- Navegador: igual a hoje (digitado).
- Testes: parsers puros (`planoDaSaida(texto)`, `driverDoRegistro(lista, nomeGpu)`, com saídas reais em pt-BR e en-US,
  AMD, NVIDIA, Intel e sem pacote) e o preenchimento que não sobrescreve.

---

# v0.10.0: temas e exportar resultados (2026-12-09, PC de casa)
Decisões do usuário (2026-12-08 e 2026-12-09):
- **Temas com o mesmo layout**, escolhidos no Meu PC. Cores: **Padrão** (o atual), **Claro** e **OCCT** (página
  https://claude.ai/artifact/B9R1yjByLCQc3mQxbdYUzh). Com arte: **Cerejeira, Mangá, Garagem e Natureza** ("Todos os 4",
  página https://claude.ai/artifact/TMcUrzHxjLt5a9cJDfW8Rz). Regra que veio da pesquisa (ferramentas de hardware de
  verdade): **painel sólido, nada de wallpaper nem vidro/blur**; a arte fica num lugar fixo (logo, ornamento de canto,
  textura bem apagada) e o resto é cor, fonte do título e moldura.
- **Todo tema tem logo própria e um efeito próprio no "maxx"** (pedido do usuário). As artes foram geradas no ChatGPT
  pelo usuário/agente e estão em `src/assets/temas/` (o mascote em preto e branco é provisório: troca pela versão do
  GPT quando o limite de imagens liberar, mesmo nome de arquivo).
- **Exportar** os resultados num arquivo: **PDF** com gráficos e descrições (pra pessoa, sempre claro, imprime bem) e
  **.md** (pra mandar a um agente de IA).

Continua igual: nota, base, bateria, tudo da 0.9.0 e da 0.9.1. (O FPS estimado, na época 0.9.2, saiu na 0.11.0.)

## Parte 1: temas
### 1.1 Tokens e escolha
- `src/styles/tokens.css`: um bloco `[data-tema='x']` por tema (`padrao`, `claro`, `occt`, `cerejeira`, `manga`,
  `garagem`, `natureza`), com os tokens que já existem e mais `--fonte-titulo` (só no título da tela, no wordmark e nos
  números grandes do tema) e `--textura` (opcional). Valores (fundo, painel, coluna, seleção, linha, texto, apagado,
  marca, texto sobre marca, marca clara, sua linha):

| Tema | bg | panel | chrome | sel | line | fg | muted | brand | brand-fg | brand-hi | eu-bg |
|---|---|---|---|---|---|---|---|---|---|---|---|
| padrao | atual | | | | | | | | | | |
| claro | #eceef0 | #ffffff | #e2e5e8 | #d6dade | #c9ced3 | #16181a | #50565d | #0b7f74 | #ffffff | #0b7369 | #d4efec |
| occt | #1c1c1e | #252528 | #2e2e31 | #3a3a3e | #3a3a3e | #f2f2f2 | #a3a3a8 | #ff6a1f | #1f0b00 | #ff8a4c | #3a2212 |
| cerejeira | #0e0b0d | #17131a | #120e11 | #2a2026 | #2e242a | #f6eef2 | #b3a3ac | #f29bb8 | #2a0a16 | #ffc2d4 | #3a1a27 |
| manga | #efebe2 | #ffffff | #111111 | #e6e1d6 | #111111 | #111111 | #4d4a44 | #111111 | #ffffff | #d7263d | #f4d6db |
| garagem | #0f1012 | #17191c | #121316 | #26292e | #2b2f35 | #f2f2f2 | #a7abb1 | #ff5a1f | #1f0900 | #ff8a55 | #3a1a0e |
| natureza | #0e1210 | #151b17 | #111613 | #223028 | #26322b | #eef3ec | #a7b3a5 | #9cc58a | #0f1d0a | #bfe0b0 | #22331f |

  `--line-controle`, `--ok`, `--aviso`, `--erro`, `--veu` e `--sombra-lista` são ajustados por tema para manter o
  contraste (texto ≥ 4,5:1 sobre `--bg` e `--panel`; controle ≥ 3:1). Cores das peças não mudam nos temas escuros, exceto `--peca-cpu`
  = `#f2c14e` no OCCT e na Garagem (o laranja da marca brigaria). Nos temas claros (Claro e Mangá) as peças usam a
  "paleta do papel" do PDF (`#c25510`, `#c8243c`, `#9a7400`, `#6a3fd4`, `#1a72c0`), para ficar ≥ 3:1 sobre o painel
  (ajuste da revisão; a marca do Claro também foi de `#0e8c80` para `#0b7f74` pelo contraste do botão). Manga e Claro são temas claros: `color-scheme: light`.
- `Perfil.tema?: IdTema` (padrão `'padrao'`), validado em `ehPerfil`/`migrarPerfil` e copiado em `limparPerfil`
  (electron/banco.ts). Aplicado em `<html data-tema>` assim que o perfil carrega (no navegador também).
- **Meu PC**, bloco novo "Tema": uma grade de cartões (miniatura com a logo do tema, o nome e a cor de marca), um por
  tema, com radio acessível. Troca na hora. Texto: "O layout é o mesmo; muda a cor, a logo e os detalhes."

### 1.2 Logo e efeito no "maxx"
- Padrão, Claro e OCCT continuam com `LogoAgua` (a água na cor `--brand`).
- Cerejeira, Mangá, Garagem e Natureza usam `LogoTema`: a imagem `logo-<tema>.webp` no lugar das lâminas e o nome
  "Bench**maxx**ing" em texto, com a fonte do tema e o efeito do tema no "maxx" (os mesmos keyframes da página v3):
  - Cerejeira: degradê de pétala no "maxx" e duas pétalas caindo de dentro das letras;
  - Mangá: "maxx" preenchido de retícula com contorno, um tranco de impacto e linhas de velocidade;
  - Garagem: listras de corrida dentro das letras e um brilho cromado passando;
  - Natureza: preenchimento verde em anéis e uma rama que cresce por baixo.
  Mesmos dois tamanhos do `LogoAgua` (coluna das abas e boas-vindas). O efeito toca **uma vez por montagem**; com
  movimento reduzido, quadro final parado. `aria-label="Benchmaxxing"` no conjunto.
- Cuidado já visto: `background-clip: text` dentro de `inline-flex` corta letras; o wordmark é `inline-block` com o
  "maxx" em `<span>` inline (`inline-block` só no Mangá e na Garagem, que precisam de transform).

### 1.3 Detalhes de cada tema com arte (sem mudar layout)
- **Cerejeira:** `galho.webp` no canto superior direito da área de conteúdo (`mix-blend-mode: screen`, 55% nas abas
  Ranking e Nota, 15% nas outras), carimbo "桜" (borda e texto `#c8323c`, girado −6°) ao lado da nota geral no Ranking
  e na Nota; título em Shippori Mincho B1; borda `--brand` só no painel em foco.
- **Mangá:** fundo com retícula de pontos (10%), coluna das abas preta com texto claro, aba ativa branca com fio
  vermelho, painéis com borda de 3 px preta, título em Dela Gothic One com microrrótulo em katakana (Ranking
  "ランキング", Nota "スコア", Nova rodada "ベンチ", Comparar "比較", FPS "フレーム", Meu PC "パーツ", Rodadas "記録"), botão
  primário em paralelogramo. No card da pontuação do Ranking: `mascote-manga.webp` espiando por cima da borda, balão
  "{posição}º lugar!", onomatopeia "ドン" atrás do número e linhas de velocidade; o card fica girado −1°.
- **Garagem:** coluna das abas em fibra de carbono (gradientes), painéis e botões com chanfro de 10 px no canto
  superior direito, barra de 3 px `--brand` antes dos títulos, `blueprint.webp` no canto inferior direito (16%), um
  friso `--brand` cortando o canto; títulos em Saira Semi Condensed itálico. No Ranking, a pontuação vira um
  **conta-giros** (arco de 240°, marcas de 0 a 10, faixa vermelha nos últimos 20%, ponteiro amarelo, valor em Share Tech
  Mono; "+10.000" passa do fim).
- **Natureza:** `curvas.webp` cobrindo o fundo da área de conteúdo (35%), `samambaia.webp` no canto inferior direito
  (28%), selo circular antes dos títulos, títulos em Fraunces, microtexto em IBM Plex Mono "alt. {nota} m" sob a nota.
- As imagens ficam atrás de espaço vazio (z-index abaixo dos painéis, `pointer-events: none`), nunca atrás de texto
  sem painel. Sem rolagem lateral de 960 a 1920 px em nenhum tema.
- Fontes novas pelo `@fontsource` (OFL; offline, como a Barlow): shippori-mincho-b1, dela-gothic-one,
  saira-semi-condensed (itálico 700/800), share-tech-mono, fraunces, ibm-plex-mono. `THIRD_PARTY_NOTICES.md` ganha as
  fontes e a linha "Artes dos temas geradas com o ChatGPT para o Benchmaxxing".

## Parte 2: exportar
- Aba **Nota**, ao lado do seletor de rodada: botão "Exportar" com duas opções: "Relatório em PDF" e "Arquivo .md para
  IA". Exporta a rodada escolhida (e a lista de todas as rodadas como histórico).
- `src/domain/relatorio.ts` (funções puras): `montarRelatorio(rodada, nota, rodadas, notas, specs, base)` →
  objeto com PC, nota geral, posição no placar, peças (nota, medido, média, entre iguais, selos), temperatura, mudanças,
  condições e histórico; `relatorioEmMarkdown(rel): string`. **Nunca** inclui nome de usuário do Windows, caminhos de
  pasta nem números de série. Modelo do .md: o da página das opções (título com a data, linha do PC, nota geral e
  posição, tabela de peças, rodadas com nota e o que mudou) e uma linha final "Gerado pelo Benchmaxxing vX.Y.Z com a base
  de peças de AAAA-MM-DD".
- **PDF, sempre claro** (independe do tema): componente `RelatorioPdf` que desenha uma página A4 (margens de 14 mm):
  cabeçalho, nota geral grande e posição, tabela de peças com barras na cor de cada peça, dois gráficos (evolução da
  nota e temperatura de pico da CPU, com os componentes de gráfico que já existem), um parágrafo do que mudou e o rodapé
  com a versão da base. Gera em até 2 páginas.
  - Desktop: canal `benchmaxxing:exportar:pdf` (checagem de remetente): o main abre uma janela oculta com o app em modo
    relatório (`?relatorio=<id da rodada>`), espera o sinal "pronto" do renderer, chama `webContents.printToPDF({
    pageSize: 'A4', printBackground: true })` e abre o `dialog.showSaveDialog` com nome sugerido
    `benchmaxxing-AAAA-MM-DD.pdf`. O renderer nunca manda caminho.
  - `benchmaxxing:exportar:md`: recebe o texto (até 256 kB), abre o `showSaveDialog` (`.md`) e grava em UTF-8.
  - Navegador: o .md baixa por `Blob` + link; o PDF abre o relatório numa janela nova com CSS de impressão e chama
    `print()` ("Salvar como PDF" do navegador).
- Com "Dados de exemplo" ligado, exporta o exemplo com a marca "EXEMPLO" no cabeçalho.

## Testes (Vitest)
Tokens: cada tema existe em `tokens.css` com todos os tokens obrigatórios, e o contraste texto/fundo, apagado/painel e
controle/painel passa (parser simples do CSS + cálculo WCAG); `Perfil.tema` (validação, migração, banco); relatório
(montagem, markdown com e sem rodada incompleta, sem dados pessoais, selos); canais de exportação (extensão, tamanho,
sem caminho vindo do renderer); `LogoTema` escolhe a logo certa por tema.

## O que quem coda NÃO faz
Igual às anteriores (não commita, não roda start/package/make, não abre navegador, não mexe em CHANGELOG, versão nem
`_spec/`). Não gera nem baixa imagem nova: usa só as de `src/assets/temas/`. Fecha com typecheck, lint, test e build.

## Acréscimos depois do teste do usuário (2026-12-09)
- **Aba Configurações** (pedido do usuário: "os temas deixa em uma aba 'configurações'"): o bloco "Tema" saiu do Meu PC
  e virou a aba nova `configuracoes`, a última da coluna (`Configuracoes.tsx`, que usa o `EscolhaTema` com o CSS
  próprio em `EscolhaTema.css`). No Mangá, microrrótulo "オプション".
- **Logo do Mangá na coluna preta:** fica numa plaquinha branca (ícone em cima, nome embaixo); nesse tamanho o "maxx"
  é vermelho chapado e parado, sem retícula, tranco nem linhas de velocidade (borravam). O efeito continua na logo grande.
- **Mascote do Mangá em todas as abas**, uma pose por aba (`mascote-manga.webp` no Ranking e
  `mascote-manga-<aba>.webp` nas outras, pelo CSS). O preto e branco provisório saiu. Poses geradas no ChatGPT
  (Ranking, Nota, Nova rodada, Meu PC: espiando por cima do primeiro card) e no Magnific (Comparar: deitada em cima do
  card; FPS: sentada na borda com as pernas na frente do card, que guarda 150 px à direita; Rodadas: pendurada no botão
  "Nova rodada"; Configurações: sentada de costas em cima do card do tema). Sempre `pointer-events: none`.

---

# v0.11.0: FPS estimado por jogo (2026-12-09, PC de casa)
Decisões do usuário:
- Método aprovado em 2026-12-09 ("Gostei desse método âncora x índice"): **FPS = peso do jogo (âncora, por bancada) ×
  força da placa (índice relativo)**, faixa de ±22%, número publicado vence a estimativa, o Cyberpunk medido pelo usuário
  vira segunda estimativa, sem estimativa para vídeo integrado nem Minecraft.
- Numeração: era 0.9.2; o usuário pediu "deixa como 0.11" (a 0.10.0 já saiu). Blender 0.12.0, acabamento 0.13.0, IA 0.14.0.
- Tela: **opção B** do canvas https://claude.ai/artifact/1bBJsf75nQ7XaRMjwUh3u7 ("Só o B"): tabela jogo × resolução,
  e um painel ao lado que explica o número escolhido. Os "Casos especiais" do mesmo canvas valem.
- Decisões do agente apresentadas ao usuário junto com o canvas, sem objeção: índice interno para as placas que a Tom's
  não cobre; teto do processador só no CS2 e no PUBG em 1080p e 1440p; o Cyberpunk medido só entra na conta se o
  arquivo disser preset Alto (High) sem ray tracing; publicado vence, com aviso quando o preset da fonte é outro.

Pesquisa: `docs/pesquisa-fps/verificado/` (7 jogos, 1.296 fontes, `sintese.md`, `indice_toms.json`). Continua igual
tudo da 0.10.0.

## Parte 1: dados (gerados, no git)
- `scripts/gerar-fps.mjs` (Node puro, sem dependência, determinístico, como o `gerar-base.mjs`; `npm run fps`; o CI não
  roda). Lê `docs/pesquisa-fps/verificado/<jogo>.verificado.json`, `indice_toms.json` e `src/data/base/base.json`;
  grava `src/data/fps/fps.json` (teto de 400 kB, testado). `scripts/gerar-fps.d.mts` tipa o que o teste importa.
- Jogos: o arquivo da pesquisa → o id do app (`idDoJogo` dos `JOGOS_CONHECIDOS`): `cs2` → `counter-strike-2`, `pubg` →
  `pubg-battlegrounds`, `warzone` → `call-of-duty-warzone`; `cyberpunk-2077`, `death-stranding`, `fortnite` iguais.
  Minecraft entra só como "sem estimativa" (sem dado). Placas: o `placa` da pesquisa casa com `base.gpus[].nome` (as 83
  batem); as 4 integradas ficam de fora. `'4k'` vira `'4K'`.
- **Publicado** por jogo × placa × resolução: a mediana de `fontes[].fps` (= `fpsMedio`), o número de fontes, os sites
  distintos, `presetDiferente` (alguma fonte com preset diferente) e a lista de fontes (site, url, data, fps, preset da
  fonte), pro painel.
- **Bancada** = o artigo, pela URL normalizada (sem esquema, `www.`, `#`, `?`, e sem o final `/seite-N`, `/pageN.html`,
  `/N`, `/N.html`). Por jogo × resolução, uma bancada vale se tiver 3 ou mais placas com índice. Fica de fora a bancada
  da comunidade da ComputerBase (URL com `community`: não é a bancada editorial e repete placas). O **peso** da bancada
  é `exp(mediana(ln fps − ln índice))` nas placas dela.
- **Índice** por placa × resolução: o da Tom's (`indice_toms.json`, 44 placas, a média geométrica de 11 jogos). Para as
  outras, um **índice interno** tirado da própria pesquisa: o ajuste de dois fatores `ln fps = a[jogo, bancada] + b[placa]`
  por resolução (mínimos quadrados alternados, como o `fit()` do `valida.py`, só placas dedicadas, sem Minecraft),
  posto na escala da Tom's pela mediana da diferença nas placas que têm os dois. Placa da Tom's que ficar a mais de 35%
  do índice interno (as suspeitas: RX 7600 XT em 1080p, RX 6600 e RX 6650 XT em 1440p) usa o interno, marcado. Cada
  valor guarda a origem (`toms` | `interno`). Placa sem nenhum dos dois fica sem índice (sem estimativa).
  **Ajuste da revisão da release (2026-12-10):** em 4K, do lado de baixo, o limite é 15% (interno mais de 15% acima da
  Tom's, interno ÷ Tom's > 1,15 → usa o interno; com 1,2 sobrava a RX 6650 XT abaixo da RX 6600 XT, e o usuário
  escolheu 1,15). A lista de jogos de 4K da Tom's estoura os 8 GB de VRAM, e com 35% a troca pegava só
  parte das placas de 8 GB: a RTX 5060 Ti 8 GB saía abaixo da RTX 5060. Em 1080p e 1440p nada muda.
- **Teto do processador**: só `counter-strike-2` e `pubg-battlegrounds`, em 1080p e 1440p: o maior `fpsMedio` publicado
  do jogo naquela resolução.
- **Validação**: o gerador tira cada número publicado, estima sem ele (as bancadas sem aquela placa) e guarda por
  resolução o erro mediano, o p80 e a fração dentro de ±22%. O painel mostra isso ("acertou X% dos casos"), não um
  número fixo.
- Também no json: `versao` (`2026-12-09`), os jogos (id, nome, preset, ressalva) e a placa de referência (RTX 3060 12 GB).
  Ressalvas: Fortnite "quase tudo testado no Alto, mais leve que o Épico"; Warzone "testes do Warzone 2.0 (2022–2023)";
  Cyberpunk "mistura o patch 1.x com o 2.x"; CS2 "mistura duas cenas de teste: a da TechPowerUp dá de 30% a 60% mais
  FPS que a da ComputerBase" (acréscimo da revisão da release: por isso o publicado de uma placa mais fraca pode
  sair acima do de uma mais forte; o número continua sendo a mediana das fontes).

## Parte 2: a conta (`src/domain/fps.ts`, funções puras)
- Substitui o `fps.ts` antigo (`estimarFaixas`, `JogoFps`) e o `FpsFaixa` de `tipos.ts`, que ninguém usa.
- `src/domain/fpsDados.ts` carrega o json com checagem de forma (como o `base.ts`: lança "rode npm run fps").
- `estimarFps(jogoId, resolucao, entrada, dados = DADOS_FPS)`, com `entrada = { gpu: PecaBaseGpu | PecaBaseIgpu | null,
  semPlacaDeVideo, cpuSingle?: number, cyberpunk?: { fps, resolucao, gpuId } }`. Resultado, um destes:
  - `publicado`: fps, fontes, sites, presetDiferente, lista de fontes.
  - `estimativa`: fps, min = fps ÷ 1,22, max = fps × 1,22, índice (valor e origem), as bancadas usadas (site, data,
    placas, peso), o peso final (mediana ponderada pelo número de placas de cada bancada), a segunda estimativa (se
    usada), `limitadoPeloTeto` (se o teto cortou).
  - `sem`, com o motivo: `video-integrado`, `placa-fora-da-base`, `jogo-sem-pesquisa` (jogo que o usuário adicionou),
    `minecraft`, `placa-sem-indice`, `sem-bancada`.
- Publicado vence: se existe número publicado, ele é o resultado (com a lista e o aviso de preset).
- Segunda estimativa (só em `estimativa`): se o usuário mediu o Cyberpunk na mesma resolução, na mesma placa (id da
  base) e o arquivo disse preset Alto/High sem ray tracing, `segunda = cyberpunk do usuário × mediana(fps do jogo ÷ fps
  do Cyberpunk)` nas placas que têm os dois publicados (pelo menos 3). O resultado é a média geométrica das duas.
- Teto: nos jogos com teto, a estimativa não passa dele (`limitadoPeloTeto`).
- "Seu processador pode segurar o FPS aqui": nos jogos com teto, em 1080p e 1440p, quando o CPU-Z single do processador
  (da base, ou o medido na última rodada) for menor que 560. Vale para publicado e estimativa.
- Arredondamento pra mostrar: abaixo de 20, uma casa; de 20 a 99, inteiro; de 100 pra cima, múltiplo de 5 nas faixas e
  inteiro no publicado.
- `conferirMedido(resultado, medidoFps)`: "dentro do esperado" (dentro da faixa, ou a ±22% do publicado), "acima" ou
  "abaixo". Abaixo traz a dica "confira o preset, o ray tracing e o driver".

## Parte 3: o Cyberpunk guarda o preset e o ray tracing do arquivo
- `MedicaoJogo` ganha `presetDoArquivo?: string` e `rayTracing?: boolean` (opcionais: rodadas velhas continuam válidas).
  `ehMedicao` aceita, `limparRodada` copia, `montarRodada` grava; o banco (Electron) guarda e devolve.
- `importarCyberpunk` passa o `presetName` e o `rayTracingEnabled` do `summary.json` (o `DetalhesCyberpunk` já lê;
  hoje se perde). Sem `summary.json` (só `frames.csv`), ficam sem valor.
- Na Nova rodada, ao importar um Cyberpunk com ray tracing ou preset que não seja High: aviso "O teste foi com ray
  tracing (ou preset {x}): ele conta como medido, mas não entra na estimativa dos outros jogos."
- Só conta como segunda estimativa a medição importada com `rayTracing === false` e `presetDoArquivo` High/Alto.

## Parte 4: a tela (aba FPS estimado, opção B)
- Cabeçalho: "FPS estimado" e a linha "{placa} · {processador}. Clique num número para ver de onde ele veio."
  (com "Dados de exemplo", o PC de exemplo; painel com o selo EXEMPLO).
- Painel "Por jogo": legenda (bolinha cheia verde-água = publicado por review; anel âmbar = estimativa calculada ±22%),
  e a tabela: uma linha por jogo (os 7 da pesquisa, na ordem dos `JOGOS_CONHECIDOS`, mais os jogos que o usuário
  adicionou, com "—"), colunas 1080p, 1440p, 4K e "Você mediu" (a última medição daquele jogo, com a resolução se for
  outra). A coluna da resolução mais usada nos jogos acompanhados (padrão 1080p) fica em destaque. Cada célula é um
  botão (teclado e leitor de tela: "Death Stranding, 1080p, estimativa de 160 a 235 FPS").
- Painel ao lado (340 px; embaixo da tabela abaixo de ~1100 px): o número escolhido (começa na primeira estimativa da
  resolução em destaque). Conforme o tipo:
  - publicado: "Mediana de N fontes", a lista (site, data, FPS, preset da fonte; aviso quando o preset é outro), cada
    uma com link pro artigo;
  - estimativa: força da placa (índice e origem, com a RTX 3060 12 GB de referência), peso do jogo (as bancadas: site,
    data, placas, peso), a conta, a faixa, a segunda estimativa se usada, o teto se cortou, e a validação ("na
    validação, a faixa acertou X% dos casos");
  - sem: o motivo e o que fazer (os textos do canvas "Casos especiais").
  - A ressalva do jogo (Fortnite, Warzone, Cyberpunk, CS2) e o aviso do processador, quando valem.
- Linha final: "Os reviews usam processador topo de linha: em 1080p o seu PC pode ficar abaixo."
- Links das fontes: no navegador, `<a target="_blank" rel="noopener noreferrer">`; no desktop, um canal novo
  `benchmaxxing:abrir:fonteFps` (checagem de remetente) que só abre https de um domínio da lista fixa em
  `src/domain/fontesFps.ts` (o gerador falha se uma fonte estiver fora dela).
- Some o painel "Jogos medidos" (vira a coluna "Você mediu") e o texto "chega numa próxima versão".
- Dados de exemplo: as medições de exemplo do Cyberpunk e do CS2 passam a ficar perto do publicado da RX 9060 XT 16 GB
  (Cyberpunk 1080p Alto por volta de 110; CS2 1080p Muito alto por volta de 220), ajustando os testes que fixam esses
  números.

## Testes (Vitest)
Gerador (o json gerado é o que o gerador escreve hoje, pulado sem a pasta da pesquisa; tamanho; chaves normalizadas;
domínios das fontes na lista); `fpsDados` (forma); `estimarFps` (publicado vence, estimativa com mediana ponderada,
segunda estimativa só com High sem RT e a mesma placa, teto só no CS2/PUBG, vídeo integrado, placa fora da base, placa
sem índice, Minecraft, jogo adicionado, arredondamento); `conferirMedido`; `MedicaoJogo` com os campos novos (rodada,
banco, importar); o canal `abrir:fonteFps` recusa fora da lista.

## O que quem coda NÃO faz
Não commita, não roda start/package/make, não abre navegador, não mexe em CHANGELOG, versão nem `_spec/`. Fecha com
typecheck, lint, test e build.

## Acréscimo (2026-12-09): transição entre temas
Pedido do usuário: "Adiciona uma transição entre os temas". Escolha entre 3 estilos na demo
https://claude.ai/artifact/393sPrDGh6yd4iGBwqv3WH: **"C, cada tema a sua"**. Entra junto na 0.11.0.
- Só na troca feita pelo usuário (os cartões da aba Configurações). Na abertura do app, quando o perfil chega e o
  tema muda, **não** há transição.
- View Transitions API na raiz: `document.startViewTransition(() => flushSync(() => atualizarPerfil(...)))`, pro
  `data-tema` e o que o React troca (logo, detalhes) entrarem na mesma foto. Sem a API (navegador antigo) ou com
  `prefers-reduced-motion: reduce`: troca na hora, sem animação.
- O tipo vem do tema de **destino**, declarado em `src/domain/temas.ts` (tema novo declara o seu):

| Tema | Transição | Tempo |
|---|---|---|
| Padrão, Claro, OCCT | círculo que abre a partir do cartão clicado (pelo teclado: do centro do cartão) | 520 ms |
| Cerejeira | varredura diagonal suave (máscara em degradê, 115°) | 900 ms |
| Mangá | retícula de pontos que cresce em quadros secos (`steps(5)`) | 480 ms |
| Garagem | corte diagonal rápido, da esquerda pra direita | 340 ms |
| Natureza | elipse que brota de baixo pra cima | 700 ms |

- O tema antigo fica parado embaixo (sem fade); o novo entra por cima com a máscara ou o recorte. O tipo vai em
  `<html data-transicao="...">` só durante a transição (sai no `finished`, inclusive quando outra troca a
  interrompe); a origem do círculo vai em variáveis CSS (`--transicao-x`, `--transicao-y`, `--transicao-raio`).
- CSS em `src/styles/transicao.css` (os `::view-transition-*` da raiz e os keyframes). Nada de
  `view-transition-name` em outros elementos.
- Funções puras testadas: o tipo por tema, o raio do círculo (alcança o canto mais distante) e a decisão de
  animar ou não (sem API, movimento reduzido, mesmo tema). Teste de CSS: cada tipo declarado em `temas.ts` tem a
  sua regra e o seu keyframe em `transicao.css`.
- **Da revisão (2026-12-10):** durante a transição a página não recebe o mouse; um clique nesse meio-tempo encerra
  a transição e vale pro que está embaixo do ponteiro. O segundo clique de um duplo clique é ignorado (ao entrar ou
  sair do Mangá a grade de temas muda de altura, e ele cairia no cartão da outra linha). O tema entra em
  `<html data-tema>` por `useInsertionEffect`, antes de a logo ler os tokens. A máscara da Cerejeira tem largura
  `max(300%, 250% + 72vh)`, pra cobrir janela estreita e alta.

---

# v0.12.0: bateria Blender, opcional (integração, 2026-12-10, PC de casa)
O detalhe dos módulos novos está em `_spec/v0.12.0-blender.md` (seções 0 a 13b, adiantadas no PC de trabalho; vale o
que está lá, inclusive as decisões do usuário da 13b: só o Blender 4.5.0, download só com autorização, ranking com
`builds-blender.json`, Windows primeiro e Linux com aviso). Esta seção é a integração (seção 12 de lá).

Decisões do usuário (2026-12-10, noite): canvas https://claude.ai/artifact/KB91tgho9n7YoeSh2qjxcs, **"B2"**:
- **B**: a bateria é escolhida **uma vez no perfil**, na aba Configurações (bloco "Bateria de testes"). A Nova rodada só
  lembra a escolha.
- **2**: o Blender roda numa **tela cheia** dentro do app, no estilo de programa de benchmark.
- A leitura segue o artboard "Leitura": seletor Clássica | Blender no Ranking e na Nota; aviso no Comparar.

Conferência do launcher de verdade (seção 13 do spec do branch): `scripts/conferir-launcher-blender.mjs`, rodado pela
pessoa (os sites da Blender bloqueiam agentes de IA e todo comando do launcher fala com eles). **Pendente na hora
deste texto.** O que depende dela fica isolado: saber se o Blender 4.5.0 e as cenas já estão baixados (até lá,
"desconhecido") e as fixtures reais.

## Parte 1: dados
- `IdBench` ganha `'blender-cpu' | 'blender-gpu'` (os `BENCH_BLENDER` de `domain/blender/tipos.ts`). `IdBateria`
  continua sendo os testes da Clássica (os mapas por teste da Clássica não mudam); a Blender tem o seu tipo.
- `TesteTrecho` ganha `'blender-cpu' | 'blender-gpu'`. O leitor do HWiNFO tira o pico e a média da CPU e a potência
  da CPU do trecho `blender-cpu` (como faz com o `cpuz`) e a temperatura, o hotspot e a potência da GPU do
  `blender-gpu` (como faz com o `furmark`). `trechosDaBateriaBlender` passa a usar esses nomes.
- `Rodada.bateria?: TipoBateria` e `Perfil.bateria?: TipoBateria` (ausente = `'classica'`: rodadas e perfis antigos
  continuam valendo). Validação, migração e limpeza (`perfil.ts`, `rodada.ts`, `electron/banco.ts`).
- Resultado Blender na rodada: `bench` `blender-cpu`/`blender-gpu`, `valores` = `valoresDoResultado` (monster,
  junkshop, classroom e pontos), com o dispositivo, o backend e a versão do Blender guardados no resultado.
- `src/domain/blender/baseBlenderDados.ts`: importa `src/data/base/blender.json`, valida com `validarBaseBlender` e
  lança "rode npm run base:blender" se não valer (como o `base.ts`). `package.json`: `"base:blender"`.
- A nota de uma rodada escolhe pela bateria: Blender → `notaDaRodadaBlender`; senão a de sempre.
- Contrato da plataforma (interfaces em `src/platform/plataforma.ts`; métodos opcionais, só no desktop):
  `blenderStatus()`, `blenderBaixar(aoProgresso)`, `blenderDispositivos(nomeGpu)`, `blenderRodar(plano, aoProgresso)`,
  `blenderCancelar()` (formas na Parte 4).

## Parte 2: Configurações (escolha B)
- Bloco "Bateria de testes" acima do "Tema", como o artboard "B": dois cartões de rádio (Clássica e Blender) com o que
  cada uma roda, o tempo, a placa de vídeo aceita, a base e, na Blender, "na 1ª vez baixa 0,9 GB, só depois do seu
  sim" e o aviso das placas AMD. Fica no perfil (`atualizarPerfil`), como o tema.
- O cartão Blender fica desabilitado, com o motivo, quando `suporteGpuBlender` diz que a placa do perfil não roda no
  Blender 4.5 (RX 570 a 590, vídeo integrado, placa desconhecida): a Clássica continua.
- Trocar de bateria com rodadas salvas pede confirmação: "Rodadas de baterias diferentes não se comparam. O placar e o
  Comparar passam a usar a {nova}; as rodadas antigas ficam."
- No navegador o cartão Blender fica, com "Rodar o Blender é só no app de desktop; aqui você digita os resultados".

## Parte 3: Nova rodada com a Blender
- Passo 2: título "Bateria Blender" (na Clássica continua "Bateria") e o link "Trocar em Configurações".
- Itens: HWiNFO (igual), **Blender** (novo) e CrystalDiskMark (igual). CPU-Z e FurMark não aparecem. O "teste da vez"
  (`vez.ts`) e a tela "Preparar a bateria" (HWiNFO e CrystalDiskMark; o Blender o app baixa no item) seguem a bateria.
- Item Blender no desktop:
  1. `blenderStatus`. Falta o launcher (ou o resto é desconhecido): cartão de preparo com o texto de
     `estimativaPreparo` (tipo do disco = o 1º disco do perfil; espaço livre do status) e "Baixar agora (X GB)" /
     "Agora não". Baixando: barra com a etapa (launcher, Blender, cenas) e os bytes, e "Cancelar". Falhou: `textoDaFalha`.
  2. Pronto: o plano (Processador: modelo; Placa de vídeo: modelo e backend) com `blenderDispositivos`; placa não
     achada, driver antigo ou ambígua: o texto de `escolherDispositivoGpu` e "Rodar só o processador". "Rodar o
     Blender" abre a tela cheia.
  3. Feito: a linha com as amostras por minuto do processador e da placa, e "Rodar de novo".
- Item Blender no navegador ou com "Dados de exemplo": "Digitar resultado" com as amostras por minuto de cada cena no
  processador e na placa (6 campos; a pontuação é a soma, como `montarResultado`).
- Tela cheia (artboard "2"): por cima do app inteiro (não é outra janela). Rastreador das 6 cenas (Processador e
  Placa de vídeo), a cena atual grande, o dispositivo, o tempo, a barra, "cena N de 6 · faltam uns X min", e embaixo:
  o processador pronto (amostras por minuto e nota), a média do modelo no Open Data e o aviso do PC em 100%.
  "Cancelar" (e Esc, com confirmação). `role="dialog"`, `aria-modal`, foco preso, região viva pro progresso;
  movimento reduzido sem animação. Ao terminar fecha e o item vira feito (com os avisos de `montarResultado`).
  Cancelado: nada do Blender vale.
- As marcas de início e fim de cada alvo vão pras marcas da rodada; `trechosDaBateriaBlender` gera os trechos do HWiNFO.
- `montarRodada` grava a `bateria` do perfil e os resultados `blender-cpu`/`blender-gpu`.

## Parte 4: canais do desktop
Todos com `conferirRemetente`, uma execução por vez e a árvore do launcher morta ao fechar o app (como o FurMark):
- `benchmaxxing:blender:status` → `{ launcher: boolean; versaoLauncher: string | null; prontoParaRodar: boolean | null;
  espacoLivreBytes: number | null }` (`prontoParaRodar` = Blender 4.5.0 e cenas baixados; `null` até a conferência).
- `benchmaxxing:blender:baixar` → `baixarLauncher` (se falta) e `prepararBlender`; progresso pelo evento
  `benchmaxxing:blender:progresso` (`{ etapa: 'launcher' | 'blender' | 'cenas'; bytes?: number; total?: number }`);
  cancelável.
- `benchmaxxing:blender:dispositivos` (`nomeGpu`, texto curto) → a lista de `lerDispositivos` e a escolha de
  `escolherDispositivoGpu`.
- `benchmaxxing:blender:rodar` (`{ cpu: boolean; gpu: { tipo; nome } | null }`, o `nome` é o `nomeLauncher` da lista;
  `argsBenchmark` confere) → progresso pelo evento (`{ alvo; cena; indice; total; estado }`) e a resposta com cada cena
  lida no processo principal por `lerSaidaBlender` (a tela nunca recebe o stdout cru), as falhas, `cancelado`,
  `falhaGeral` e o início e o fim de cada alvo.
- `benchmaxxing:blender:cancelar`.

## Parte 5: leitura (artboard "Leitura")
- Nota: rodada Blender → `notaDaRodadaBlender`, com o selo "bateria Blender".
- Ranking: seletor Clássica | Blender (padrão: a bateria do perfil). Blender: `rankingBlender` e a nota do PC pela
  última rodada Blender (ou pela base, com o selo, sem rodada). Evolução da nota e "Rodada A × B" filtram pela bateria.
- Comparar: rodadas de baterias diferentes → `avisoBateriasDiferentes`; CPU e GPU mostram os números sem a %; disco,
  temperatura e jogos continuam com %.
- Rodadas: a etiqueta "Blender" na rodada Blender. Exportar (PDF e .md): a bateria no cabeçalho e a nota certa.
- "Dados de exemplo": continuam Clássica; com a Blender escolhida, o placar Blender usa o PC de exemplo pela base.

## Testes (Vitest)
Validação de rodada e perfil com `bateria` e os benches Blender (e os antigos sem eles); a nota pela bateria; HWiNFO
com os trechos `blender-*`; ranking e Comparar por bateria; os canais (remetente, trava, progresso, cancelar, nenhum
argumento com submit); a plataforma; as funções puras da tela cheia (cena atual, "faltam uns X min").

## O que quem coda NÃO faz
Igual às anteriores (sem commit, sem start/package/make, sem navegador, sem README, CHANGELOG, versão nem `_spec/`).
**Nenhum acesso a site da Blender** (robots.txt bloqueia agentes de IA): não baixar nem rodar o launcher.

## Estado da integração (2026-12-11, PC de casa)
- Integrada por workflow (base, depois desktop, telas e leitura em paralelo; 3 revisores, um cético por achado, um
  corretor): 9 achados confirmados e corrigidos (a medida da cena no evento de progresso, o cartão "Processador
  (pronto)" com amostras e nota, a rodada Blender sem nota de CPU ou GPU não sai "completa", o seu PC pela base fora
  do placar sem nota Blender, `dispositivos` sobrepostos esperando o mesmo pedido, "Rodar" esperando a lista nova, a
  barra sem medida no download do Blender e das cenas, o texto do navegador e o contraste do Mangá na tela cheia).
- Conferido no navegador com uma ponte falsa (só no console, nada no projeto): Configurações com a confirmação ao
  trocar, Preparar, Nova rodada (digitar e rodar), download, tela cheia (andamento, Esc com confirmação, cancelar
  mantendo o resultado anterior), Nota, Rodadas, Ranking com o seletor e Comparar entre baterias.
- Decisão: a **rodada** Blender sem nota de CPU ou GPU continua no placar com a nota reescalada, como na Clássica; só
  o **PC pela base** segue a regra das builds e fica fora. Sem rodada, o texto de "fora do placar" não fala de rodada.
- Falta, depois da conferência do launcher (seção 13 do `_spec/v0.12.0-blender.md`): `prontoParaRodar` de verdade,
  bytes no download do Blender e das cenas (hoje só o launcher tem), as fixtures reais, `TEMPO_LIMITE_CENA_MS`, o
  " (Display)" no `--device-name`, o cancelar sem `blender.exe` sobrando e a RX 9060 XT no HIP. Versão, badge e aviso
  do README só no lançamento.

## Artes por aba nos temas (2026-12-11, pedido do usuário durante a integração)
- Pedido: carros na Garagem, cerejeiras na Cerejeira, vinhas envolvendo os cards na Natureza, "não é pra deixar 1
  ícone só em todo app, vá fazendo ações diferentes"; e a garota do Mangá na tela cheia do Blender.
- Feito em `src/styles/decoracoes.css` (importado depois do `temas.css`): uma arte por aba (as âncoras do Mangá) e uma
  na tela cheia do Blender, por tema; teste em `src/styles/decoracoes.test.ts` (8 artes diferentes por tema, arquivos
  existem, nenhuma sobra, movimento reduzido). 27 artes geradas no Magnific (Nano Banana 3, 3 por folha 2k) e
  recortadas pela luminância (fundo preto → transparente), 480 px.
- O chanfro da Garagem é `clip-path` no `.painel`: nas âncoras o polígono ganha a faixa de cima (senão o carro some).
- Mangá no Blender: a pipoca em vídeo (Kling) foi recusada pelo usuário ("ficou bem ruim"). Ficou a pose deitada de
  barriga pra baixo jogando, em cima do card "Enquanto roda". Os 3 desenhos alternando também não serviram ("a perna só
  troca de lado", "não essa de 3 frames"): o pedido é animação "nos dois" (12 desenhos/s, como no Aranhaverso), com as
  pernas descendo e subindo. Ficou: vídeo do Kling 2.5 (começo = fim, pernas chutando, corpo parado), 60 quadros a 12/s,
  tudo que não é perna congelado no 1º quadro, num WebP animado de 0,7 MB a 83 ms por quadro; parada com movimento
  reduzido. O recorte dos quadros do vídeo engrossa o contorno do adesivo antes de tirar o fundo (as falhas do contorno
  deixavam o branco de fora vazar pra dentro dela).

# v0.12.1: o que a conferência do launcher mostrou (2026-12-12, PC de casa)
Teste pela interface (app de desenvolvimento): launcher baixado, Blender 4.5.0 e cenas em ~2 min, 2 dispositivos
achados, 6 de 6 cenas em 4 min 33 s (5700X + RX 9060 XT em HIP). Depois, `scripts/conferir-launcher-blender.mjs`
no launcher que o app baixou (`out/conferencia-blender/2026-12-12_113943/`, fora do git):
- `--version`: `benchmark-launcher-cli version 3.3.0`.
- `blender list` e `scenes --blender-version 4.5.0 list`: uma linha por item, `nome<TAB>bytes do download`; **0 =
  já baixado** (4.5.0 → 0; monster, junkshop e classroom → 0). É a detecção do `prontoParaRodar` (hoje `null`):
  pronto = 4.5.0 com 0 e as 3 cenas com 0.
- `blender download` / `scenes download` já baixados: stderr "Blender version already available locally: 4.5.0" e
  "Scene already available locally: <cena>"; a barra de progresso vai no stderr, `N / TOTAL [____] P% ? p/s` (Blender
  4.5.0 = 399.946.398 bytes, igual ao `TAMANHOS_APROX`). Dá pra ler os bytes do download do Blender e das cenas.
- `devices`: `nome<TAB>tipo`; a placa veio como "AMD Radeon RX 9060 XT" (sem " (Display)").
- `benchmark … --json`: array com 1 objeto; `stats.samples_per_minute`, `stats.time_limit` = 30,
  `device_info.device_type` e `compute_devices[].name`; `system_info` só tem peças (nenhum nome de usuário ou pasta):
  serve de exemplo real nos testes. No stderr: "Warming up <cena>", "Benchmarking <cena>" e a barra `N / 100`
  (passa de 100). Cada cena levou de 39 a 59 s; o limite é de tempo (30 s de render), então o total fica perto de
  5 min em qualquer PC (o texto "uns 7 min" exagera).
- Erros: versão inexistente → código 1, "ERROR: Blender version not found: 9.9.9. Valid values are: […]"; placa
  inexistente → código 1, "Warming up monster" + "ERROR: An unexpected error occurred…" + "ERROR: Did not receive
  Benchmark JSON Data."; argumento desconhecido → o launcher entra em pânico (Go, código 2; o app nunca manda).
- Cancelar no meio: a árvore morre (1 `blender.exe` antes, 0 depois). Cache do launcher: 1,54 GB em disco.

O que muda na 0.12.1:
1. `prontoParaRodar` de verdade no `blender:status`: rodar `blender list` e `scenes … list` (só com o launcher
   presente, uma execução por vez) e ler os zeros; com o Blender pronto, o item vai direto pro plano, sem o cartão
   de preparo depois de reabrir o app.
2. Bytes no download do Blender e das cenas: ler a barra do stderr e mandar `{ etapa, bytes, total }` (a barra sem
   medida fica só pra quando o launcher não disser).
3. Os exemplos sintéticos de `src/domain/blender/fixtures/` viram as saídas reais (CPU e GPU de uma cena, a lista de
   dispositivos, os erros de versão e de placa).
4. `classificarFalha`: "Did not receive Benchmark JSON Data" depois de "Warming up" com a placa escolhida = placa não
   encontrada (texto pedindo pra conferir o driver); a mensagem de versão inexistente como hoje.
5. Textos: "uns 5 min" em vez de "uns 7 min"; o preparo diz que ocupa cerca de 1,5 GB depois de baixar.
6. Tela cheia: "aquecendo" × "renderizando" pelas linhas "Warming up" e "Benchmarking" do stderr.

# v0.13.0: acabamento (plano, 2026-12-12)
Passar a [[Bateria de testes]] do vault no app inteiro, nos 7 temas, no navegador e no desktop, e corrigir o que
aparecer. Na entrega, um relatório (`docs/bateria-0.13.md`) com o que passou, o que falhou e o que não deu pra testar.
1. **Campos no pior caso** (seção 1): todos os campos de todas as telas (iniciais, nome da rodada, condições, os
   resultados digitados de CPU-Z, FurMark, CrystalDiskMark, HWiNFO e Blender, Meu PC, jogos, "o que mudou", busca de
   peça). Colar 600 letras, letra em número, negativo, `1e5`, vírgula e ponto, vazio, clique duplo em salvar. Tem que
   dar: limite no campo, erro claro com foco no primeiro, um registro só. O processo principal recusa o mesmo pior
   caso pela ponte (o "servidor" do app).
2. **Fluxos de ponta a ponta** (seção 2): primeira abertura, perfil, rodada Clássica e Blender (digitada e com os
   arquivos reais de exemplo), Nota, Ranking, Comparar, Rodadas (excluir), Exportar PDF e .md, Configurações (tema e
   bateria). Apagar os dados de teste no fim.
3. **Larguras** (seção 3): versão de navegador em 375, 768 e 1440 px; janela mínima do desktop. Sem rolagem lateral,
   alvos de 44 px, diálogos inteiros na tela.
4. **Acessibilidade** (seção 5, WCAG 2.2 AA): contraste de todo texto nos 7 temas (teste automático pelos tokens e
   conferência na página); navegação só com teclado em todas as abas e diálogos (foco visível, ordem, foco preso nos
   diálogos e devolvido ao fechar); nomes e papéis pela árvore de acessibilidade; uma passada de leitor de tela
   (Narrador ou NVDA, roteiro curto pro usuário); `prefers-reduced-motion` em tudo que anima (transição de tema,
   odômetro, logo, artes animadas).
5. **Detector do Impeccable** na página servida, em 1440 e 390 px: contraste, texto abaixo de 11 px, palavra sozinha
   na última linha. Precisa da liberação do usuário (`npx impeccable detect` foi barrado duas vezes).
6. **Segurança do desktop** (seção 7, o que vale pra app local): conferir de novo a ponte (remetente, entrada
   validada), CSP, navegação e janelas novas bloqueadas, nenhum conteúdo remoto.
7. **README**: prints novos (temas, Blender) e a seção de versões; Roteiro e selo no lançamento.
Execução: auditoria em paralelo por parte (agentes só leem e rodam testes), um cético por achado, um corretor, e a
conferência final no navegador e no app; o que precisar do usuário (leitor de tela, Impeccable) vai num roteiro.

## v0.12.1, item 7: "Recomeçar rodada" (pedido do usuário, 2026-12-12, opção A de 3)
Hoje, depois que a rodada começa, não dá pra abandonar nem recomeçar: o rascunho (`useEstadoGuardado('nova.*')`) só
some ao salvar. Botão "Recomeçar rodada" (outline) no topo da Nova rodada, à direita do título (antes do seletor de
exemplo quando ele aparece), só quando o rascunho tem algo (passo além do 1, item feito, condições ou "o que mudou"
editados, nome, jogo medido, Blender ou download em andamento). Clique → confirmação no estilo do diálogo de troca de
bateria: "Recomeçar a rodada?" / "O que você já fez nesta rodada (condições, arquivos e números) é descartado e você
volta pro passo 1. Se algum teste estiver rodando, ele para. As rodadas salvas não mudam." / "Continuar a rodada"
(foco) e "Recomeçar". Recomeçar: cancela o que roda (download ou bateria do Blender, FurMark pelo app), limpa
`nova.*` como o salvar faz (`limparGuardados`, `esquecerFimRodada`, o fim do download) e remonta a tela no passo 1.
Função pura que diz se o rascunho tem algo, com teste.

# v0.14.0: avisos da rodada e dicas com IA, opcional (spec concreta, 2026-12-13)
Base: a nota do vault [[Benchmaxxing - spec 0.14.0 (aberta)]] (decidido lá: os avisos saem de regras em código e
valem sem chave; limiares fixos; classes A, B e C; a IA só explica, prioriza e diz o próximo passo) e o acréscimo de
2026-12-08 (o que fazer pra melhorar, gargalo, peça que encaixaria melhor, escolhida entre candidatos da base). O
usuário pediu pra fazer a 0.14 inteira à noite e parar nela pra testar: as decisões abaixo marcadas "(agente)" são
minhas, a confirmar no teste.

## Parte 1: avisos por regra (sem chave, nos dois apps)
- `src/domain/avisos/`: uma tabela só de limiares (`LIMIARES`, versionada) e uma função pura por sinal; cada aviso tem
  `id`, `classe` ('A' validade | 'B' condição conhecida do PC | 'C' risco ao hardware), `gravidade` ('media' |
  'grave'), `peca`, `valor` (o número que o motivou) e o texto pronto em português: o que viu → por que importa → o que
  fazer (começando pelo mais barato e reversível; abrir a peça só com aviso de garantia).
- Sinais com os dados que o app já tem (só os que tiverem dado; sem sensor = sem aviso, nunca erro):
  1. Hotspot da GPU − temperatura da GPU sob carga (log do HWiNFO): ≤ 15 normal; 16–20 nada (só no detalhe); 21–29
     atenção média; ≥ 30 grave, investigar (B). Subiu ≥ 5 °C em relação à rodada anterior do mesmo PC: média (B).
     Hotspot ≥ 100 °C: média (B); ≥ 105 °C: grave (C). O texto diz que "investigar" não é defeito e lembra da
     garantia antes de qualquer abertura. Caso de teste: a RX 9060 XT do usuário em 16/11 (54 × 92 °C = 38) = grave.
  2. Processador perto do limite (TjMax da base): pico a ≤ 5 °C do limite = grave (C); a ≤ 10 °C = média (B).
  3. Condições diferentes da rodada base sem a pessoa ter marcado no "o que você mudou?": plano de energia, driver,
     perfil da BIOS (A, "comparação injusta").
  4. Temperatura do ambiente não informada, numa rodada comparada com outra: média (B, °C só aproximado).
  5. Diferença menor que o ruído: melhora ou piora < 2% sobre a rodada anterior num teste = aviso informativo na
     comparação ("dentro da variação"), não alarma (agente).
  6. RAM em um pente só, ou abaixo da velocidade padrão do tipo (DDR4 < 2666, DDR5 < 4800), pelas peças do perfil:
     média (B) (agente).
  7. Rodada sem o log do HWiNFO: um aviso só, dizendo que sem ele não há avisos de temperatura (A, informativo).
- Classes: A não se dispensa; tem "Usar mesmo assim", que grava `ressalvas` na rodada e a Nota mostra "rodada com
  ressalva". B: "Já sei, não avisar de novo neste PC" grava no perfil (`avisosDispensados`: id, valor no momento,
  data); volta se piorar além da margem (hotspot +5 °C) e zera quando um "o que mudou" da rodada marca aquela peça.
  C: sem dispensa; "Entendi" só recolhe na tela, aparece em toda rodada em que o sinal existir.
- Onde aparece: na Nota, um painel "Avisos desta rodada" acima de "Nota por peça" (do mais grave pro menos, no máximo
  5 visíveis, o resto em "ver mais"); em Rodadas, um selo com a contagem; com dados de exemplo, os avisos do exemplo
  com o selo EXEMPLO. Dispensados ficam num "dispensados (N)" recolhido (agente).

## Parte 2: dicas com IA (opcional, só no app de desktop, com a chave da pessoa)
- Configurações, bloco "Dicas com IA (opcional)": colar a chave da API da Anthropic; ela vai pro processo principal e é
  guardada cifrada (`safeStorage` do Electron) na pasta do app, nunca volta pra tela (só "chave salva, termina em
  ••••abcd"), com "Testar chave" e "Remover chave". Texto: usa a sua conta da Anthropic e cobra nela (uns centavos por
  dica); o que vai: os números da rodada, as condições, o que mudou, as peças (nomes do modelo), os avisos e a base do
  app, nunca nome de usuário, pasta ou número de série. No navegador o bloco diz que é só no app de desktop.
- Na Nota, no painel de avisos: "Pedir dicas com IA" (com chave salva). O processo principal monta o pedido com o SDK
  oficial `@anthropic-ai/sdk` (já instalado), modelo `claude-opus-5-5`, pensamento adaptativo, `effort: "medium"`,
  saída estruturada (`output_config.format`, JSON schema) e o recurso de fallback do servidor
  (`server-side-fallback-2026-07-01`, `fallbacks: "default"`): sistema fixo (cacheável) com as regras de conselho útil
  da nota do vault (no máximo 3 itens, do mais importante; o que viu → por que importa → o que fazer; confiança honesta
  e o que medir quando falta dado; sem alarmismo; garantia antes de abrir; não atribuir efeito à peça errada; só números
  e peças dos dados enviados; português simples) e, na mensagem, o contexto em JSON: rodada, rodada anterior e a
  diferença, condições, "o que mudou", peças, nota por peça com a média do modelo, os avisos detectados e os
  dispensados, e os candidatos de upgrade que o app calcula da base (processador do mesmo soquete com nota maior; placa
  de vídeo que cabe na fonte; disco NVMe se o atual for SATA; RAM em dois pentes), com id.
- Resposta: `itens` (até 3: titulo, viu, porque, fazer, confianca 'alta' | 'media' | 'baixa'), `gargalo` (peça e
  explicação, ou null) e `upgrade` (o id de um candidato e o motivo, ou null). O app confere: no máximo 3 itens, textos
  com teto, upgrade só com id da lista; o que não passa vira erro com mensagem. Guarda o resultado na rodada
  (`dicasIa`: modelo, data, resposta) pra não cobrar de novo; "Pedir de novo" refaz.
- Erros com mensagem clara: chave inválida (401), sem crédito ou limite (429), sem internet, recusa do modelo
  (`stop_reason: "refusal"`), resposta fora do formato. Uma dica por vez; cancelar ao sair da tela.
- Segurança: canal com conferência do remetente, a chave nunca vai pro renderer nem pro log, o texto da resposta é
  mostrado como texto (nunca HTML).

## Testes
Regras com os dados reais de 16/11 e casos de borda (sem sensor, uma rodada só, dispensado que piora); o montador do
contexto (nada de caminho ou nome de usuário); o validador da resposta; o canal da IA com um cliente falso (sucesso,
401, 429, recusa, JSON quebrado); perfil e rodada antigos sem os campos novos continuam válidos.

## v0.14.0: média do disco em duas linhas
- Motivo: o dono de um Kingston NV3 1 TB via o disco "abaixo da média" com o sequencial (o que o SSD faz sozinho) bem
  na média do modelo. A linha única era a média dos deltas das 4 métricas do CrystalDiskMark contra a base (6.092,38 /
  5.337,51 / 78,82 / 247,72 MB/s), e o 4K de fila 1 depende mais do processador, do plano de energia e do Windows que
  do SSD (as máquinas das reviews são rápidas). Rodada de 13/12: 5.945 / 5.213 / 72,5 / 180 MB/s → deltas −2,4%,
  −2,3%, −8,1% e −27,3% → média −10% ("10% abaixo da média"). Rodada de 08/12: 5.856 / 5.069 / 67,4 / 187,9 MB/s →
  média −11,9% ("muito abaixo", com o aviso de temperatura, plano de energia e BIOS).
- Agora `notaArmazenamento` dá até duas `LinhaMedia` (cada uma só com as métricas medidas na rodada e presentes na
  base; "média estimada" igual a antes):
  - **"Sequencial"**: média dos deltas de leitura e escrita sequencial. Faixa (agente): |delta| ≤ 5% na média; abaixo
    de −5% abaixo; abaixo de −15% muito abaixo, com o aviso de disco "Sequencial bem abaixo da média deste modelo:
    confira se o slot M.2 é PCIe 4.0 (não 3.0 nem do chipset), a temperatura do SSD e o espaço livre." (agente).
  - **"4K"**: média dos deltas de leitura e escrita 4K Q1T1. Faixa (agente): |delta| ≤ 15% na média; abaixo disso
    "abaixo", nunca "muito abaixo" e nunca aviso; o texto do "abaixo" termina em "(o 4K depende também do processador e
    do Windows)" (agente).
- CPU, GPU e Blender continuam na faixa de 2.8 (±3%, −10%). Os limites viraram parâmetro (`LimitesMedia`:
  `LIMITES_MEDIA`, `LIMITES_DISCO_SEQUENCIAL`, `LIMITES_DISCO_4K`) de `compararComMedia` e `faixaDoDelta`.
- Com as rodadas do usuário: 13/12 → "Sequencial: Na média do Kingston NV3 1 TB (−2%)" e "4K: 18% abaixo da média (o
  4K depende também do processador e do Windows)"; 08/12 → "Sequencial: Na média do Kingston NV3 1 TB (−4%)" e "4K:
  19% abaixo da média (o 4K depende também do processador e do Windows)", sem aviso.
- Dicas com IA: a média do modelo de cada peça vai com o texto da tela e `deltaPct` em porcentagem (antes ia a fração).

## v1.0.0: formatos congelados
Na 1.0 o formato do que o app grava e lê de volta congela. Regra: depois da 1.0 um formato só muda com uma migração
(ou um leitor) que ainda aceita os dados da 1.0 como estão, e isso é testado pelas fixtures da 1.0. Teste dos
formatos falhando: conserte o leitor ou a migração, nunca a fixture.

| Formato | Onde fica | Marca de versão | Teste e fixture |
|---|---|---|---|
| Banco SQLite (tabelas `perfil` e `rodadas`, índice `rodadas_por_data`) | `userData/dados/benchmaxxing.db` (desktop; `PASTA_BANCO` e `ARQUIVO_BANCO` em `electron/banco.ts`) | `PRAGMA user_version` = `VERSAO_BANCO` (2 na 1.0), uma migração por versão em `MIGRACOES` (`electron/banco.ts`) | `electron/formatos.test.ts`; `electron/fixtures/formatos-1.0/banco-schema.json` |
| Perfil (JSON) | coluna `perfil.dados` (linha única, `id = 1`) no desktop; chave `benchmaxxing.perfil.v1` do localStorage no navegador | campo `versao: 1` (`VERSAO_PERFIL`); sem o campo = perfil de antes da 0.4.0, migrado ao ler | `src/platform/formatos.test.ts` e `electron/formatos.test.ts`; `src/domain/fixtures/formatos-1.0/perfil.json` e `perfil-minimo.json` |
| Rodada (JSON) | coluna `rodadas.dados` no desktop; lista em `benchmaxxing:rodadas` no navegador; dentro do `resumo.json` | sem número: campos novos só opcionais (`bateria` ausente = Clássica); `conferirRodada` lê | `src/platform/formatos.test.ts` e `electron/formatos.test.ts`; `rodada-classica.json`, `rodada-blender.json` e `rodada-minima.json` |
| Pasta da rodada e `resumo.json` | `userData/rodadas/<AAAA-MM-DD_HH-mm>_<8 primeiros do id>/` (`PASTA_RODADAS` em `electron/rodadas.ts`) com `originais/` e `resumo.json` (a rodada mais `arquivos`: chave do bench ou `jogo:<id>` → nomes em `originais/`, e `versaoApp`) | `versaoApp` (a versão do app que gravou); o nome da pasta vai na coluna `rodadas.pasta` | `electron/formatos.test.ts`; `electron/fixtures/formatos-1.0/resumo.json` |
| localStorage do navegador | `benchmaxxing:rodadas` (lista JSON de rodadas; entradas desconhecidas ficam como estão), `benchmaxxing.perfil.v1` (perfil JSON), `benchmaxxing.tema` (o id do tema, texto puro; o renderer do desktop também usa) | a do perfil; o nome das chaves | `src/platform/formatos.test.ts`; `src/domain/fixtures/formatos-1.0/localStorage.json` e `localStorage-minimo.json` |
| Chaves da IA | `userData/ia/chave-<provedor>.bin` (`PASTA_IA` em `electron/ia.ts`; cifradas pelo `safeStorage`; `chave.bin` da 0.14.0 migra pra Anthropic) | o nome do arquivo | `electron/formatos.test.ts` fixa a pasta e os nomes (sem fixture do conteúdo: é cifrado por máquina) |

- Banco: o teste roda todas as migrações num banco novo (em memória e em arquivo) e compara o `sqlite_master` (tipo,
  nome, tabela e SQL com os espaços juntados) com `banco-schema.json`. O texto de cada migração que já saiu tem sha256
  fixo por índice (`HASHES_MIGRACOES`): migração antiga nunca muda; mudança no banco é uma migração nova no fim de
  `MIGRACOES`, com o hash dela no fim da lista e o `banco-schema.json` atualizado no mesmo commit (nunca sozinho).
- Os nomes das pastas dentro do `userData` (`dados/benchmaxxing.db`, `rodadas`, `ia`) são constantes fixadas no
  `electron/formatos.test.ts`: trocar um deles faz o app abrir um banco ou uma pasta nova e vazia, e os dados da 1.0
  ficam pra trás.
- Um banco da 1.0 (as migrações 1 e 2, com o perfil e as três rodadas das fixtures; outro com o perfil mínimo) tem de
  abrir, migrar e devolver o mesmo perfil e as mesmas rodadas. O `resumo.json` da 1.0 tem de passar no `conferirRodada` igual à rodada, e o
  `atualizarRodada` tem de manter o `arquivos` dele.
- As fixtures completas da 1.0 usam todos os campos opcionais de hoje (preparação, tema, bateria, avisos dispensados,
  provedor da IA; série e trechos do HWiNFO, jogos com o summary.json, mudanças, peças com e sem `baseId`, ressalvas,
  dicas com provedor, resultados do Blender). As mínimas (`perfil-minimo.json`, `rodada-minima.json` e
  `localStorage-minimo.json`) têm as formas mais comuns nos dados de verdade: placa e fonte `null` ("não sei" na
  boas-vindas) no perfil e nas peças da rodada, perfil sem nenhum campo opcional, a primeira rodada com
  `mudancas: {tipo: 'linhaDeBase'}`, dicas da 0.14.0 sem `provedor` e resposta com `gargalo` e `upgrade` `null`, e o
  localStorage sem a chave do tema. As rodadas da 1.0 no banco e no localStorage começam pela mínima. Campo novo
  depois da 1.0: opcional, e as fixtures continuam passando sem ele.

## v1.0.0: processadores Intel na base
Pedido do usuário (2026-12-13): pôr na base os processadores Intel pesquisados e fazer o app tratar deles. As
decisões marcadas "(agente)" são minhas, a confirmar no teste.

**Fontes.** `docs/pesquisa-base/intel/intel-completo.json` (a pesquisa do Codex: 339 processadores Intel de desktop em
5 lotes, `intel-6-7`, `intel-8-9`, `intel-10-11`, `intel-12-14` e `intel-ultra`, com ficha do ARK, CPU-Z 17.01.64 e
FurMark 2 da iGPU, cada número com URL) e `docs/pesquisa-base/intel/verificado/<lote>.json` (os verificadores: um
veredito por fonte do Codex, as divergências de ficha e as fontes novas). Os ajustes do orquestrador ficam em
`docs/pesquisa-base/intel/ajustes.json`, cada um com o motivo. O `npm run base` (scripts/gerar-base.mjs) lê os três e
escreve o `base.json`; sem a pasta `intel/` (o CI, a mini pesquisa antiga) a base sai só com os Ryzen.

**Regras das fontes.**
- Fonte do Codex conta com veredito `confirmado`, `corrigido` (vale o valor corrigido) ou `nao-aberto`. `bloqueado`
  e `derrubado` não contam; fonte sem veredito também não (agente: não verificada).
- Fonte nova dos verificadores conta quando a versão do bench é 17.01.64 confirmada e a nota não diz "não contar",
  "fraca", "stock não confirmado", "só conta se…" nem memória "acima da especificação" (agente). A ressalva escrita no
  single vale pro multi da mesma captura (mesmo CPU e URL), porque o verificador escreve "Mesma captura" no multi.
  Das 155 fontes novas de CPU-Z, 126 contam.
- Fontes excluídas nos ajustes: o envio de Linux/Mesa do FurMark do i5-8500 (o verificador recomendou; a mediana vai
  de 309,5 para 291).
- Valor = mediana de todos os pontos que contam (par = média dos dois do meio, 2 casas). `fontes` = veículos
  diferentes: o mesmo veículo conta uma vez (Comptoir 2022 e 2023, KOCPC escrito de dois jeitos, Kuaikeji/MyDrivers,
  a referência interna da CPUID mostrada por vários sites); o CPU-Z Validator é uma fonte e os envios dele são a
  amostra, como o validador e o GPU Magick na base AMD (`SeloMetrica`: "fonte única = uma fonte (validador, gpumagick,
  ssd-tester)") (agente: os verificadores da 6ª/7ª contaram cada envio como fonte); post de fórum (ZOL) é uma fonte
  por URL (pessoas diferentes). `amostra` = número de pontos quando passa do número de fontes.
- Selo pela regra da base: 3 fontes ou mais = firme; 1 = fonte única; 2 = estimativa. A marca `estimativa` do Codex
  não é usada (ele marcou tudo com menos de 3 fontes). iGPU Intel: como as da AMD, o FurMark do GPU Magick é uma
  fonte, sempre estimativa (a memória de cada envio é desconhecida), com a amostra.

**Campos.** `id` `intel-` + o nome ("intel-core-i5-12400f", "intel-core-ultra-7-270k-plus", "intel-processor-300");
`nome` do Codex ("Core i5-12400F"); `apelidos` = o nome do Windows (`nomeWindows`, "12th Gen Intel(R) Core(TM)
i5-12400F", "Intel(R) Core(TM) i7-8700K CPU @ 3.70GHz") e "Intel " + nome (o que o CPU-Z e o HWiNFO mostram);
`soquete`; `nucleos` = P + E; `threads`; `tjmaxC`; `tdpW` = TDP base; `igpuId`. iGPU: uma por CPU que tem vídeo
integrado (como as da AMD), id "intel-uhd-graphics-730-core-i5-12400", nome "Intel UHD Graphics 730 (Core
i5-12400)", apelidos = o nome no Windows ("Intel(R) UHD Graphics 730", "Intel(R) Iris(R) Pro Graphics 580",
"Intel(R) UHD Graphics" nos 11ª "B", "Intel(R) Graphics" nos Core Ultra) e o nome do CPU no Windows; `furmark` só
com envio que conta.

**Decisões.**
- Entram os 337 com núcleos e threads na ficha, com ou sem CPU-Z (o Core i3-7120 e o i3-7320T não têm ficha no ARK e
  ficam fora). CPU sem CPU-Z entra com `metricas: {}`: casa o nome, mostra núcleos e soquete, dá o TjMax e o TDP; a
  nota usa só o que a rodada mediu e a linha "vs média" some. Nos Ryzen continua a regra antiga (só com métrica).
- Ajustes de ficha dos verificadores: Package TDP do i7-8705G (65 W), i5-8305G (65 W) e i7-8709G (100 W); o 8706G e
  o 8809G ficam sem TDP (o verificador não conferiu). G5400T: o ARK diz 100/88 °C (um por stepping), fica 88 °C
  (agente: o aviso erra pro lado seguro, igual aos outros Pentium Gold T). A 6ª geração fica sem TjMax (o ARK só
  publica TCASE): a nota usa 95 °C com o aviso. i5-6585R, i5-6685R e i3-11100B ficam sem soquete (o ARK não lista).
- "LGA1151 v2" na 8ª e 9ª geração (agente): o ARK escreve FCLGA1151 nas duas famílias, mas a 6ª/7ª e a 8ª/9ª não se
  trocam; o nome separa as duas nos candidatos de upgrade.
- Âncoras (agente): continuam as dos Ryzen (single 869 do 9950X3D, multi 17.182 do 9950X3D2), calculadas antes de
  entrar a Intel. Pela regra de 0.9.0 ("maior entre os não Threadripper") elas passariam pro 14900K (single 908) e
  pro 270K Plus (multi 19.173,85) e todas as notas de CPU já medidas cairiam um pouco. Assim, um Intel acima do topo
  passa de 5.000 na parte dele, como o Threadripper no multi (sem teto). A base Blender segue a mesma regra: o
  gerador escolhe a âncora de CPU só entre os Ryzen.
- `base.json` passou de 300 kB para 324 kB; o teste agora pede menos de 400 kB (agente).
- A base subiu para a versão 2026-12-13.

**O app.**
- Casamento: `acharCpu` já casava pelas palavras; os nomes do Windows entram como apelidos. Testado com nomes reais
  ("Intel(R) Core(TM) i7-8700K CPU @ 3.70GHz", "Intel(R) Core(TM) Ultra 7 265K", "12th Gen Intel(R) Core(TM)
  i5-12400F", "11th Gen … @ 3.50GHz", "Intel(R) 300", espaços sobrando) e com o nome do CPU-Z ("Intel Core
  i5-12400F"); "i5-12400" não casa com "i5-12400F" nem "270K" com "270K Plus".
- Vídeo integrado: `ehNomeDeIgpu` reconhece "Intel(R) Graphics" (Core Ultra 200S) e "Intel(R) Arc(TM) Graphics" sem
  número de modelo, com ou sem o " 2 GB" da leitura; a "Arc A770" continua placa de vídeo.
- Busca do Meu PC e da boas-vindas: hífen vale como espaço ("i5 12400f" acha o "Core i5-12400F"); a busca saiu pra
  `buscarNaBase` (src/domain/pecas.ts). O detalhe da peça sem soquete na ficha não termina em " · ".
- Candidatos de upgrade da IA: mesmo soquete, só entre processadores com single e multi na base, e nenhum quando o
  atual não tem CPU-Z na base, é soldado (FCBGA) ou não tem soquete na ficha (`soqueteTrocavel`).
- Avisos da 0.14 e nota de temperatura: usam o TjMax do modelo (100 °C na maioria da 7ª à 14ª, 105 °C nos Core Ultra
  e nos Celeron/Pentium J e N, 90 °C no 12900KS, 82 a 92 °C em vários T e nos X), nada a mudar no código.
- Bateria Blender: os vídeos integrados Intel ficam com "Vídeo integrado: a bateria Blender só dá nota de placa de
  vídeo dedicada." (o "Radeon Vega" é só dos AMD); o gerador da base Blender casa os nomes Intel do Open Data ("12th
  Gen Intel Core i5-12400F", "Intel Core i7-8700K CPU @ 3.70GHz") e só põe as iGPUs AMD no mapa de sem suporte. O
  `blender.json` não foi regerado (precisa do snapshot): 185 dos 337 Intel têm nome no relatório do Open Data
  (`docs/pesquisa-blender/opendata-4.5.0.json`) e ganham referência no próximo `npm run base:blender`.
- FPS estimado, builds, dados de exemplo e "desempenho parecido": sem mudança (o FPS usa o single medido quando a base
  não tem; "parecido" já pula peça sem métrica).

**Números.** 430 processadores (93 Ryzen e 337 Intel), 83 placas de vídeo, 281 vídeos integrados (23 AMD e 258
Intel) e 71 discos. Intel com CPU-Z: 66 (single e multi nos 66); single 9 firmes, 44 fonte única, 13 estimativa;
multi 8 firmes, 44 fonte única, 14 estimativa. Por lote: 6ª/7ª 68 na base, 17 com CPU-Z; 8ª/9ª 82 e 11; 10ª/11ª 79 e
15; 12ª a 14ª 82 e 17; Core Ultra 26 e 6. iGPUs Intel com FurMark: 70.

**Pendências.** Placa-mãe: a tabela de chipsets da nota (2.5) só tem AMD, então um PC Intel fica sem nota de placa
("A nota da placa-mãe ainda não cobre chipsets Intel.", sem o Select de chipset) e a nota sai incompleta; os fatores
dos chipsets Intel (H110 a Z890, X99, X299) são decisão do usuário.

**Ajustes da revisão.** Candidatos de upgrade: placa de vídeo para um PC cuja peça atual não tem FurMark na base (a
maioria das iGPUs Intel) não diz mais "contra 0 (+∞%)"; no LGA1200, um processador de 11ª geração sugerido para quem
tem 10ª leva no motivo "A 11ª geração não liga em placa H410/B460; Z490/H470 precisam de BIOS atualizada." (a base não
sabe o chipset Intel). A origem da nota do vídeo integrado Intel pela base diz ", sem separar por pentes", não "com 2
pentes" (os envios Intel não são agrupados por pentes).
HWiNFO em português: os nomes das colunas de potência e estrangulamento da Intel não foram conferidos numa amostra.
Base Blender dos Intel: rodar `npm run base:blender` com o snapshot.

# v1.1.0: peças AM5 e LGA1851 na base, nota das placas Intel e SSDs PCIe 5.0 (spec, 2026-12-18)
Base: o Roteiro do `README.md` (linha 1.1.0, commit `8d3b3bc`) e as ideias aprovadas em 2026-12-17 (nota da placa
Intel antiga, mais SSDs PCIe 5.0). Feita na nuvem, sem computer use: nada foi aberto num PC de verdade. Decisões
marcadas "(agente)" são do orquestrador, a confirmar pelo usuário antes do código.

## Pesquisa (2026-12-18, `docs/pesquisa-base/v1.1/`)
- Coleta por 6 agentes (Opus 5.5 `high`) e conferência por 2 verificadores céticos (`xhigh`), só WebSearch/WebFetch.
  Nenhum site bloqueou; a ferramenta não abre imagens, então só entrou número escrito em texto ou HTML.
- `am5-fichas.json`: 95 processadores AM5 de desktop, ficha só da amd.com (núcleos, threads, TDP, TjMax, vídeo
  integrado, lançamento, URL). Inclui Ryzen 7000/8000/9000, PRO, GE, os refresh 8x05 e 8x95 e os Ryzen AI 400 de
  desktop (a página da AMD diz "Desktops", AM5). 15 fichas conferidas pelo verificador, todas batem.
- `am5-cpuz.json`: CPU-Z Bench 17.01.64 de 32 Ryzen AM5 (21 com single e multi, 7 só multi, 4 sem nada). Fonte:
  ranking do CPU-Z Validator ("December 2026", valid.x86.fr principal e valid.cpuid.com como conferência = uma fonte)
  e LanOC (3 modelos). O multi vem da página `/bench/<threads nativos>` do processador: a página agrupa pelo número de
  threads usados na rodada, não pelo modelo (o verificador achou 9950X na de 16 threads).
- `intel-ultra-novas.json`: 61 fontes novas de CPU-Z dos LGA1851, 17 que contam pela regra (todas do validador).
- `igpus-v11.json`: FurMark 2 GL 1080p (GPU Magick) de 60 vídeos integrados. Valores: 780M (8700G) 1557, 760M (8600G)
  1248 (o envio 3449083 foi derrubado: sem clock na página e acima dos que estavam em overclock), 740M (8500G) 1168,
  2 CUs Raphael 566,5 e Granite Ridge 569 (medianas do device, grupo 2 pentes).
- `chipsets-intel.json`: 36 chipsets Intel com a ficha da Intel (PCIe do chipset e do processador, overclock,
  memória, DMI, USB).
- `discos-gen5.json`: 19 SSDs PCIe 5.0 de 1 e 2 TB (ssd-tester, ComputerBase, KitGuru, LanOC, GameGPU, Wccftech só
  no sequencial). 4 com 3 fontes nas 4 métricas.
- Conferência: 482 números reabertos, 481 confirmados, 1 derrubado (`verificacao-cpus.json`,
  `verificacao-igpus-discos.json`).

## Regras da base nesta versão
- **AM5 entra inteira (agente):** os 95 modelos com ficha, com ou sem CPU-Z, como os Intel da 1.0.0. Sem CPU-Z, a
  peça fica na base com a ficha e a nota do processador segue a regra de hoje para peça sem número.
- **Âncoras não mudam:** o 9950X3D e o 9950X3D2 continuam como estão (ids `topo-amd-…`), e a pesquisa nova não mexe
  neles. Nenhuma nota de PC AMD de hoje muda.
- **Validador como fonte nos Intel (agente, pede o sim do usuário):** o ranking do CPU-Z Validator passa a contar
  como uma fonte (selo "fonte única") também nos Intel, como já conta nos AMD desde a 0.9.0. Preenche 6 dos 18
  LGA1851 sem número (265K e 265F com single e multi; 285, 265, 230F e 225 só com multi). A primeira versão desta
  spec dizia 11; o número foi corrigido no código (ver "Código").
- **Memória acima da especificação não conta, nos AMD também (agente):** a mesma regra dos Intel da 1.0.0. Tira da
  mediana a LanOC dos 8700G e 8600G (DDR5-6400, a AMD especifica 5200) e do 9800X3D (EXPO 6000, a AMD especifica
  5600). Esses três ficam com o validador, fonte única.
- **Vídeo integrado de 2 CUs (agente):** modelo com 5 ou mais envios no grupo "2 pentes" usa a própria mediana; os
  outros usam a mediana do device (Raphael ou Granite Ridge), mesmo chip e mesmo clock, com selo "estimativa".
  Phoenix e Phoenix 2 (8000G) só com envio do próprio modelo.
- **SSDs:** entram os 19, com o selo pela regra de fontes de sempre. A classe média PCIe 5.0 (`classe-nvme-gen5`) não
  muda nesta versão (agente).
- `VERSAO_BASE` = `2026-12-18`. O gerador (`scripts/gerar-base.mjs`) lê os arquivos novos de
  `docs/pesquisa-base/v1.1/` e os vereditos dos verificadores; continua determinístico.

## Nota da placa-mãe nos PCs Intel (pede o sim do usuário)
O fator segue a mesma régua da tabela AMD: PCIe na placa de vídeo e no M.2 ligado ao processador, overclock do
processador, linhas do chipset. Fatores propostos (agente), com o par AMD de referência:

| Plataforma | Chipset e fator | Por quê |
|---|---|---|
| LGA1851 | Z890 0,97 · B860 0,92 · H810 0,74 | Z890 = X870 (PCIe 5.0 na placa e no M.2, overclock, Thunderbolt 4 no processador); B860 sem overclock do processador; H810 sem M.2 no processador (A620 0,70) |
| LGA1700 | Z790 0,92 · Z690 0,90 · H770 0,86 · H670 0,85 · B760 0,84 · B660 0,82 · H610 0,66 | placa de vídeo PCIe 5.0, M.2 do processador em PCIe 4.0 (abaixo das AM5 com M.2 5.0); H610 sem M.2 no processador e chipset PCIe 3.0 |
| LGA1200 | Z590 0,85 · H570 0,80 · B560 0,78 · Z490 0,66 · H470 0,55 · B460 0,52 · H510 0,50 · H410 0,45 | com 11ª geração, PCIe 4.0 na placa e no M.2 (B550 0,82, X570 0,88), chipset PCIe 3.0; Z490 e os 400 são PCIe 3.0 (B450 0,65) |
| LGA1151 | Z390 0,64 · Z370 0,62 · Z270 0,60 · Z170 0,58 · H370 0,54 · H270 0,52 · B365 0,50 · B360 0,50 · H170 0,50 · B250 0,48 · B150 0,46 · H310 0,42 · H110 0,40 | PCIe 3.0, M.2 só pelo chipset; Z com overclock (B350 0,55, X370 0,65); H310 e H110 com chipset PCIe 2.0 (abaixo do A320 0,45) |

- Workstation e corporativos (W880, W680, W580, W480, Q370): sem nota (agente).
- A frase de cada chipset diz o PCIe e o overclock, como as AMD. Nos 500 da LGA1200, a frase avisa que com
  processador de 10ª geração a placa fica em PCIe 3.0 (o fator é do chipset, como nas AMD).
- Código: `Chipset` e `CHIPSETS` ganham os Intel com a plataforma (`'AMD' | 'Intel'`); os regex de chipset aceitam
  os nomes Intel (`Z790-P`, `B760M`, `H610M`, `Z890I`); `notaPlaca` dá nota num PC Intel com chipset Intel e
  sem-dado com um chipset da outra marca; o Select do Meu PC mostra só os chipsets da marca do processador; a tabela
  de chipsets da aba Nota ganha os Intel. Sai o texto "A nota da placa-mãe ainda não cobre chipsets Intel" e entra
  um para chipset de workstation ou da outra marca.

## Fora desta versão
- Detecção das peças AM5 e Intel pelo Windows: 1.2.0. Builds AM5 e Intel no Ranking: 1.3.0.
- Notas Blender dos processadores novos: o snapshot já usado (`docs/pesquisa-blender/opendata-4.5.0.json`) tem
  processadores AM5 (7950X, 9950X, 9800X3D, 8700G e outros); refazer o `blender.json` pelo script pede o `.jsonl` do
  Open Data, que o usuário baixa à mão (`docs/pesquisa-blender/LEIAME.md`). Fica para depois.

## Testes e conferência
- Testes novos: a base tem os 95 AM5 com ficha e as iGPUs; as fontes que não contam ficam fora; os fatores e as
  frases dos chipsets Intel; nomes de placa Intel no regex; PC Intel com placa Z790 ganha nota; chipset AMD num PC
  Intel fica sem nota; o gerador continua determinístico.
- `npm run typecheck`, `lint`, `test` e `build` na nuvem (Linux). 23 testes do `electron/` só passam no Windows (caminhos
  com `\`); falham igual no `main` e ficam de fora da conta aqui.
- Sem computer use: o usuário confere no PC dele (lista no PR).

## Código (2026-12-18)
Feito na nuvem (Linux), sem computer use. Números finais da base (`VERSAO_BASE` = `2026-12-18`, `base.json` com
379 kB): 523 processadores (eram 430), 322 vídeos integrados (eram 281), 90 discos (eram 71); as âncoras não mudaram.
- **Gerador (`scripts/gerar-base.mjs`):** lê `docs/pesquisa-base/v1.1/` (`lerPesquisaV11`) e o arquivo de ajustes
  novo, `docs/pesquisa-base/v1.1/ajustes.json` (`fontesExcluidas`: as 6 fontes da LanOC do 8700G, 8600G e 9800X3D;
  `enviosExcluidos`: o envio 3449083 do 8600G). O gerador falha se uma exclusão não acha a fonte ou o envio, se uma
  mediana de iGPU recalculada (sem exclusão) não bate com a da pesquisa, se um id se repete ou se uma pesquisa de
  CPU-Z AM5 não tem ficha. Continua determinístico (teste).
- **AM5 (`am5De`):** os 95 da ficha menos os 2 que a base já tinha (9950X3D e 9950X3D2, as âncoras, iguais): 93
  novos, ids `amd-ryzen-…`, apelido = nome oficial da AMD. 21 com single e multi, 7 só com multi, 65 sem CPU-Z. A
  métrica é recalculada das fontes: só papel "principal", versão confirmada, fora das excluídas; o validador
  (x86.fr e cpuid.com) é um veículo e entra uma vez; selo por `metricaIntel`. Todos ficaram com fonte única.
- **LGA1851:** as `novasFontes` de `intel-ultra-novas.json` somam às do verificado do lote (17 contam). A fonte nova
  do validador entra uma vez por métrica e só onde o CPU ainda não tinha ponto do validador, então os Intel de
  antes da 1.1.0 que já tinham ponto do validador (amostra 3 nos de 6ª/7ª geração) não mudam. 12 dos 24 LGA1851 com
  CPU-Z (eram 6), 8 com single e multi (eram 6); 72 Intel com CPU-Z no total (eram 66). Os que ganharam número pela
  primeira vez: 265K e 265F (os dois), 285, 265, 230F e 225 (só multi). A spec dizia "11 dos 18": o número certo é 6
  processadores (8 métricas).
- **LGA1851 que já tinham número (pela regra do validador como fonte):** 5 mudaram um pouco, porque o validador
  entrou como mais uma fonte na mediana. 225F: single 753,9 → 754,45 e multi 7238,5 → 7216,25 (os dois passam de
  fonte única a estimativa, 2 fontes). 265KF: single 880,7 → 871,35 e multi 15575 → 15446,5 (fonte única →
  estimativa, 2 fontes). 285K: 898/18855 → 894/18615 (fonte única → estimativa, 2 fontes). 250K Plus: single
  845,05 → 844 (continua firme, 5 fontes; o multi não mudou). 270K Plus: single 907,3 → 900,15 (firme, 4 fontes) e
  multi 19173,85 → 19095,8, que passa de estimativa a firme (3 fontes).
- **Vídeo integrado (`igpusAm5De`, `completarIgpusIntel`):** 41 AM5 com FurMark (36 de 2 CUs, 5 Phoenix: 8700G
  1557, 8600G 1248 com 5 envios, 8500G 1168, 8500GE 1094,5, 8300GE 973). 2 CUs: 9800X3D, 7800X3D, 7600X, 9700X e
  7700 com a própria mediana; os outros 31 com a do device (566,5 Raphael, amostra 46; 569 Granite Ridge, amostra
  29). Phoenix sem envio próprio no grupo "2 pentes" fica sem iGPU, como as AMD de hoje: o PRO 8600G (624), o PRO
  8500GE (606) e o PRO 8300G (639) têm envio só no grupo "1 pente" e ficam sem métrica; o 8300G não tem envio. As
  iGPUs AM5 ligam ao processador pelo `igpuId`; as dos 2 de topo entram, mas o item de topo fica sem `igpuId` (como
  estava) e a iGPU vem pelo nome (`acharIgpu`). Campo novo `rdna: true` nas iGPUs AM5: na bateria Blender elas ficam
  "só placa dedicada" em vez de "Vega" (`textoIgpuDaBase` e `gerar-base-blender.mjs`; o `blender.json` não muda).
  Intel: só o 285K ganhou FurMark (1523, amostra 1); 135 iGPUs com FurMark (eram 93).
- **SSDs:** os 19 de `discos-gen5.json` entram pelo caminho dos NVMe (`metricaDaPesquisa`), com o código do modelo
  tirado do texto (`codigosDoDisco`) e o nome no Windows quando a pesquisa tem. 23 discos PCIe 5.0 (eram 4); a
  `classe-nvme-gen5` não mudou.
- **Placa-mãe (`src/domain/nota.ts`):** `Chipset` = `ChipsetAmd | ChipsetIntel`; `CHIPSETS` ganha `marca` e os 31
  Intel na ordem da spec, com frases só com fato de `chipsets-intel.json` (linhas e PCIe do chipset, PCIe da placa
  de vídeo e do M.2 ligado ao processador, overclock). Regex com os nomes Intel e as letras de formato coladas (M,
  I, E, P, X, A, D, N, CM). `notaPlaca(placa, { processador })`: chipset da outra marca = sem-dado
  (`TEXTO_CHIPSET_OUTRA_MARCA`); W/Q = sem-dado (`TEXTO_CHIPSET_SEM_NOTA`, `chipsetSemNotaDaPlaca`); sem marca
  conhecida do processador, vale a tabela inteira. `marcaDoProcessador` (Intel, AMD ou null). Saiu o
  `TEXTO_PLACA_INTEL` de todos os lugares. Meu PC e boas-vindas: Select só com os chipsets da marca do processador,
  também nos PCs Intel (`textoDaPlaca` em `pecas.ts`); a aba Nota mostra a tabela agrupada por marca. Builds e
  builds Blender não mudam.
- **Correções da revisão (2026-12-18):** sem marca conhecida do processador, o Select tem as duas marcas agrupadas
  (AMD primeiro, `gruposDoSelectDeChipset`), o chipset salvo fica (`chipsetParaOSelect`) e não há dica de "outra
  marca". `chipsetDaPlaca(placa, marca)`: um chipset salvo da outra marca perde para o do nome quando o nome traz um
  da marca do processador ("PRIME B460M-A" com B550 salvo, num PC Intel → B460). Formatos novos colados no chipset:
  MX2/MX4, MT, TM (Biostar e ASRock) e D4… (ASRock Rack, "W680D4U-1L" → W680, sem nota). Chipsets Intel conhecidos
  fora da tabela ficam sem nota com texto próprio: C2xx/C4xx/C6xx de estação de trabalho (C246, C232) com o texto de
  estação de trabalho (W, Q ou C); X299, X99, X79, X58 e os da LGA1150 e anteriores (Z97, H97, H81, B85, Z87, H87,
  Q87…) com `TEXTO_CHIPSET_FORA_DA_TABELA`. O relatório diz quando o chipset não combina com o processador. Na aba
  Nota, o título de cada marca na tabela de chipsets usa `scope="rowgroup"`.
- Versão 1.1.0 no `package.json`, no `package-lock.json`, no `CHANGELOG.md` e no Roteiro do `README.md`.
- Testes novos em `src/domain/v110.test.ts`; contagens atualizadas em `intel.test.ts`, `base.test.ts` e nos testes
  da base Blender.

# v1.2.0: detecção de PCs AM5 e Intel (spec, 2026-12-19)
Base: o Roteiro do `README.md` (linha 1.2.0), em cima da 1.1.0 (PR #4). Feita no PC de casa, que é AM4: nenhum PC
AM5 ou LGA1851 de verdade foi lido. Decisões marcadas "(agente)" são do orquestrador, a confirmar pelo usuário.

## O que já funcionava com a base da 1.1.0 (conferido em 2026-12-19)
- Os nomes do Windows (`Win32_Processor.Name`) dos Ryzen 7000, 8000 e 9000 e dos Core Ultra 200S casam com a base
  pelo `acharCpu`, inclusive "w/ Radeon 780M Graphics" e os F e KF.
- Vídeo integrado ("AMD Radeon(TM) Graphics", "Intel(R) Graphics") pelo processador (`acharIgpu`).
- Chipset pelo nome da placa: B650, X670E, X870E, A620, B850, Z890, B860, H810, Z790, B760, B660, H610.
- DDR5 e a velocidade pelo `SMBIOSMemoryType` 34 e pelo `ConfiguredClockSpeed`.
- As notas das 16 builds e a do PC de casa (6.600) são iguais na 1.0.0 e na 1.1.0 (mesmo código de sonda nas duas).

## O que muda
- **Tipo de memória pelo soquete (agente):** `ddrDoSoquete` em `src/domain/pecas.ts`: AM5, LGA1851 e sTR5 = DDR5;
  AM4, LGA1200, LGA2066 e LGA2011-v3 = DDR4; LGA1700, LGA1151 e os BGA = null (vale o que foi lido ou digitado).
  `ddrDaPlataforma(cpu)` acha o processador pelo `baseId` ou pelo nome. Vale em três lugares:
  - `specsComBase` (leitura do Windows; o `electron/pecas.ts` grava DDR4 quando o `SMBIOSMemoryType` não é 26 nem 34):
    troca só o tipo, porque a velocidade lida é a medida;
  - `EditarRam` (Meu PC e boas-vindas): campos vazios começam no tipo do processador, e o tipo que não combina ganha
    a dica "Este processador só usa DDR5." (`dicaDoDdr`). Não bloqueia o "Usar esta memória";
  - a linha da RAM (`detalheRam(ram, ddrDaPlataforma(cpu))`): "Dual channel · Este processador só usa DDR5: confira a
    memória." quando o tipo salvo não combina.
- **Trocar o processador não mexe na memória (revisão, 2026-12-19):** a 1ª versão trocava o tipo e mantinha a
  velocidade da memória antiga (DDR4-3200 virava DDR5-3200 e disparava o aviso `ram-lenta`). Agora a linha da RAM
  avisa, como a placa-mãe da 1.1.0, e a pessoa confere. O carregamento do perfil também não corrige sozinho: um
  perfil gravado antes da 1.2.0 com o tipo errado mostra o mesmo aviso na linha.
- Por quê: o tipo aparece no Meu PC, no relatório e no contexto da IA (as sugestões de memória usam `ram.ddr`). A nota
  da RAM não usa o tipo, então nenhuma nota muda.
- Formatos: nada muda no perfil, na rodada nem no `resumo.json` (só o valor de `ram.ddr`, que já aceitava os dois).
- Testes em `src/domain/deteccao.test.ts`: nomes do Windows → base, iGPU, chipset, regra do tipo, troca de
  processador, linha da RAM e campos da memória; um teste falha quando a base ganhar um soquete que a regra não conhece.

## Fica de fora (a decidir)
- Disco NVMe atrás do Intel RST/VMD (`BusType` 8, RAID) continua fora da leitura; dá pra casar pelo nome com a base e
  usar o tipo dela.
- O Meu PC mostra a velocidade em "MHz" ("2×16 GB DDR5 6000 MHz") e o campo diz MT/s.
- Conferir num PC AM5 ou LGA1851 de verdade: o JSON do `SCRIPT_PECAS` vira fixture, como o do PC de casa.

# v1.3.0: builds AM5 e Intel no Ranking (spec, 2026-12-19)
Base: o Roteiro do `README.md` (linha 1.3.0), em cima da 1.2.0 (`3614550`). Decisões marcadas "(agente)" são do
orquestrador, a confirmar pelo usuário.

## As builds novas (`src/data/builds.json`, `IDS_BUILDS_V130` em `src/domain/builds.ts`)
| id | Processador | Vídeo | Placa | RAM | Disco | Fonte | Nota |
|---|---|---|---|---|---|---|---|
| `am5-integrado` | Ryzen 5 8600G | Radeon 760M (integrado) | A620 | 2×8 GB DDR5-5600 | Kingston NV2 500 GB | 450 W Bronze | 5.309 |
| `am5-rx-9060-xt` | Ryzen 5 7600 | RX 9060 XT 16 GB | B650 | 2×16 GB DDR5-6000 | Kingston NV3 1 TB | 650 W Bronze | 7.085 |
| `intel-rtx-5060` | Core Ultra 5 245K | RTX 5060 | B860 | 2×16 GB DDR5-6400 | Kingston NV3 1 TB | 650 W Bronze | 7.267 |
| `am5-rx-9070-xt` | Ryzen 7 7800X3D | RX 9070 XT | B650 | 2×16 GB DDR5-6000 | WD Black SN850X 1 TB | 850 W Gold | 7.852 |
| `intel-rtx-5070` | Core Ultra 7 265K | RTX 5070 | Z890 | 2×16 GB DDR5-6400 | WD Black SN850X 1 TB | 850 W Gold | 8.144 |
| `intel-rtx-4090` | Core Ultra 9 285K | RTX 4090 | Z890 | 2×32 GB DDR5-6400 | Crucial T705 1 TB | 1000 W Gold | 8.965 |

- **Escolha das peças (agente):** pares AM5 e Intel nos degraus médio e alto com placas de vídeo atuais, mais uma
  AM5 de vídeo integrado (o 8600G tem a 760M com FurMark). Só peças com número na base: processador com CPU-Z single
  e multi, placa de vídeo com FurMark e TBP (sem o TBP a nota da fonte ficaria sem dado; RTX 5060 Ti, 5070 Ti e 5080
  ficaram de fora por isso). DDR5-6000 nos AM5 (EXPO) e DDR5-6400 nos LGA1851 (especificação da Intel), como as AM4
  usam DDR4-3200/3600.
- **Nomes pela plataforma e pela placa de vídeo (agente):** "Médio AM5" ficaria com a faixa "alto" na tela (DDR5 e
  placa nova dão mais nota em RAM e placa-mãe), então o nome diz a plataforma e a placa de vídeo. As builds antigas
  mantêm o nome.
- A lista continua em ordem crescente de nota, sem empate (teste). Nenhuma nota de build antiga muda.
- O Core Ultra 9 285K passa da âncora de CPU (nota 10.276, como qualquer PC com ele já passava): a "Intel com RTX
  4090" fica acima da "Entusiasta" e abaixo da "Topo".
- **Placar Blender (agente):** continua com a escada própria de 16 builds; a base Blender (snapshot do Open Data 4.5.0)
  não tem os AM5 nem os LGA1851. Entrar com eles pede refazer o `blender.json` a partir do `.jsonl` do snapshot.
- Testes: contagens novas (22 builds, 23 linhas com o seu PC), regra do chipset "da marca do processador" no
  `v110.test.ts`, teste próprio das 6 builds em `builds.test.ts` e a escada Blender comparada sem as 6.

# v1.4.0: MCP local, só de leitura, e o botão "Ligar ao Claude" (spec, 2026-12-19)
Base: o Roteiro do `README.md` (linha 1.4.0), em cima da 1.3.0 (`1752922`). Pedido do usuário: publicar as versões
do Roteiro até a 2.0 sem parar. Decisões marcadas "(agente)" são do orquestrador, a confirmar pelo usuário.

## O que a documentação diz (pesquisa de 2026-12-19, fontes oficiais)
- Claude Desktop só fala com servidor MCP **local** por stdio. Conector por URL é acessado pela nuvem da Anthropic, então
  um servidor em `localhost` não serve. Fonte: claude.com/docs/connectors/custom/add-unlisted.
- **Desktop Extension (`.mcpb`)**: zip com `manifest.json` e o servidor; o Claude para Windows traz o próprio Node.js
  (github.com/modelcontextprotocol/mcpb). Instala com dois cliques no arquivo, arrastando pra janela ou em
  Configurações > Extensões; abre uma janela de revisão. Empacota com `@anthropic-ai/mcpb` (`mcpb pack`). A versão do
  Node do Claude não é documentada.
- Cada ferramenta pede "Permitir uma vez / Sempre permitir" no Claude Desktop.
- O exe do app como servidor exigiria ligar o fuse `RunAsNode` (o Electron recomenda deixar desligado): descartado.
- Claude Code: `claude mcp add --transport stdio <nome> -- <comando> [args]` (code.claude.com/docs/en/mcp).

## Arquitetura (agente)
1. **Resumo em JSON gravado pelo app** (`userData/mcp/resumo.json`, nome novo, não mexe nos formatos congelados):
   `{ versao: 1, app: "<versão do app>", geradoEm: "<ISO>", perfil: Perfil | null, rodadas: Rodada[] }`. O processo
   principal grava ao abrir o app e depois de salvar o perfil e de salvar, atualizar ou excluir rodada (escrita
   atômica: arquivo temporário + `rename`). Falha ao gravar vai pro log e não derruba nada. O servidor não abre o
   SQLite (a versão do Node do Claude é desconhecida e o banco está em WAL).
2. **Servidor MCP** (`mcp/servidor.ts`, Node puro, sem Electron): lê o resumo a cada chamada (sempre o mais novo),
   valida com `migrarPerfil` e `ehRodada`, e responde com as funções de `src/domain`. Pasta dos dados: `--dados
   <pasta>`, senão a variável `BENCHMAXXING_DADOS`, senão `%APPDATA%\Benchmaxxing` (`os.homedir()/AppData/Roaming` se
   `APPDATA` faltar). SDK `@modelcontextprotocol/sdk` 1.x (`McpServer`, `StdioServerTransport`, `zod`), versões
   exatas no `package.json`. Nada de rede, nada de escrita. Sem resumo: a ferramenta responde com erro legível
   ("Abra o Benchmaxxing uma vez no PC para o Claude ver os dados.").
3. **Empacotamento**: `vite.mcp.config.mts` gera `out-mcp/server/index.cjs` (um arquivo só, Node 18+, com o SDK, o
   zod, o domínio e a base dentro); `scripts/empacotar-mcpb.mjs` copia `mcp/manifest.json` (versão do
   `package.json`) e o ícone e roda `mcpb pack` → `out-mcp/benchmaxxing.mcpb`. `npm run mcp` faz os dois. O Forge roda
   isso num hook antes de empacotar e leva `out-mcp/benchmaxxing.mcpb` e `out-mcp/server` pra `resources/`
   (`extraResource`). O CI (`npm run package`) passa por esse hook.
4. **Manifest**: `manifest_version` "0.2" (a padrão do `mcpb init`, sem marca de experimental nem de "em desenvolvimento"; valida com estes campos e serve pra Claude Desktop mais antigo; revisão de 2026-12-19), `name`
   "benchmaxxing", `display_name` "Benchmaxxing", autor JouberthAlves, `server.type` "node", `entry_point`
   "server/index.cjs", `mcp_config` `{ command: "node", args: ["${__dirname}/server/index.cjs"] }`,
   `compatibility.platforms` ["win32"], a lista `tools` e o ícone do app.

## Ferramentas (todas só de leitura: `readOnlyHint` true, `destructiveHint` false, `openWorldHint` false)
Funções puras em `src/domain/mcp/` (testadas), o servidor só embrulha. Saída: texto JSON com rótulos em português.
Texto livre passa por `textoSeguro` (sem caminhos de pasta). Sem iniciais, sem nomes de arquivo.
- `resumo_do_pc`: peças (nomes), a nota atual (a última rodada completa da bateria escolhida no perfil, como o
  Ranking), a nota de cada peça com peso e selo, a posição no placar (`rankingDaBateria`), quantas rodadas, a data da
  última e `geradoEm`.
- `listar_rodadas` (`limite` opcional, 1 a 50, padrão 20): da mais nova pra mais velha: id, data, nome, bateria,
  completa ou não, nota geral, o "o que você mudou".
- `comparar_rodadas` (`id_a` e `id_b` opcionais; sem eles, a primeira e a última da mesma bateria): para cada teste,
  o valor das duas e a variação em %, a nota de cada peça nas duas e a geral; rodadas de baterias diferentes saem com
  o aviso "Clássica e Blender não se comparam" (mesmo texto do app) e só o que dá pra comparar.
- `detalhes_da_rodada` (`id` opcional, padrão a última): o `contextoIaDaRodada` (números, condições, avisos,
  ressalvas, diferenças pra anterior). Entra a mais por ser o mesmo contexto das dicas com IA (agente).
- `pecas_compativeis` (`tipo` opcional: cpu, gpu, ram, disco): os candidatos de upgrade da base
  (`candidatosDeUpgrade`), com nome, tipo e o motivo.

## App
- `electron/mcp.ts` (sem `import` de 'electron', testável): `gravarResumoMcp(userData, db, versaoApp)` e
  `caminhosMcp(resourcesPath | pasta de dev)`. IPC novos: `mcp:info` (o servidor e a extensão existem? o caminho do
  `index.cjs` pro comando do Claude Code) e `mcp:abrirExtensao` (`shell.openPath` no `.mcpb`; o Claude abre a janela
  de instalação). Remetente conferido como nos outros canais; nada de caminho vindo da página.
- `Plataforma`/ponte/preload: `infoMcp()` e `abrirExtensaoClaude()`; no navegador não existem.
- Configurações, cartão novo "Claude (MCP)", abaixo das dicas com IA, no mesmo estilo:
  - texto: o Claude lê o resumo do PC, as rodadas, a comparação e as peças compatíveis, sem chave de API e só
    leitura;
  - botão "Ligar ao Claude" (abre o `.mcpb`), com o resultado anunciado; se faltar o arquivo, a mensagem diz isso;
  - "No Claude Code" (precisa de Node instalado): o comando `claude mcp add --transport stdio benchmaxxing -- node
    "<caminho do index.cjs>"` num campo de leitura com botão Copiar;
  - no navegador: "Disponível no app de desktop.".
- `THIRD_PARTY_NOTICES.md` com o SDK do MCP e o zod. README: seção curta "Ligar ao Claude". CHANGELOG em
  "Não lançado".

## Testes e conferência
- Unitários das 5 ferramentas com as fixtures de `src/domain/fixtures/formatos-1.0` e os dados de exemplo (sem
  rodada, uma rodada, Clássica + Blender, id que não existe, limite fora da faixa), do leitor do resumo (JSON
  quebrado, versão desconhecida, perfil inválido) e do `gravarResumoMcp` (atômico, pasta criada).
- Fim a fim (orquestrador): `npm run mcp`, `mcpb validate`, e um cliente do SDK por stdio contra o `index.cjs` com
  uma pasta de dados de teste: `tools/list` com as 5 e uma chamada de cada.

# v1.5.0: MCP que conduz a bateria (spec, 2026-12-19)
Base: o Roteiro do `README.md` (linha 1.5.0), em cima da 1.4.0. Pedido do usuário: publicar as versões do Roteiro até
a 2.0 sem parar. Decisões marcadas "(agente)" são do orquestrador, a confirmar pelo usuário.

Roteiro: "roda pelo app só o que ele já sabe rodar (FurMark e log do HWiNFO), com lista fixa de testes, confirmação a
cada teste e parada por temperatura. CPU-Z e CrystalDiskMark seguem guiados."

## Regras que não mudam
- O Claude nunca roda programa: quem roda é o app aberto, com o caminho e os argumentos fixos que ele já usa
  (`electron/benchs.ts`, FurMark 2: OpenGL 1920×1080, 60 s). Lista fixa: só o FurMark roda pelo Claude.
- HWiNFO sempre: sem o log do HWiNFO sendo gravado, o teste pelo Claude não começa (é ele que dá a temperatura pra
  parada). Temperatura, uso e potência vêm só do log do HWiNFO.
- CPU-Z e CrystalDiskMark: o Claude só recebe o passo a passo (os mesmos textos dos tutoriais do app) e pede pra pessoa
  rodar; ele não abre nada.
- Confirmação a cada teste, em três camadas: (1) a permissão do próprio Claude ("Permitir uma vez"); (2) a chave
  "O Claude pode pedir testes" nas Configurações, desligada por padrão (agente); (3) uma janela do app a cada pedido:
  "O Claude pediu pra rodar o FurMark 2 (60 s em tela cheia). Rodar agora?" [Rodar] [Recusar] (Recusar é o padrão e o
  Esc). Sem o clique em Rodar, nada roda.

## Canal entre o servidor MCP e o app aberto (agente)
- O app aberto cria um named pipe do Windows (`net.createServer().listen('\\\\.\\pipe\\benchmaxxing-mcp-<aleatório>')`)
  e grava `userData/mcp/ponte.json` `{ versao: 1, pipe, token, pid, app }` (token aleatório de 32 bytes em hex). Apaga
  o arquivo ao fechar. Sem porta de rede.
- O servidor MCP (o mesmo `.mcpb` da 1.4.0) lê `ponte.json` a cada chamada de ação, conecta no pipe e manda uma linha
  JSON com a ação, autenticada pelo token (ver a segunda revisão abaixo); o app confere a autenticação (comparação em tempo constante), o tamanho da linha (teto 16 KB) e
  só aceita as ações da lista. Uma resposta por pedido, também uma linha JSON. App fechado (sem `ponte.json`, ou o pipe
  não responde): a ferramenta diz "Abra o Benchmaxxing no PC pra o Claude pedir testes.".
- (agente, da revisão) Cada pedido leva também um `nonce` aleatório; o app assina a resposta de um pedido com o token
  certo (`prova` = HMAC-SHA256 do token sobre o nonce e a linha da resposta) e o servidor MCP só confia numa resposta
  com a prova certa (sem ela, conta como o app fechado). O erro só passa se for uma das frases fixas do app, e as
  respostas do `pedir`/`cancelar` e o motivo do pedido são remontados pelas formas conferidas (id, estado, números):
  o Claude nunca recebe texto livre vindo do pipe. O `ponte.json` conta como velho (app fechado) se o processo do
  `pid` não existe mais; o app também o apaga no `session-end` da janela (sair da sessão ou desligar o Windows com o
  app aberto não dispara o `will-quit`).
- (agente, da segunda revisão) O token nunca vai pelo pipe: quem ficasse com o nome do pipe de um `ponte.json` velho
  leria o token e assinaria o que quisesse. O pedido é `{ nonce, acao, teste?, auth }`, com `auth` = HMAC-SHA256 do
  token sobre o nonce, a ação e o teste (rótulo `benchmaxxing-pedido`); a `prova` da resposta usa outro rótulo
  (`benchmaxxing-resposta`), pra autenticação de um pedido não servir de prova. Sem conta pela data do `ponte.json`
  contra a hora em que o Windows ligou (o relógio acertado pra frente fazia o app aberto parecer fechado): um arquivo
  velho que passa não engana, porque o pipe dele não existe ou quem tem o nome não tem o token. O `cancelar` fica fora
  do teto de 8 (parar nunca espera a vez), um pedido sendo atendido há 8 s responde "não conseguiu atender" e devolve
  a vez, e os `estado` seguidos usam a mesma leitura do log enquanto ela não volta (uma pasta de rede travada não
  acumula leituras).
- (agente, da revisão) Limite conhecido: o pipe fica com o descritor de segurança padrão do libuv (o Node não deixa
  trocar a DACL nem ligar o `PIPE_REJECT_REMOTE_CLIENTS` sem um módulo nativo), que dá leitura a Todos: outra conta do
  PC consegue abrir uma conexão só de leitura, que não manda pedido nenhum (não escreve). Pra ela não tomar a vez do
  servidor MCP, a conexão que não manda o primeiro byte em 1,5 s é fechada e só os pedidos autenticados contam no
  teto de 8 ao mesmo tempo (passou disso: "O Benchmaxxing está atendendo outros pedidos agora.").
- As ferramentas de leitura da 1.4.0 continuam lendo `resumo.json`, com o app aberto ou não.

## Ferramentas novas
Pedir e acompanhar ficam separados, pra não depender do tempo limite de uma chamada do Claude (o FurMark leva uns 2
minutos com a abertura).
- `estado_da_bateria` (só leitura): o app está aberto? a chave está ligada? o FurMark 2 está instalado? o log do
  HWiNFO está sendo gravado (arquivo de hoje na pasta do log, atualizado há menos de 15 s) e a última temperatura da GPU
  e o hotspot lidos; o pedido em andamento (aguardando confirmação, recusado, rodando com a temperatura atual,
  concluído com os pontos, parado por temperatura, cancelado, erro) com o horário; a lista fixa de testes e quais o app
  roda e quais são guiados.
- `pedir_teste` (`teste`: "furmark"; `readOnlyHint` false, `destructiveHint` false, `openWorldHint` false): confere a
  chave, o FurMark instalado, o log do HWiNFO vivo e que não há outro teste rodando (outro FurMark, do botão ou do
  Claude, ou a bateria do Blender rodando pelo app); (agente, da revisão) também recusa se a GPU já estiver a menos de
  5 °C dos limites da parada (85 °C, ou 100 °C no hotspot). Confere tudo de novo depois do clique em Rodar. Abre a
  janela de confirmação no app e devolve na hora `{ pedido: id, estado: 'aguardando-confirmacao' }` (ou o motivo da
  recusa).
- `cancelar_teste` (`destructiveHint` false): cancela o teste em andamento (mata a árvore do FurMark, como o botão
  Cancelar do app). A tela do app não tem um Cancelar pro FurMark pedido pelo Claude: ele fecha pelo `cancelar_teste`,
  pela parada por temperatura ou pelo log parado, ou com o app fechando.
- `guia_do_teste` (só leitura; `teste`: "cpuz", "crystaldiskmark", "hwinfo"): o passo a passo fixo do app pra pessoa
  fazer, com as versões e as opções que precisam ser iguais entre rodadas.

## Parada por temperatura (agente)
- Durante o FurMark pedido pelo Claude, o app lê o log do HWiNFO a cada 2 s (só o cabeçalho e o fim do arquivo) com os
  leitores que já existem (`src/domain/importar/hwinfo.ts`, campos `tempGpu` e `hotspot`). (agente, da revisão) Com o
  log ainda gravando não há a linha de grupos do rodapé (que diz qual coluna é a da placa dedicada): vale a maior
  temperatura entre as colunas da GPU (e do hotspot), nunca a primeira (que pode ser a da integrada). Uma leitura do
  disco presa (pasta do log numa unidade de rede) não segura a regra dos 15 s sem leitura.
- (agente, da segunda revisão) A leitura ao vivo é a da última linha inteira na ordem do arquivo (com o relógio do PC
  voltando no meio, horário de verão ou acerto do Windows, a última linha continua sendo a mais nova), e só conta como
  nova quando a data e a hora dessa linha mudam (o arquivo crescendo com a mesma última linha lida não é leitura).
  Temperatura de 0 °C ou menos (sensor sem leitura) conta como sem temperatura. Um CSV com a data de modificação mais
  de 2 s no futuro (o relógio estava adiantado e voltou) não conta como o log sendo gravado nem esconde o log de
  verdade.
- Para o FurMark (mata a árvore) se a temperatura da GPU chegar a 90 °C ou o hotspot a 105 °C, ou se o log parar de
  ser atualizado por 15 s (sem temperatura não tem como vigiar). O estado fica "parado por temperatura" (ou "parado:
  o log do HWiNFO parou") com o valor lido.
- Limites como constantes nomeadas em `src/domain/`, testadas; ficam marcados "(agente)".

## Resultado
- Concluído: a pontuação lida do `_scores.csv` (como o botão do app) volta no `estado_da_bateria` e o app avisa a
  tela: se a Nova rodada estiver aberta no passo do FurMark, o resultado entra como o do botão "Rodar o FurMark"; senão
  fica achável pela procura de arquivos de hoje. Nada é salvo como rodada sem a pessoa salvar.

## App
- Desligar a chave cancela o pedido em andamento (janela aberta ou FurMark rodando), como o `cancelar_teste`
  (`chaveDesligada`, chamado ao salvar o perfil; decisão do orquestrador depois da 2ª revisão).
- Configurações, no cartão "Claude (MCP)": a chave "O Claude pode pedir testes" (Switch do shadcn), desligada por
  padrão, guardada no perfil (campo novo opcional, sem mudar o formato congelado: perfil da 1.0 continua lendo). Texto:
  o que o Claude pode pedir (só o FurMark, com confirmação no app a cada vez, e para sozinho por temperatura).
- Janela de confirmação nativa (`dialog.showMessageBox` com a janela do app como dona), botão padrão "Recusar".
- Log sem dados pessoais (sem caminho), como o resto do app.

## Testes e conferência
- Unitários: protocolo (token errado, ação fora da lista, linha grande, JSON quebrado), estado, regras de parada por
  temperatura e log parado, leitura do fim do CSV do HWiNFO, guias, chave desligada, app fechado no servidor.
- Fim a fim (orquestrador): servidor MCP com um app falso no pipe (o mesmo módulo do app, com o FurMark e a janela
  trocados por falsos): pedir, aguardar confirmação, rodar, parar por temperatura com um log sintético subindo.
- Não roda o FurMark de verdade sem a pessoa: a conferência com o FurMark real fica pro usuário.
