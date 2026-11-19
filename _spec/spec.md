# Benchmaxxing v1: spec

Escrito pelo orquestrador em 2026-11-19. Quem coda lê só este arquivo (e `docs/` se quiser ver as
referências). Decisões do usuário: nota do vault `20 Projetos/Benchmaxxing.md`.

## O que é
App de desktop (Electron, depois) que compara rodadas de benchmark do PC (antes × depois), guarda o
histórico, dá nota por peça e geral (0 a 10.000), põe o PC num ranking de 15 builds prontas e estima
FPS em jogos. Público: quem monta e mexe no próprio PC (pasta térmica, SSD, BIOS, driver).

## O que é esta v1
- **Só a interface, rodando no navegador** (`npm run dev`), com **dados de exemplo**. Nada de
  importador real, nada de Electron ainda.
- Todo dado de exemplo aparece com o selo **EXEMPLO** (pequeno, no canto do painel), pra ninguém
  achar que é medição real.
- Estruturar o código pra virar Electron sem refazer: a interface fala com uma interface
  `Plataforma` (ver Arquitetura); nesta v1 só existe a implementação do navegador.

## Stack
- Vite + React 18 + TypeScript (strict). CSS puro com variáveis (um `tokens.css` + CSS por tela,
  ou CSS Modules). **Sem** biblioteca de UI, sem Tailwind, sem biblioteca de ícones (nada de
  Lucide/Feather/Heroicons).
- Fontes locais via `@fontsource/bungee` e `@fontsource/rubik` (400, 500, 700), pra funcionar
  offline no Electron depois.
- Gráficos em SVG feito à mão (são poucos e simples). Sem biblioteca de gráfico.
- Scripts: `dev`, `build`, `typecheck` (`tsc --noEmit`), `lint` (ESLint com regras padrão de
  React + TS).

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
`Plataforma` (assíncrona): `lerArquivo(arquivo)`, `podeRodarPrograma(): boolean` (navegador =
false), `lerSpecsDoPc(): Promise<Specs | null>` (navegador = null → usa exemplo),
`salvarRodada(r)`, `listarRodadas()`. No navegador, salvar/listar ficam em memória (pode usar
`localStorage` com try/catch).

### Tipos (`domain/tipos.ts`)
- `Peca = { tipo: 'cpu'|'gpu'|'armazenamento'|'ram'|'fonte'|'placa'; nome: string; detalhes: Record<string,string> }`
- `Specs = { cpu, gpu, placa, fonte (watts, certificacao), ram (gb, mhz, modulos, ddr: 'DDR4'), armazenamento[] (nome, tipo: 'NVMe'|'SATA SSD'|'HD', gb) }`
- `ResultadoBench = { bench: 'cinebench2024'|'cpuz'|'furmark2'|'crystaldiskmark'|'hwinfo'|'cyberpunk'; origem: 'importado'|'digitado'; valores: Record<string, number>; arquivo?: string }`
- `Rodada = { id, data (ISO), nome, condicoes: Condicoes, resultados: ResultadoBench[], completa: boolean }`
- `Condicoes = { gabineteFechado, planoEnergia, versaoDriverGpu, perfilBios, ambienteC?: number, programasFechados }`
- `NotaPeca = { tipo, nota: number (0..10000), peso: number, explicacao: string }`
- `Build = { id, nome, faixa: 'entrada'|'médio'|'alto'|'entusiasta'|'topo', pecas: Peca[], nota: number, fontes: string[] }`
- `FpsFaixa = { jogo, resolucao: '1080p'|'1440p'|'4K', preset: string, min: number, max: number }`

### Nota (`domain/nota.ts`)
Nota geral = soma de (peso × nota da peça) ÷ soma dos pesos, arredondada, de 0 a 10.000.
Pesos **provisórios** (mostrar na tela que são provisórios): CPU 25, GPU 30, armazenamento 10,
RAM 10, fonte 5, placa-mãe 5, temperatura 15. Função pura, com os pesos exportados.

## Tokens (paleta "Oficina à noite", escolhida pelo usuário)
| Token | Valor | Uso |
|---|---|---|
| `--bg` | `#12151B` | fundo do app |
| `--panel` | `#1A1F27` | painéis |
| `--line` | `#2A303A` | fios e bordas |
| `--fg` | `#E8E4D8` | texto |
| `--muted` | `#9AA0AA` | texto secundário |
| `--hi` | `#F2C230` | placar, pontuação, sua linha, aba ativa (só isso) |
| `--hi-fg` | `#14161B` | texto sobre o amarelo |
| `--acc` | `#6FA8DC` | número da posição, destaques secundários |
| `--r1` | `#D2483E` | rodada 1 / "antes" |
| `--r2` | `#4C7BE0` | rodada 2 / "depois" |
| `--ok` `--aviso` `--erro` | `#5FB37A` `#E0A43A` `#E0605A` | estado (semântico, não é acento) |

- App só escuro (é a direção), mas declarar `color-scheme: dark`.
- Fontes: **Bungee** só no placar (posições, nomes no placar), na pontuação grande e no número de
  nota de cada peça. **Rubik** em todo o resto. `font-variant-numeric: tabular-nums` em todo número.
- Raio 6 px em painel, 4 px em controle. **Sem sombra**, sem degradê, sem brilho/glow, sem neon,
  sem emoji, sem ícone de biblioteca. Destaque por tamanho e cor chapada.
- Números no formato pt-BR (`7.482`, `+6,1%`).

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
   CrystalDiskMark (importar TXT), Cyberpunk 2077 (opcional, **fora da nota**, importar
   summary.json; usado pra conferir o FPS estimado). Cada item: nome, o que mede, estado
   (pendente / importado / digitado), uma área de soltar arquivo ("Solte o arquivo aqui ou
   clique pra escolher") e o botão "Digitar resultado" que abre um formulário com os campos do
   programa (Cinebench: pontos multi, pontos single; CPU-Z: single, multi; FurMark 2: pontos,
   FPS médio; CrystalDiskMark: leitura e escrita sequencial e 4K em MB/s; Cyberpunk: FPS médio,
   mínimo, preset, resolução). Na v1, soltar arquivo só marca como "importado (exemplo)".
3. **Concluir.** Resumo do que foi feito; se faltar teste: o mesmo aviso de nota afetada; botão
   "Calcular nota" leva pra aba Nota.

Campos: número só aceita dígitos e vírgula (bloquear letra ao digitar e ao colar), limite de 7
dígitos; texto com `maxLength` 60; preset e resolução como `<select>`.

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
