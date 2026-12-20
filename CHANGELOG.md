# Changelog

Todas as mudanças que importam no Benchmaxxing ficam aqui, da mais nova para a mais velha.

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/), e as versões seguem o [Versionamento Semântico](https://semver.org/lang/pt-BR/):

- **MAJOR** (`1.0.0`, `2.0.0`): mudança que quebra o que já existia, por exemplo um formato de rodada salva que a versão anterior não lê.
- **MINOR** (`0.3.0`, `0.4.0`): coisa nova que não quebra nada (tela, importador, recurso).
- **PATCH** (`0.3.1`): só correção.

Enquanto o app for beta, a versão fica em `0.x`. A `1.0.0` sai quando ele medir de verdade: app de desktop no Electron, importadores dos programas da bateria e a base de peças com as notas reais.

Cada versão tem uma tag no git (`v0.3.0`), e o número fica no `package.json` e aparece no app.

## [Não lançado]

## [1.5.0] - 2026-12-20

MCP que conduz a bateria (1.5.0): com a sua permissão, o Claude pede o FurMark 2 pelo app, que pergunta a cada teste e para sozinho por temperatura. CPU-Z e CrystalDiskMark seguem guiados.

### Adicionado
- **4 ferramentas novas no MCP local:** `estado_da_bateria` (o app está aberto? a chave está ligada? o FurMark 2 está instalado? o log do HWiNFO está sendo gravado, com a última temperatura da GPU e o hotspot; o pedido em andamento com o horário: aguardando confirmação, recusado, rodando com a temperatura atual, concluído com os pontos, parado por temperatura, cancelado ou erro; e a lista fixa de testes, com quem roda cada um), `pedir_teste` (só `"furmark"`: o app confere a chave, o FurMark instalado, o log do HWiNFO vivo, que não há outro teste rodando (outro FurMark ou a bateria do Blender) e que a placa de vídeo não está já perto do limite da parada, abre a janela de confirmação e responde na hora com o id do pedido), `cancelar_teste` (fecha a janela de confirmação ou mata a árvore do FurMark, como o botão Cancelar) e `guia_do_teste` (`cpuz`, `crystaldiskmark` ou `hwinfo`: o passo a passo com os mesmos textos dos tutoriais do app e a versão do programa da última rodada). As 5 ferramentas de leitura da 1.4.0 não mudam. Com o app fechado, `pedir_teste` e `cancelar_teste` dizem "Abra o Benchmaxxing no PC pra o Claude pedir testes."; `estado_da_bateria` responde que o app está fechado (com a mesma frase e a lista de testes) e `guia_do_teste` funciona igual. **Já tinha a extensão da 1.4.0?** Clique em **Ligar ao Claude** de novo pra instalar a versão nova: o Claude Desktop guarda uma cópia da extensão, e a da 1.4.0 só tem as ferramentas de leitura.
- **Confirmação a cada teste, em três camadas:** a permissão do próprio Claude; a chave **O Claude pode pedir testes** no cartão "Claude (MCP)" das Configurações (Switch, desligada por padrão, guardada no perfil); e uma janela do app a cada pedido, "O Claude pediu pra rodar o FurMark 2 (60 s em tela cheia). Rodar agora?", com **Recusar** como padrão e no Esc. Sem o clique em Rodar, nada roda, e desligar a chave cancela o teste que o Claude tiver pedido (a janela fecha ou o FurMark é fechado). O FurMark roda com o caminho e os argumentos fixos de sempre (OpenGL, 1920×1080, 60 s), e o do Claude e o do botão "Rodar pelo app" nunca rodam juntos.
- **Parada por temperatura:** durante o FurMark pedido pelo Claude, o app lê o fim do log do HWiNFO a cada 2 s (só o cabeçalho e o fim do arquivo, com o leitor de sempre) e fecha o FurMark se a GPU chegar a 90 °C, o hotspot a 105 °C ou o log ficar 15 s sem linha nova com a temperatura. Sem o log do HWiNFO sendo gravado (arquivo de hoje na pasta do log, atualizado há menos de 15 s), o pedido nem começa.
- **Resultado:** concluído, a pontuação do `_scores.csv` volta no `estado_da_bateria`; se a Nova rodada estiver aberta no FurMark, o resultado entra como o do botão "Rodar o FurMark"; senão fica achável pela procura de arquivos de hoje. Nada é salvo como rodada sem você salvar.
- **Canal local entre o Claude e o app aberto:** o app cria um named pipe do Windows com nome aleatório (sem porta de rede) e grava `%APPDATA%\Benchmaxxing\mcp\ponte.json` com o pipe e um token aleatório; apaga o arquivo ao fechar. Cada pedido é uma linha JSON (até 16 KB) autenticada com o token (um HMAC; o token em si nunca passa pelo pipe), conferida em tempo constante, e só as ações da lista; pedido torto nunca derruba o app. O app assina cada resposta com o token, e o servidor MCP só confia numa resposta assinada e só repassa ao Claude as frases fixas do app e os números conferidos (nunca texto livre vindo do pipe); um `ponte.json` velho (do app que caiu) conta como o app fechado. Parar o teste nunca espera a vez, e uma leitura presa no disco não trava o canal. O log do app não leva caminhos.

### Mudado
- O texto do cartão "Claude (MCP)" e a descrição da extensão `.mcpb` dizem que, com a chave ligada, o Claude também pode pedir o FurMark 2. O perfil ganha o campo opcional `claudePodePedirTestes` (sem ele, a chave fica desligada): os formatos congelados da 1.0 não mudam e o perfil da 1.0 continua lendo.

## [1.4.0] - 2026-12-19

MCP local, só de leitura (1.4.0): quem tem o Claude pergunta sobre o próprio PC sem chave de API.

### Adicionado
- **Servidor MCP local, só de leitura:** o Claude Desktop e o Claude Code leem os dados do Benchmaxxing por 5 ferramentas: `resumo_do_pc` (peças, a nota atual como no Ranking, a nota de cada item com peso e selo, a posição no placar, quantas rodadas e a data da última), `listar_rodadas` (da mais nova pra mais velha, até 50), `comparar_rodadas` (duas rodadas, ou a primeira e a última da mesma bateria, com a variação de cada teste e das notas; Clássica e Blender saem com o aviso do Comparar e só o que dá pra comparar), `detalhes_da_rodada` (o mesmo contexto das dicas com IA: números, condições, avisos, ressalvas e as diferenças pra anterior) e `pecas_compativeis` (os candidatos de upgrade da base, com o motivo). Todas marcadas como só leitura: o servidor não grava nada, não usa a internet e nunca manda as iniciais, nomes de arquivo nem caminhos de pasta. Sem o resumo, a resposta diz "Abra o Benchmaxxing uma vez no PC para o Claude ver os dados.".
- **Cartão "Claude (MCP)" nas Configurações**, abaixo das dicas com IA: o botão **Ligar ao Claude** abre a extensão `.mcpb` (o Claude Desktop mostra a janela de instalação, e cada ferramenta pede a permissão dela no Claude) e, pro Claude Code (precisa do Node.js instalado), o comando `claude mcp add` num campo de leitura com o botão Copiar (caminho com `$`, crase ou `%`, que o terminal troca dentro das aspas duplas: também a forma do PowerShell, com aspas simples). No navegador, o cartão diz "Disponível no app de desktop.".
- **Resumo pro Claude:** o app de desktop grava `%APPDATA%\Benchmaxxing\mcp\resumo.json` ao abrir e a cada perfil ou rodada salva, atualizada ou excluída (escrita atômica; com o arquivo preso por outro programa, tenta de novo algumas vezes e, se não der, apaga o resumo velho pra o Claude não ver uma rodada já excluída, e grava de novo daqui a pouco; a falha vai pro log). O resumo leva o perfil e as rodadas sem a pasta do log, os nomes de arquivo e a série do HWiNFO. O servidor lê esse arquivo a cada chamada e nunca abre o banco. Os formatos congelados da 1.0 não mudam.

### Mudado
- O empacotamento (`npm run package` e `npm run make`) gera antes o servidor MCP e a extensão (`npm run mcp`), e o zip leva os dois em `resources/` (`benchmaxxing.mcpb` e `server/index.cjs`), cada um com o `THIRD_PARTY_NOTICES.txt` das bibliotecas do servidor (o texto da licença de cada uma).

## [1.3.0] - 2026-12-19

Builds AM5 e Intel no Ranking: o placar da bateria Clássica passa de 15 para 21 builds de PC comum (mais a Threadripper).

### Adicionado
- **6 builds com DDR5 no Ranking:** AM5 com vídeo integrado (Ryzen 5 8600G, Radeon 760M), AM5 com RX 9060 XT (Ryzen 5 7600), AM5 com RX 9070 XT (Ryzen 7 7800X3D), Intel com RTX 5060 (Core Ultra 5 245K), Intel com RTX 5070 (Core Ultra 7 265K) e Intel com RTX 4090 (Core Ultra 9 285K). Cada uma entra na posição da nota dela, entre as de hoje; as notas das builds que já existiam não mudam. Com mais builds, a posição do seu PC no placar muda (o PC de exemplo passa de 6º de 17 para 10º de 23).

### Mudado
- O placar Blender continua com as 16 builds dele: a base Blender ainda não tem os processadores AM5 nem os Core Ultra 200S.

## [1.2.0] - 2026-12-19

Detecção de PCs AM5 e Intel: com a base da 1.1.0, os nomes que o Windows dá aos Ryzen AM5, aos Core Ultra 200S e às placas AM5 e LGA1851 já casam com a base; esta versão acerta o tipo da memória.

### Mudado
- **Tipo de memória pelo processador:** num AM5, num Core Ultra 200S (LGA1851) ou num Threadripper sTR5 a memória é DDR5; num AM4 ou LGA1200, DDR4. Na leitura das peças pelo Windows, quando ele não informa o tipo, a leitura não cai mais em DDR4 num PC AM5. No Meu PC e na boas-vindas, o campo Tipo da memória começa no tipo do processador e avisa "Este processador só usa DDR5." quando o escolhido não combina; a linha da RAM também avisa quando o processador foi trocado ou o perfil foi gravado com o tipo errado (a memória não muda sozinha, porque a velocidade é a da memória antiga). LGA1700 aceita os dois e continua com o que o Windows ou você disser. Nenhuma nota muda: a nota da RAM não usa o tipo.

### Adicionado
- Testes com os nomes que o Windows dá aos Ryzen 7000, 8000 e 9000, aos Core Ultra 200S, aos vídeos integrados deles e às placas AM5 e LGA1851.

## [1.1.0] - 2026-12-18

A base de peças ganha a AM5 inteira, os números que faltavam nos Core Ultra 200S e os SSDs PCIe 5.0, e a placa-mãe dos PCs Intel passa a ter nota.

### Adicionado
- **Processadores AM5 na base:** os 93 Ryzen AM5 de desktop que faltavam (7000, 8000, 9000, PRO, GE, os refresh 8x05 e 8x95 e os Ryzen AI 400 de desktop), com a ficha da AMD (núcleos, threads, TDP e TjMax). 21 têm single e multi do CPU-Z Bench 17.01.64 e 7 só o multi, todos do ranking do CPU-Z Validator (fonte única); os outros entram só com a ficha, e a nota sai do CPU-Z que você roda. O 9950X3D e o 9950X3D2 continuam como estavam (são as âncoras): nenhuma nota de PC AMD que já estava na base muda. A base passa de 430 para 523 processadores.
- **Vídeo integrado dos AM5:** 41 com FurMark 2 (36 Radeon de 2 CUs e 5 Radeon 780M, 760M e 740M). Os de 2 CUs com poucos envios usam a mediana do mesmo chip (566,5 nos Ryzen 7000 e 569 nos 9000), marcada como estimativa. O Core Ultra 9 285K também ganha FurMark. São 135 vídeos integrados com FurMark (eram 93).
- **Core Ultra 200S com o CPU-Z Validator:** o ranking do validador passa a contar como uma fonte também nos Intel, como já contava nos AMD. 12 dos 24 processadores LGA1851 têm CPU-Z (eram 6), 8 deles com single e multi. Ganharam número 6 processadores: o 265K e o 265F com single e multi, e o 285, o 265, o 230F e o 225 só com multi.
- **19 SSDs PCIe 5.0 de 1 e 2 TB** (Samsung 9100 PRO 2 TB, WD_BLACK SN8100, Crucial T705, T710, T700 e P510, Kingston FURY Renegade G5, Corsair MP700, Seagate FireCuda 540 e outros). A base passa de 71 para 90 discos, 23 deles PCIe 5.0.
- **Nota da placa-mãe nos PCs Intel:** 31 chipsets com fator, da LGA1851 (Z890 0,97, B860 0,92, H810 0,74) à LGA1151 (Z390 0,64 a H110 0,40), pela mesma régua das AMD (PCIe na placa de vídeo e no M.2 ligado ao processador, overclock, linhas do chipset), cada um com a frase do que a Intel diz na ficha. Nos 500 da LGA1200, a frase avisa que com processador de 10ª geração a placa fica em PCIe 3.0. O app reconhece os nomes das placas Intel ("PRIME Z790-P", "B760M-A", "Z890I", "B760MX2-E D4", "H610TM-ITX").

### Mudado
- O chipset da placa tem de ser da marca do processador: um chipset AMD num PC Intel, ou o contrário, deixa a placa sem nota, com um texto que diz isso. Os chipsets Intel de estação de trabalho e corporativos (W880, W680, W580, W480, Q370, C246 e os outros W, Q e C) ficam sem nota, e os Intel fora da tabela (X299, X99 e os da LGA1150 e anteriores, como Z97, H81 e B85) também, com um texto que diz que esse chipset não tem nota. Se o chipset salvo é da outra marca e o nome da placa diz um da marca do processador, vale o do nome. O relatório também avisa quando o chipset não combina com o processador.
- O Select de chipset do Meu PC e da boas-vindas aparece também nos PCs Intel e mostra só os chipsets da marca do processador; quando o app não sabe a marca, mostra os das duas, agrupados (AMD primeiro), e mantém o chipset salvo. A tabela de chipsets da aba Nota mostra os AMD e os Intel.
- Pela mesma regra do validador, 5 processadores LGA1851 que já tinham número mudaram um pouco, porque o validador entrou como mais uma fonte: Core Ultra 5 225F de 753,9 para 754,45 no single e de 7238,5 para 7216,25 no multi (estimativa, 2 fontes); Core Ultra 7 265KF de 880,7 para 871,35 e de 15575 para 15446,5 (estimativa, 2 fontes); Core Ultra 9 285K de 898 para 894 e de 18855 para 18615 (estimativa, 2 fontes); Core Ultra 5 250K Plus de 845,05 para 844 no single (continua firme); Core Ultra 7 270K Plus de 907,3 para 900,15 no single e de 19173,85 para 19095,8 no multi, que passa a firme.
- Memória acima da especificação não conta também nos AMD: a LanOC do 8700G, do 8600G e do 9800X3D sai da média (fica o validador).
- Na bateria Blender, o vídeo integrado dos AM5 aparece como "só placa dedicada" (não é Vega).

## [1.0.0] - 2026-12-13

Sai o "beta": a base de peças ganha os processadores Intel, o formato dos dados congela e o app passa a ter um site de download público.

### Adicionado
- **Processadores Intel na base:** 337 modelos de desktop, da 6ª geração ao Core Ultra 200S Plus, com a ficha da Intel (soquete, núcleos, TjMax, TDP, memória e vídeo integrado). 66 deles têm a média pública do CPU-Z Bench 17.01.64, conferida fonte por fonte; os outros entram só com a ficha, e a nota sai do CPU-Z que você roda. Mais 258 vídeos integrados da Intel, 70 com FurMark 2.
- O app reconhece os nomes que o Windows e o CPU-Z mostram (ex.: "12th Gen Intel(R) Core(TM) i5-12400F"), usa o TjMax da Intel nos avisos, sugere upgrades do mesmo soquete nas dicas com IA e conhece os chipsets Intel na nota da placa-mãe.
- Site de download: https://jouberthalves.github.io/benchmaxxing-download/

### Mudado
- **Formatos congelados:** o banco, o `resumo.json` de cada rodada, o perfil e os dados da versão de navegador ficam presos por testes; daqui pra frente um formato só muda com migração que continue lendo os dados da 1.0.
- A chave das dicas com IA passa a ser cifrada pelas funções novas do Electron (as chaves já salvas continuam valendo).
- Sai o "beta" do app, do README e do site.

### Corrigido
- Acabamento do detector do Impeccable em 224 telas: palavra sozinha na última linha dos textos e outros detalhes.

## [0.15.0] - 2026-12-13

As dicas com IA aceitam outros provedores.

### Adicionado
- **Escolha do provedor das dicas com IA** em Configurações: Anthropic (Claude Opus 5.5), OpenAI (GPT-6.3 Astra) ou Google Gemini (Gemini 4 Carbon). Cada um tem a própria chave, cifrada no PC, com Salvar, Testar e Remover, o link de onde criar a chave, o modelo e o custo. A chave da Anthropic que já estava salva continua valendo.
- A dica salva na rodada mostra de qual provedor e modelo veio; "Pedir de novo" usa o provedor escolhido agora.
- O app avisa quando a chave colada é de outro provedor. Na OpenAI, o pedido sai com `store: false` (a OpenAI não guarda a conversa).

### Corrigido
- O contexto mandado pra IA levava as diferenças contra a média arredondadas a zero; agora vão em porcentagem.

## [0.14.0] - 2026-12-13

Avisos da rodada por regra, sem chave nenhuma, e dicas com IA, opcionais, no app de desktop.

### Adicionado
- **Avisos desta rodada** na Nota: hotspot da placa muito acima da temperatura dela (ou subindo desde a rodada anterior), processador perto do limite, condições diferentes da rodada anterior sem marcar em "o que mudou", temperatura ambiente faltando, RAM em um pente só ou abaixo da velocidade e rodada sem log do HWiNFO. Até 5 visíveis, do mais grave pro mais leve.
  - Classe A: "Usar mesmo assim" marca a rodada "com ressalva".
  - Classe B: "Já sei, não avisar de novo neste PC"; o aviso volta se piorar ou quando "o que mudou" marca aquela peça.
  - Classe C: "Entendi" só fecha na tela.
- O número de avisos de cada rodada na aba Rodadas.
- **Dicas com IA (opcional, só desktop):** em Configurações você cola a sua chave da API da Anthropic (fica cifrada no PC e nunca volta pra tela), testa e remove. Na Nota, "Pedir dicas com IA" manda um resumo da rodada, sem nomes de arquivo nem pastas, e traz até 3 dicas (o que viu, por que importa, o que fazer), o gargalo e um upgrade escolhido só entre as peças da base. A resposta fica salva na rodada, com "Pedir de novo". Usa o Claude Opus 5.5 e cobra na sua conta.

### Corrigido
- A comparação do disco com a média do modelo agora vem em duas linhas. **Sequencial** mostra o SSD em si: na média até ±5%, alerta só abaixo de −15%, com dica conforme o tipo (slot M.2, SATA, HD). **4K** depende também do processador e do Windows: na média até ±15% e sem alerta. Um NV3 com 5,9 mil de leitura não aparece mais "abaixo da média" por causa do 4K das máquinas de review.
- O app de desktop atualiza uma rodada já salva (ressalvas e dicas guardadas).

## [0.13.0] - 2026-12-13

Acabamento: a Bateria de testes passou no app inteiro, nos 7 temas, e o que ela achou foi corrigido. O relatório está em [`docs/bateria-0.13.md`](docs/bateria-0.13.md).

### Corrigido
- **Ponto decimal:** os campos de número aceitam o ponto, como o CPU-Z e o CrystalDiskMark mostram (559.6 não vira mais 5596), e colar "1.234,5" funciona.
- Formulários: cada campo com erro diz o que falta e o foco vai pro primeiro campo errado; o nome digitado em "+ Outro jogo" não se perde mais.
- Versão de navegador: com o app aberto em duas abas, uma não apaga mais as rodadas nem o perfil da outra.
- O nome padrão da rodada não repete depois de excluir uma ("Rodada 2" duas vezes).
- O app de desktop recusa perfil e rodada com valores absurdos mesmo sem passar pelo formulário.
- Teclado e leitor de tela: os diálogos devolvem o foco a quem os abriu, escolher ou remover peça e ligar ou desligar jogo não perdem o foco, a lista de abas não troca de tela só com as setas, os botões "Ver nota" têm o nome que aparece, e o painel do FPS estimado não lê a tabela inteira a cada clique.
- Contraste: o cabeçalho do Ranking na Cerejeira, as artes da Natureza e do Mangá em cima de texto, os nomes dos trechos do log, o vermelho do Mangá e o interruptor do Padrão passam de 4,5:1 (3:1 nos controles).
- Telas estreitas (375 px): a coluna de abas vira uma barra rolável, nada rola pro lado, o diálogo de jogos cabe na tela e as artes somem.
- Alvos de toque maiores nos botões, abas, opções e interruptores.
- PDF: texto comprido sem espaço quebra a linha em vez de sair da folha.
- App de desktop: Ctrl + / - / 0 e Ctrl + roda dão zoom; o launcher do Blender só roda se o arquivo for o original (SHA-256 conferido) e vier do site oficial.

## [0.12.1] - 2026-12-13

A bateria Blender conferida com o launcher de verdade, e um jeito de recomeçar a Nova rodada.

### Adicionado
- **Recomeçar rodada**, no topo da Nova rodada: com confirmação, para o que estiver rodando (o download ou a bateria do Blender, o FurMark), descarta o que você já fez na rodada e volta pro passo 1. As rodadas salvas não mudam.
- Na tela cheia do Blender, cada cena mostra quando está aquecendo e quando está renderizando ("Renderizando: 0:12 de 0:30").

### Corrigido
- O app reconhece o Blender 4.5.0 e as cenas já baixados: ao reabrir, o item do Blender vai direto pro plano, sem pedir o download de novo.
- O download do Blender e das cenas mostra quanto já baixou, em vez de uma barra sem número.
- Quando o Blender não acha a placa de vídeo escolhida, o aviso diz isso e pede pra conferir o driver.
- Depois de um download que parou no meio, o cartão diz só o que falta baixar.
- Os tempos da bateria Blender: "uns 5 min" (cada cena tem 30 s de render) em vez de "uns 7 min". O preparo também avisa que o Blender e as cenas ocupam cerca de 1,5 GB depois de baixar.

## [0.12.0] - 2026-12-11

Uma segunda bateria de testes, opcional: o Blender mede o processador e a placa de vídeo, e o app de desktop baixa e roda tudo sozinho.

### Adicionado
- **Bateria Blender**, escolhida na aba Configurações, no bloco novo "Bateria de testes" (a Clássica continua o padrão). No lugar do CPU-Z e do FurMark 2, o Blender 4.5.0 renderiza 3 cenas (monster, junkshop e classroom) no processador e depois na placa de vídeo; o CrystalDiskMark e o log do HWiNFO seguem iguais. A nota do processador e da placa sai das amostras por minuto, contra o topo de uma base tirada do Blender Open Data (70 processadores e 79 placas).
- No app de desktop, o Blender roda pelo app. Na primeira vez, ele pergunta antes de baixar o launcher, o Blender 4.5.0 e as cenas (cerca de 0,9 GB, do site oficial da Blender); nada é enviado ao Open Data. Depois, "Rodar o Blender" abre uma tela cheia com a cena da vez, o tempo e o resultado do processador assim que ele termina. Cancelar (ou Esc) pede confirmação, para tudo, e nada daquela vez vale.
- Na versão de navegador e com os dados de exemplo, você roda o Blender Benchmark por fora e digita as amostras por minuto de cada cena.
- **Placar Blender** no Ranking, com o seletor Clássica | Blender: as mesmas faixas de builds, com as notas da base Blender. Sem rodada Blender, o seu PC entra pelas peças na base; sem a nota Blender do processador ou da placa, ele fica fora, com o motivo.
- A Nota mostra o selo "bateria Blender", Rodadas ganha a etiqueta Blender, e o relatório (PDF e `.md`) diz a bateria.
- O Comparar avisa quando as duas rodadas são de baterias diferentes e mostra CPU, GPU e a nota geral lado a lado, sem a %. Disco, temperatura e jogos continuam com a %.
- O log do HWiNFO acha os trechos do Blender no processador e na placa de vídeo, como acha os do CPU-Z e do FurMark 2.
- **Uma arte por aba** nos temas Garagem, Cerejeira e Natureza, cada uma diferente. Na Garagem, um carrinho em cima do card: cruzando a chegada (Ranking), no dinamômetro (Nota), fritando pneu na largada (Nova rodada), num racha (Comparar), de drift (FPS estimado), de capô aberto (Meu PC), no elevador (Rodadas) e levando pintura (Configurações). Na Cerejeira, uma cerejeira diferente em cada aba. Na Natureza, vinhas abraçando os cards. Em telas estreitas, as artes somem.
- Na tela cheia do Blender, uma arte por tema: o carro girando no prato (Garagem), o galho na frente da lua (Cerejeira) e a cortina de vinhas (Natureza). No Mangá, a garota fica deitada em cima do card "Enquanto roda", jogando no portátil e chutando as pernas pra cima e pra baixo, animada a 12 desenhos por segundo; com "movimento reduzido" ligado, ela fica parada.

### Mudado
- O passo 2 da Nova rodada diz a bateria ("Bateria Clássica" ou "Bateria Blender") e tem o link "Trocar em Configurações". Com a Blender, o Preparar mostra só o HWiNFO e o CrystalDiskMark.
- A evolução da nota e a temperatura de pico do Ranking mostram só as rodadas da bateria escolhida no placar.
- Trocar de bateria com rodadas salvas pede confirmação: rodadas de baterias diferentes não se comparam, e as antigas ficam.
- A placa de vídeo que o Blender 4.5 não roda (RX 570 a 590 e vídeo integrado) deixa a bateria Blender desligada em Configurações, com o motivo.

## [0.11.0] - 2026-12-10

A aba FPS estimado ficou pronta: quanto a sua placa deve render em cada jogo, com a fonte de cada número. E a troca de tema ganhou uma transição própria de cada tema.

### Adicionado
- **FPS estimado por jogo**, na aba FPS estimado: uma tabela com Fortnite, Cyberpunk 2077, PUBG, Warzone, Counter-Strike 2, Minecraft e Death Stranding em 1080p, 1440p e 4K. Onde algum review testou a sua placa, vale o número publicado (a mediana das fontes); onde não, uma estimativa: a força da placa (o índice da Tom's Hardware ou, nas placas que ele não cobre, um índice tirado da própria pesquisa) × o peso do jogo em cada review, numa faixa de ±22%. Clique num número para ver as fontes e a conta. A base são 1.296 fontes verificadas; na validação, a faixa acertou cerca de 80% dos números publicados.
- O Cyberpunk que você mediu no preset Alto, sem ray tracing, vira uma segunda estimativa para os outros jogos.
- **Transição entre temas**, na troca feita na aba Configurações, uma por tema de destino: Padrão, Claro e OCCT abrem em círculo a partir do cartão clicado; a Cerejeira varre devagar na diagonal; o Mangá entra em retícula, em quadros; a Garagem corta rápido na diagonal; a Natureza brota de baixo. Com "movimento reduzido" ligado no sistema, a troca é na hora.
- Avisos na explicação: quando o processador pode segurar o FPS (CS2 e PUBG em 1080p e 1440p), o teto do que já foi publicado, a ressalva de cada jogo (no CS2, os reviews usam duas cenas de teste bem diferentes) e o porquê de não haver estimativa (vídeo integrado, placa fora da base, Minecraft, jogo que você adicionou).

### Mudado
- A importação do Cyberpunk guarda o preset e o ray tracing do arquivo e avisa quando o teste não serve de base para a estimativa.
- A coluna "Você mediu" da tabela substitui o painel "Jogos medidos".
- No tema Mangá, o "maxx" da logo na coluna das abas virou letra branca numa tarja preta inclinada (o vermelho saiu).

## [0.10.0] - 2026-12-09

Sete temas com o mesmo layout e os resultados num arquivo: PDF pra guardar ou imprimir, `.md` pra mandar a um agente de IA.

### Adicionado
- **Exportar**, na aba Nota: "Relatório em PDF" (sempre claro, A4, até 2 páginas, com a tabela de peças, a evolução da nota e a temperatura de pico da CPU) e "Arquivo .md para IA" (o PC, a nota, as peças e as rodadas em texto). O relatório nunca leva nome de usuário do Windows, caminhos de pasta nem números de série.
- **7 temas** com o mesmo layout: Padrão, Claro, OCCT, Cerejeira, Mangá, Garagem e Natureza. Padrão, Claro e OCCT usam a logo com água na cor do tema; Cerejeira, Mangá, Garagem e Natureza têm logo própria e um efeito próprio no "maxx". Os 4 com arte têm detalhes próprios: galho e carimbo 桜 na Cerejeira, a mascote numa pose diferente em cada aba no Mangá, conta-giros no Ranking da Garagem, curvas de nível e "alt." na Natureza. O tema fica salvo no perfil.
- **Aba Configurações**, onde fica a escolha do tema.

### Mudado
- As fontes dos temas vêm junto com o app (funcionam sem internet), com os créditos em `THIRD_PARTY_NOTICES.md`.

## [0.9.1] - 2026-12-08

A tela da bateria ficou limpa e ensina com prints reais; a placa de vídeo agora se compara com quem tem a mesma.

### Adicionado
- **"Entre iguais"** embaixo da placa de vídeo, na Nota e no Meu PC: "Melhor que 62% das GeForce RTX 3060 12 GB (300 resultados)", a partir de 8.931 envios públicos do FurMark 2 (79 placas com 30 ou mais envios). Ideia do Gabriel (PR #2).
- **FurMark pelo app** (só no app de desktop, com o FurMark 2 já instalado): "Rodar pelo app" abre o teste no padrão da bateria, em tela cheia por 60 s, com "Cancelar", e lê a pontuação sozinho. Ideia e parte do código do Gabriel (PR #2).
- **Plano de energia e driver da GPU lidos do Windows** na Nova rodada (por exemplo "Desempenho Máximo" e "AMD Software 26.11.2"); o checklist compara sozinho com a rodada anterior.

### Mudado
- **Bateria com um teste aberto por vez**: o da vez mostra o passo a passo e o print; o feito vira uma linha com o número lido; os outros ficam fechados, com "Ver como".
- **Prints reais** do HWiNFO, CPU-Z, FurMark 2 e CrystalDiskMark no lugar dos desenhos, com os botões marcados (números de exemplo).

## [0.9.0] - 2026-12-08

A nota agora é de verdade: cada número da tela sai da base de peças ou das suas medições.

### Adicionado
- **Base de peças** pesquisada em reviews, nos validadores do CPU-Z e do FurMark, em vídeos do YouTube e em fotos de compradores: 93 processadores Ryzen (AM4, os topos AM5 e os Threadripper), 83 placas de vídeo (da GTX 1050 Ti e RX 570 à RTX 5090), 23 vídeos integrados e 71 discos (NVMe, SATA e HD). Cada número tem selo: firme, fonte única ou estimativa.
- **Nota por peça e geral, de 0 a 10.000**, pela raiz quadrada (um PC que funciona nunca fica perto de 0): processador pelo CPU-Z (single e multi), placa de vídeo pelo FurMark 2, disco pelo CrystalDiskMark (o 4K pesa mais), RAM pela quantidade, velocidade e pentes, placa-mãe pelo chipset, fonte pela folga e pelo selo 80 Plus, temperatura pela distância até o limite do processador. Teste que faltou usa a média pública do modelo, com o selo "pela base".
- **"Acima ou abaixo da média"** embaixo de cada peça com teste, comparando com a mediana pública do mesmo modelo; bem abaixo da média vira aviso.
- **Placar com 15 builds montadas com a base de peças**, do Ryzen 3 3200G com vídeo integrado ao Ryzen 9 9950X3D2 com RTX 5090, e uma Threadripper acima do topo ("+10.000").
- O app reconhece as peças lidas do Windows na base (inclusive pelo código do disco e pelo ID da placa de vídeo) e aceita DDR5.

### Mudado
- A aba FPS estimado mostra só os jogos medidos; a estimativa por jogo volta quando a pesquisa de FPS estiver pronta.
- Os dados de exemplo usam as mesmas contas da nota real.

### Removido
- Todas as notas, builds, fatores de FPS e desempenhos digitados à mão.

## [0.8.0] - 2026-11-26

Soltar o arquivo de um programa agora preenche os números sozinho, e o app ensina a pegar cada arquivo.

### Adicionado
- Leitura dos arquivos da bateria:
  - **HWiNFO:** o log de sensores inteiro, gravado do começo ao fim da bateria. O app acha sozinho o trecho de cada teste (pela carga do processador, da placa de vídeo e do disco) e tira dele a temperatura parada, o pico e a média do processador, a potência, o pico e o hotspot da placa de vídeo, a temperatura do SSD e se houve estrangulamento térmico. Uma linha do tempo mostra os trechos para conferir e ajustar.
  - **FurMark 2:** a última linha do `_scores.csv` (pontos, FPS e temperatura), com aviso quando o teste não foi no padrão da bateria.
  - **CrystalDiskMark:** o texto salvo pelo programa (leitura e escrita, sequencial e 4K).
  - **Cyberpunk 2077:** o `summary.json` e o `frames.csv` do benchmark do jogo, com o 1% low, o 0,1% low e o mínimo calculados pelo tempo de cada quadro.
- Mensagens quando a leitura dá errado (arquivo cortado, de outro programa, de outro PC ou mais velho que a rodada), com a sugestão do item certo. Os números lidos podem ser corrigidos à mão.
- "Preparar a bateria": antes da primeira rodada (e pelo Meu PC), o que baixar e o que acertar uma vez em cada programa, com os links oficiais e um "Já fiz".
- "Como pegar o arquivo" em cada teste, com os passos, um desenho da janela do programa com os botões marcados e "Abrir a pasta".
- No app de desktop, o app procura os arquivos de hoje (log do HWiNFO, FurMark, Cyberpunk e CrystalDiskMark) e pergunta se pode usar.
- "Marcar início da bateria" e a hora de cada teste, que ajudam a achar os trechos do log.
- No Comparar, a curva de temperatura vem do log de verdade, com uma faixa para cada teste.
- "O que você mudou desde a última rodada?" no passo 1 da Nova rodada, obrigatório: o tipo da mudança (pasta térmica, disco, overclock ou BIOS, driver ou Windows, refrigeração, peça nova, limpeza ou outro), as peças afetadas e os detalhes, ou "Nada mudou, só quero medir de novo". A primeira rodada fica como linha de base. Aparece em cada rodada e no Comparar.
- 190 testes novos (336 no total), com os arquivos reais de amostra.

### Mudado
- O processador fica só com o CPU-Z: o Cinebench saiu da bateria. O CPU-Z é digitado (o arquivo dele não traz a pontuação) e guarda a versão do benchmark, que precisa ser a mesma entre rodadas. Na bateria, o CPU-Z roda o Bench e depois o Stress por 10 minutos.
- A bateria tem 4 testes; rodadas antigas com o Cinebench continuam abrindo.

## [0.7.0] - 2026-11-22

As rodadas agora são de verdade: o que você digita (e os arquivos que solta) fica salvo no PC. A nota de cada peça ainda não existe (chega com a base de peças, na 0.9.0); até lá, uma chave mostra como o app vai ficar com os dados de exemplo.

### Adicionado
- Rodada salva de verdade: "Salvar rodada" grava a rodada no banco e cria uma pasta só dela, com os arquivos originais e um `resumo.json`. Na aba Rodadas, dá para abrir a pasta e excluir a rodada (com confirmação).
- Condições de cada rodada (gabinete, plano de energia, driver, BIOS, temperatura ambiente, programas fechados), já preenchidas com as da rodada anterior, mais a versão do Windows e a de cada programa da bateria.
- O app de desktop lê as peças do PC sozinho (processador, placa de vídeo com a memória certa, placa-mãe, memória e discos) e acha cada uma na base de peças. No Meu PC, o botão "Ler do PC de novo" atualiza as peças sem refazer a boas-vindas (a fonte fica como está).
- Chave "Dados de exemplo" no pé da coluna de abas. No desktop ela começa desligada: o que depende da nota mostra que ela ainda não existe. No navegador, que é a demonstração, começa ligada.
- Ranking: gráfico de linha com duas opções, "Evolução da nota" e "Temperatura de pico" (processador e placa de vídeo em cada rodada).
- F11 liga e desliga a tela cheia no app de desktop; Esc sai dela.
- Botão "Testar introdução" (só durante o desenvolvimento): abre a boas-vindas do zero sem salvar nada.
- Memória DDR5 é aceita no perfil, com o aviso de que ainda não tem nota.
- 71 testes novos (146 no total).

### Mudado
- Iniciais do Ranking: a barrinha só aparece enquanto falta letra.
- Ranking: os dois painéis de cima ficaram com a mesma altura.
- O selo EXEMPLO só aparece quando o dado mostrado é de exemplo.

## [0.6.0] - 2026-11-22

O Benchmaxxing agora também é um app de desktop para Windows. A interface é a mesma e continua com dados de exemplo; a novidade de verdade é o perfil (iniciais, peças e jogos) salvo num banco no próprio PC.

### Adicionado
- App de desktop com Electron 45, empacotado pelo Electron Forge 8 num `.zip` (`npm run make`), com o ícone das lâminas com água e o nome Benchmaxxing no executável.
- Banco SQLite local, com o SQLite que já vem no Electron (`node:sqlite`, sem nada para compilar). Fica em `%APPDATA%\Benchmaxxing\dados\benchmaxxing.db`, com migrações numeradas. Por enquanto guarda o perfil.
- Janela protegida: a página não tem acesso ao sistema, só pede ler e salvar o perfil, e o processo principal confere quem pede e o que chega. Links não abrem janelas novas; endereço `https` vai para o navegador do sistema.
- Uma instância só: abrir o app de novo traz a janela que já está aberta.
- Log de diagnóstico em `%APPDATA%\Benchmaxxing\logs\main.log`, sem dados pessoais e com tamanho limitado.
- Política de segurança de conteúdo (CSP) na página empacotada.
- O CI também empacota o app de desktop.
- 22 testes novos (75 no total): banco, migrações, log e a ponte do desktop.

### Mudado
- A conferência do perfil salvo saiu da parte do navegador e foi para `src/domain/perfil.ts`, para o desktop usar a mesma.
- Os caminhos da página ficaram relativos (`base: './'`), para o app empacotado achar os arquivos.

## [0.5.1] - 2026-11-19

Nada muda na tela. Esta versão arruma a casa antes do app de desktop.

### Adicionado
- Testes automáticos com o Vitest (`npm test`): 53 testes das contas que já existem (nota geral, FPS estimado, iniciais, formatação de números e datas, números digitados, peças, jogos acompanhados e leitura do perfil salvo).
- CI no GitHub: cada envio ao `main` roda os tipos, o lint, os testes e o build num Windows.
- `.gitattributes`: texto sempre com LF, e as amostras reais dos importadores (pastas `fixtures/`) guardadas byte a byte.

### Corrigido
- O spec, o README e a pesquisa dos formatos estavam desatualizados:
  - o comando do Electron Forge 8 mudou (`--template=vite --typescript`);
  - o log do HWiNFO sai em UTF-8 com BOM e ponto decimal, e não em ANSI (como dizia a pesquisa) nem com vírgula decimal (como dizia o README);
  - a Maxon agora só oferece o Cinebench 2026;
  - o spec ainda listava o Cyberpunk como teste da bateria e a `Plataforma` com 5 métodos (são 7).

## [0.5.0] - 2026-11-19

### Mudado
- O nome na boas-vindas deixou o efeito Shuffle e ganhou uma máscara de água: luz de piscina desenhada por um shader WebGL próprio, só dentro do "maxx" e das lâminas do ícone. A água é sempre verde-água, a cor do app: mexe por uns 3 segundos, desacelera e para. "Bench" e "ing" ficam brancos.
- O logo no topo da coluna das abas também ganhou a água, do mesmo jeito.
- O ícone perdeu o quadrado de fundo: ficam só as lâminas.
- O ícone do app e o da aba do navegador agora são as lâminas com a água parada.
- Sem placa de vídeo, ou com o movimento reduzido ligado, aparece direto a água já parada, igual ao fim da animação (nunca a cor lisa).
- O logo animado do README virou a versão com água, nos temas escuro e claro.

### Removido
- A GSAP e o componente Shuffle do React Bits, junto com as entradas deles no `THIRD_PARTY_NOTICES.md`.

## [0.4.0] - 2026-11-19

### Adicionado
- Tela de boas-vindas na primeira abertura, em 3 passos:
  - suas iniciais em 3 caixas, como um código de autenticador, com o logo e o nome entrando no efeito Shuffle;
  - as peças do seu PC: no app de desktop vão ser lidas sozinhas; no navegador, você escolhe na base ou usa o PC de exemplo;
  - os jogos que você quer acompanhar (opcional).

  Dá pra ver a tela de novo pelo Meu PC.
- Jogos acompanhados:
  - a Nova rodada ganhou o passo "Jogos (fora da nota)", com FPS médio, 1% low, 0,1% low e mínimo de cada jogo, comparados com a medição anterior;
  - dá pra digitar os números ou importar o arquivo do CapFrameX, do PresentMon ou o `summary.json` do Cyberpunk;
  - o app avisa quando a resolução ou o preset mudou e a comparação não vale.
- O Comparar ganhou a seção "Jogos", e o FPS estimado mostra estimado × medido de cada jogo acompanhado.
- O Meu PC ganhou a seção "Jogos acompanhados".
- O perfil (iniciais, peças e jogos) fica salvo no navegador, com uma versão no formato pra migrar no futuro.
- `THIRD_PARTY_NOTICES.md`, com as bibliotecas de terceiros e as licenças. O build mantém os avisos de licença da GSAP.
- Uma tela de erro com "Voltar ao Ranking", no lugar da tela em branco.

### Mudado
- O logo do README agora é animado: as lâminas sobem e o nome entra com o efeito Shuffle, tocando uma vez só. Tem uma versão pro tema escuro e outra pro claro do GitHub (WebP animado).
- O Cyberpunk saiu da bateria de testes e virou um jogo acompanhado.
- A rodada base da comparação passa a ser a rodada completa mais recente.
- Botão desabilitado com fundo cinza, legível.
- O campo de watts da fonte aceita de 100 a 2000 W; vazio quer dizer "não sei".

## [0.3.0] - 2026-11-19

### Adicionado
- Componentes do [shadcn/ui](https://ui.shadcn.com) (Radix) no lugar dos controles em HTML puro: Select, Checkbox, RadioGroup, Input, Button e Label, no tema do app.
- Animação nos componentes:
  - a lista do select abre com fade e escala, e a seta gira;
  - o checkbox desenha o check;
  - o radio faz fade da bolinha;
  - o botão encolhe ao clicar;
  - o foco e as mensagens de erro entram suaves;
  - o fio da aba ativa entra animado;
  - a build aberta no placar entra com fade.

  Tudo fica parado com o movimento reduzido.
- Logo novo "Degrau de ganho": a rodada 1 listrada e a rodada 2 cheia, mais alta. Tem uma versão escura (a do app) e uma clara, e o favicon troca entre as duas conforme o tema do sistema.
- O número da versão aparece no app.
- README novo, com prints, checklist dos próximos passos e como a nota funciona.
- Este changelog.

### Mudado
- React 18 → 19, mais o Tailwind CSS v4 (os componentes atuais do shadcn pedem os dois).

## [0.2.0] - 2026-11-19

### Mudado
- Cores e fontes refeitas a partir das ferramentas que quem mexe no PC usa (OCCT, AMD Adrenalin, NVIDIA app):
  - cinza neutro em 3 degraus e verde-água só no item ativo e na sua linha;
  - cor fixa por peça;
  - rodada 1 listrada × rodada 2 cheia, com a variação em % em cima de cada par;
  - Barlow no lugar de Bungee e Rubik.
- Pontuação sem zero à esquerda e com a unidade pequena ("7.482 pts"), mais a linha "+6,1% acima da rodada 1".
- Placar com nomes em caixa normal, uma faixa do tamanho da nota atrás de cada build e a sua linha destacada.
- Todas as cores ficam em `src/styles/tokens.css`, preparando os temas.

### Adicionado
- A pesquisa das interfaces de ferramentas de hardware (`docs/pesquisa-interfaces-sintese.md`) e a página das paletas (`docs/paletas-v2.html`).

## [0.1.0] - 2026-11-19

### Adicionado
- Primeira versão da interface, no navegador, com dados de exemplo e 7 abas: Ranking, Nota, Nova rodada, Comparar, FPS estimado, Meu PC e Rodadas.
- Nota por peça (0 a 10.000) com pesos provisórios, ranking com 15 builds, FPS estimado em faixas, checklist de rodada válida e gráfico de temperatura.
- Movimento de placar: a pontuação rola até assentar e a sua linha sobe no placar.

[Não lançado]: https://github.com/JouberthAlves/benchmaxxing/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/JouberthAlves/benchmaxxing/compare/v0.15.0...v1.0.0
[0.15.0]: https://github.com/JouberthAlves/benchmaxxing/compare/v0.14.0...v0.15.0
[0.14.0]: https://github.com/JouberthAlves/benchmaxxing/compare/v0.13.0...v0.14.0
[0.13.0]: https://github.com/JouberthAlves/benchmaxxing/compare/v0.12.1...v0.13.0
[0.12.1]: https://github.com/JouberthAlves/benchmaxxing/compare/v0.12.0...v0.12.1
[0.12.0]: https://github.com/JouberthAlves/benchmaxxing/compare/v0.11.0...v0.12.0
[0.11.0]: https://github.com/JouberthAlves/benchmaxxing/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/JouberthAlves/benchmaxxing/compare/v0.9.1...v0.10.0
[0.9.1]: https://github.com/JouberthAlves/benchmaxxing/compare/v0.9.0...v0.9.1
[0.9.0]: https://github.com/JouberthAlves/benchmaxxing/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/JouberthAlves/benchmaxxing/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/JouberthAlves/benchmaxxing/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/JouberthAlves/benchmaxxing/compare/v0.5.1...v0.6.0
[0.5.1]: https://github.com/JouberthAlves/benchmaxxing/compare/v0.5.0...v0.5.1
[0.5.0]: https://github.com/JouberthAlves/benchmaxxing/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/JouberthAlves/benchmaxxing/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/JouberthAlves/benchmaxxing/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/JouberthAlves/benchmaxxing/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/JouberthAlves/benchmaxxing/releases/tag/v0.1.0
