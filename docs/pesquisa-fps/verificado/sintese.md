# Síntese da pesquisa de FPS (7 jogos, verificada em 2026-12-09)

Base: os arquivos `<jogo>.verificado.json` desta pasta. O app tem 87 placas: 83 dedicadas e 4 integradas.
As integradas só contam em 1080p.

Termos usados aqui:
- **Firme:** 3 ou mais fontes independentes. `estimativa: false`.
- **Estimativa:** 1 ou 2 fontes. `estimativa: true`.
- **Vazio:** nenhuma fonte.

## 1. Tabela por jogo

### O que o verificador fez com as fontes do ChatGPT

| Jogo | Conferidas | Confirmadas | Corrigidas | Derrubadas | Novas | Total final |
|---|---|---|---|---|---|---|
| Cyberpunk 2077 | 143 | 135 | 8 | 0 | 157 | 300 |
| PUBG | 105 | 105 | 0 | 0 | 34 | 139 |
| CS2 | 90 | 90 | 0 | 0 | 315 | 405 |
| Death Stranding | 92 | 92 | 0 | 0 | 137 | 229 |
| Fortnite | 16 | 11 | 5 | 0 | 78 | 94 |
| Warzone | 4 | 3 | 1 | 0 | 123 | 127 |
| Minecraft | 2 | 2 | 0 | 0 | 0 | 2 |
| **Soma** | **452** | **438** | **14** | **0** | **844** | **1296** |

Nenhuma fonte foi derrubada. Nenhum número era inventado.
As 14 correções foram pequenas: arredondamento, preset errado (Low no lugar de High) ou URL com erro de digitação.
O caso mais sério foi o da RX 580 no Cyberpunk: era o envio isolado de um leitor. Foi trocado pelo número da redação.

### Placas por resolução (firme / estimativa / vazio)

| Jogo | 1080p | 1440p | 4K |
|---|---|---|---|
| Cyberpunk 2077 | 23 / 40 / 24 | 19 / 35 / 33 | 2 / 37 / 48 |
| PUBG | 0 / 49 / 38 | 0 / 38 / 49 | 0 / 39 / 48 |
| CS2 | 25 / 39 / 23 | 24 / 35 / 28 | 18 / 39 / 30 |
| Death Stranding | 15 / 23 / 49 | 14 / 23 / 50 | 10 / 24 / 53 |
| Fortnite | 0 / 30 / 57 | 0 / 30 / 57 | 0 / 30 / 57 |
| Warzone | 0 / 33 / 54 | 0 / 32 / 55 | 0 / 32 / 55 |
| Minecraft | 0 / 0 / 87 | 0 / 2 / 85 | 0 / 0 / 87 |

Leitura rápida:
- Só CS2, Cyberpunk e Death Stranding têm números firmes.
- PUBG, Fortnite e Warzone ficam inteiros com o selo "estimativa".
- Minecraft não tem dado útil. Os 2 números são de 2022 e o teste estava limitado pela CPU.

Ressalvas que valem para o app:
- **Fortnite:** quase tudo vem do preset High da Tom's Hardware, que é mais leve que o Épico pedido. O FPS tende a sair alto demais.
- **Warzone:** os dados são do Warzone 2.0 (2022–2023), em preset Ultra/Extreme. O jogo atual roda em outro motor.
- **CS2:** mistura duas bancadas. A cena da TechPowerUp dá de 30% a 60% mais FPS que a demo da ComputerBase.
- **Cyberpunk:** mistura o patch 1.x (2020–2022) com o 2.0 (comparação de gerações de 2023), que é mais pesado.
  A GTX 1070 e a RTX 2070 só têm números do 2.0.

## 2. Lacunas graves para o público brasileiro

Número de fontes por placa popular (1080p/1440p/4K; "-" = sem número):

| Placa | Cyberpunk | PUBG | CS2 | Death Str. | Fortnite | Warzone | Minecraft |
|---|---|---|---|---|---|---|---|
| GTX 1650 | - | 1/1/- | - | - | - | - | - |
| GTX 1660 SUPER | 3/-/- | 2/1/- | 3/2/2 | 3/3/2 | - | - | - |
| RTX 2060 | 4/4/1 | 1/-/1 | 3/3/2 | 4/4/3 | - | - | - |
| RTX 3050 8 GB | 1/1/1 | 1/1/- | 3/3/2 | - | - | 1/1/1 | - |
| RTX 3060 12 GB | 5/5/2 | 1/1/1 | 5/4/4 | 1/1/1 | - | 2/2/2 | - |
| RTX 3060 Ti | 4/4/2 | 1/1/1 | 4/4/4 | 1/1/1 | - | 1/1/1 | - |
| RTX 4060 | 3/3/1 | 1/1/1 | 4/4/4 | - | 1/1/1 | - | - |
| RTX 4060 Ti 8 GB | 2/2/1 | 1/1/1 | 3/3/3 | - | 1/1/1 | - | - |
| RTX 5060 | 2/2/- | - | 1/1/1 | - | 1/1/1 | - | - |
| RX 580 | 3/1/1 | 2/2/1 | 2/1/1 | 3/3/1 | - | - | - |
| RX 6600 | 4/4/1 | 1/1/- | 3/3/2 | 1/1/- | - | 1/1/1 | -/1/- |
| RX 6650 XT | 2/2/1 | 1/1/1 | 2/2/2 | - | - | 1/1/1 | - |
| RX 7600 | 3/3/1 | 1/1/1 | 5/5/5 | - | 1/1/1 | - | - |
| RX 9060 XT 8/16 GB | 1/1/- | - | 1/1/1 | - | 1/1/1 | - | - |
| Arc B580 | 1/1/- | - | 1/1/1 | - | 1/1/1 | - | - |

As mais graves, em ordem:
1. **GTX 1650:** é talvez a placa mais comum no Brasil e só tem um número (PUBG, 1080p e 1440p).
   Faltam Cyberpunk, CS2, Fortnite e Warzone.
2. **Minecraft:** nenhuma placa popular tem número em 1080p. Os grandes sites não testam o Minecraft vanilla.
3. **Fortnite e Warzone com placas de entrada antigas:** GTX 1660 SUPER, RTX 2060 e RX 580 não têm nada nos dois.
   Para o Fortnite faltam também a RTX 3060 e a RX 6600, que são muito comuns.
4. **Placas novas com uma fonte só:** RTX 5060, RX 9060 XT e Arc B580. Elas aparecem em CS2, Cyberpunk e Fortnite,
   mas sempre com uma bancada só (TechSpot ou TechPowerUp).
5. **PUBG:** nenhuma placa chega a 3 fontes. Quase tudo vem da ComputerBase.

## 3. Proposta: estimar o FPS onde falta número, sem inventar

### Ideia

O FPS de uma placa num jogo é o produto de duas partes:
- **O peso do jogo** (a "âncora"): quanto o jogo exige naquele preset e naquela resolução.
- **A força da placa** (o "índice"): quanto a placa rende em relação às outras, na média de muitos jogos.

Em logaritmo, isso fica: `log FPS(jogo, placa) = âncora(jogo) + índice(placa)`.

### Passo a passo

1. **Índice por placa e por resolução.** É uma média geométrica de reviews com muitos jogos.
   A fonte principal sugerida é a tabela "GPU Benchmarks Hierarchy" da Tom's Hardware (seção 4).
   Para as placas antigas, que não estão nela, usar a página "Relative Performance" dos reviews da TechPowerUp.
2. **Âncora do jogo, calibrada com os números reais.** Para cada bancada (mesma fonte e mesmo artigo), calcular
   `âncora = mediana(log FPS medido − log índice)` nas placas que a bancada mediu.
   Usar a bancada, e não a mediana já misturada da placa. Assim o desvio próprio de cada bancada se cancela.
3. **Estimativa.** `FPS = exp(âncora + log índice da placa)`. Com mais de uma bancada, usar a mediana.
4. **Cyberpunk medido pelo usuário.** Quando o usuário roda o Cyberpunk no próprio PC, isso vira uma segunda estimativa:
   `FPS(jogo) = FPS Cyberpunk do usuário × mediana(FPS jogo / FPS Cyberpunk)` das placas que têm os dois números.
   A estimativa final é a média geométrica das duas. Essa medição já inclui a CPU e a RAM do usuário.
5. **Faixa.** Mostrar `estimativa ÷ 1,22` até `estimativa × 1,22`. Na validação, essa faixa contém o número real
   em 81% a 89% dos casos.
6. **Selo.** Sempre "estimativa", com a frase "calculado, não medido". Nunca misturar com número publicado.
   Se existir número publicado, ele vence.
7. **Quando não estimar:**
   - Integradas (Vega): o preset é outro e não há âncora.
   - Minecraft: o FPS depende da CPU. Não há âncora confiável.
   - Placa fora do índice.
   - Jogo sem pelo menos 3 placas medidas na bancada usada como âncora.
8. **Teto da CPU.** Em 1080p, no CS2 e em placas topo de linha, o número publicado é limitado pela CPU do teste
   (7950X3D/9800X3D). O app não deve passar do maior FPS publicado para aquele jogo e resolução.

### Validação cruzada (erro esperado)

Em cada teste, tirei um número real, estimei ele sem usá-lo e comparei. Só placas dedicadas, sem o Minecraft.
"Erro" é `estimado / real − 1`. "p80" quer dizer que 80% dos casos erram menos que esse valor.

| Variante | Res. | Casos | Erro mediano | p80 | Dentro de ±15% | Dentro de ±25% |
|---|---|---|---|---|---|---|
| A. Índice dos outros 5 jogos + âncora pela mediana misturada | 1080p | 266 | 12,5% | 20,0% | 61% | 89% |
| | 1440p | 241 | 10,5% | 21,4% | 66% | 85% |
| | 4K | 218 | 10,7% | 17,9% | 68% | 92% |
| B. Igual a A, mas com a âncora numa placa só (RTX 3060) | 1080p | 233 | 12,5% | 23,1% | 57% | 83% |
| | 1440p | 208 | 11,3% | 24,5% | 61% | 80% |
| | 4K | 187 | 11,8% | 23,0% | 61% | 86% |
| **C. Âncora por bancada** (passo 2, por medição) | 1080p | 476 | **9,7%** | **18,7%** | 70% | 91% |
| | 1440p | 426 | **10,0%** | **18,1%** | 73% | 91% |
| | 4K | 329 | **9,1%** | **15,8%** | 78% | 93% |
| D. Índice externo (Tom's, 44 placas) + âncora calibrada | 1080p | 153 | 8,8% | 16,7% | 76% | 94% |
| | 1440p | 153 | 7,9% | 17,2% | 73% | 90% |
| | 4K | 138 | 13,0% | 25,1% | 57% | 79% |
| E. Só o Cyberpunk da própria placa ("medido pelo usuário") | 1080p | 170 | 10,4% | 22,4% | 65% | 84% |
| | 1440p | 147 | 11,6% | 20,8% | 65% | 85% |
| | 4K | 115 | 12,7% | 21,4% | 57% | 86% |
| F. Média de A e E | 1080p | 170 | 11,2% | 20,3% | 68% | 86% |
| | 1440p | 147 | 9,4% | 18,2% | 71% | 86% |
| | 4K | 115 | 11,4% | 18,1% | 67% | 92% |

O que os números dizem:
- **Erro típico de 8% a 12%.** Em 4 de 5 casos, o erro fica abaixo de 16% a 25%. Não há viés: o erro mediano com sinal fica perto de 0%.
- **Calibrar com várias placas é melhor que com uma só** (A contra B). A âncora numa placa só põe todo o ruído dela na conta.
- **Calibrar por bancada é a maior melhora** (C contra A): o p80 cai de cerca de 21% para cerca de 18%.
- **O índice externo da Tom's** é o melhor em 1080p e 1440p (D). Em 4K ele piora, porque a lista de jogos de 2026 da Tom's
  estoura os 8 GB de VRAM em 4K.
  Atenção: o Fortnite usa a própria bancada da Tom's, então esse resultado sai otimista. Sem o Fortnite, o
  erro mediano do D em 1080p e 1440p fica entre 5% e 14%, conforme o jogo (o CS2 é o pior).
- **O Cyberpunk do usuário sozinho erra mais que o índice** (E). Misturado com o índice, ajuda pouco em 1440p e 4K (F).
  Ele vale mais pelo que o índice não vê: a CPU, a RAM e o clock da placa do usuário.
- **Onde mais erra:**
  - CS2, porque as duas bancadas diferem muito. Exemplo: RX 7600, real 121, estimado 193 em 1080p.
  - Cyberpunk, por causa do patch 2.0. Exemplo: GTX 1070, real 16,2, estimado 28,4 em 1440p.
  - Placas de 8 GB em 4K.
  Esses erros são de mistura de bancada ou de versão do jogo. Não são falhas do método. A âncora por bancada corrige a maior parte.
- **Por família, o erro é parecido:** GTX 10/RX 500 de 9% a 12%; RTX 50/RX 9000/Arc B de 10% a 15%; o resto de 10% a 13%.

Recomendação: usar C (âncora por bancada) com o índice D onde ele existe. Usar o índice interno ou o da
TechPowerUp para as placas que a Tom's não cobre. Somar o Cyberpunk do usuário quando houver. Mostrar a faixa de ±22%.

## 4. O que falta pesquisar para o método funcionar

1. **Índice principal (confirmado, abre e a tabela em HTML é legível):**
   Tom's Hardware, GPU Benchmarks Hierarchy 2026, tabela "Rasterization":
   https://www.tomshardware.com/reviews/gpu-hierarchy,4388.html
   - Traz 48 placas, com FPS médio (média geométrica de 11 jogos) em 1080p, 1440p e 4K Ultra.
   - Já extraí e casei com os nomes do app (44 placas): `../fps-sintese/indice_toms.json`.
   - Faltam 4 SUPER por diferença de maiúscula ("Super" contra "SUPER"). É fácil corrigir.
   - **Não cobre** GTX 10 e 16, RTX 20, RX 500 e 5000, nem a Arc A.
2. **Índice das placas antigas:** TechPowerUp, página "Relative Performance" de cada review.
   - Exemplo confirmado: https://www.techpowerup.com/review/zotac-geforce-rtx-5060-solo-8-gb/33.html
     (resumo de cerca de 25 jogos sem RT, em 3 resoluções).
   - Os gráficos são imagens, por exemplo
     https://tpucdn.com/review/zotac-geforce-rtx-5060-solo-8-gb/images/relative-performance-1920-1080.png.
     Precisam ser lidos e registrados.
   - Para a GTX 1650, a GTX 1060, a RX 580 e a RTX 2060, é preciso achar um review da TechPowerUp de placa de
     entrada que ainda as compare, por exemplo os da RX 6500 XT ou da RTX 3050. Ligar com a Tom's pelas placas em comum.
   - A página de specs da TechPowerUp (gpu-specs) não traz o bloco de desempenho relativo no HTML. Não usar.
3. **Alternativas que bloquearam o acesso (403); abrir à mão:**
   - 3DCenter, índice de desempenho FullHD/4K:
     https://www.3dcenter.org/artikel/fullhd-ultrahd-performance-ueberblick-2012-bis-2025
   - PCGH, Rangliste GPU:
     https://www.pcgameshardware.de/Grafikkarten-Grafikkarte-97980/Specials/Rangliste-GPU-Grafikchip-Benchmark-1174201/
   - A PCGH também tem o teste de Warzone com 35 placas, apontado pelo verificador.
4. **Âncoras que faltam:**
   - Um teste de Fortnite no preset Épico, com várias placas.
   - Um teste do Warzone atual (motor novo).
   - Uma bancada de PUBG que não seja a ComputerBase.
   - Qualquer número medido da GTX 1650 em CS2, Fortnite ou Warzone.
5. **Minecraft:** não há fonte de laboratório. A saída honesta é medir com os próprios usuários ou deixar sem número.
6. **Metadados no JSON:** dar a cada fonte um campo `bancada` padronizado (fonte + artigo + patch).
   - O CS2 já tem esse campo, os outros jogos não. O método C depende dele.
   - O Cyberpunk deve separar o patch 1.x do 2.0.

Scripts e dados desta síntese:
- `docs/pesquisa-fps/verificado/resumo.py`: contagens e lacunas.
- `docs/pesquisa-fps/verificado/valida.py`: validação cruzada das variantes A, B, E e F.
- `docs/pesquisa-fps/verificado/indice_toms.json`: índice da Tom's casado com os nomes do app.
- As variantes C e D rodaram como trechos avulsos sobre os mesmos dados (ainda sem arquivo próprio).
