# Pesquisa de FPS por jogo (0.9.2): prompt para o ChatGPT

Cole o texto abaixo no ChatGPT com o **Deep Research** (ou "Pesquisa aprofundada") ligado. Faça **um jogo por conversa**
(trocando o nome do jogo e o preset no bloco "JOGO DESTA RODADA"), porque a lista de placas é longa. Salve cada resposta
como `docs/pesquisa-fps/<id-do-jogo>.json` e me avise: eu confiro as fontes com verificadores antes de entrar no app.

Jogos (id → nome → preset):
- `fortnite` → Fortnite → Épico (DirectX 12, sem Nanite/Lumen se der para separar; diga o que a fonte usou)
- `cyberpunk-2077` → Cyberpunk 2077 → Alto (sem ray tracing)
- `pubg` → PUBG: Battlegrounds → Ultra
- `warzone` → Call of Duty: Warzone → Alto (ou o preset mais próximo que a fonte usar)
- `cs2` → Counter-Strike 2 → Muito alto
- `minecraft` → Minecraft Java → 16 chunks, sem shaders
- `death-stranding` → Death Stranding (Director's Cut vale) → Muito alto

---

## Texto para colar

Você vai montar uma tabela de FPS médio por placa de vídeo para UM jogo, para um app que estima o FPS do PC do usuário.
Ninguém pode inventar número: cada valor precisa de uma fonte que eu consiga abrir.

JOGO DESTA RODADA: <nome do jogo> · preset <preset> · sem ray tracing · sem upscaling (DLSS/FSR/XeSS desligados) e sem
geração de quadros.

RESOLUÇÕES: 1920×1080, 2560×1440 e 3840×2160.

PLACAS (os nomes exatos que o app usa; use estes nomes na resposta):
Radeon RX 5500 XT; Radeon RX 5600 XT; Radeon RX 570; Radeon RX 5700; Radeon RX 5700 XT; Radeon RX 580; Radeon RX 580
2048SP; Radeon RX 590; Radeon RX 6400; Radeon RX 6500 XT; Radeon RX 6600; Radeon RX 6600 XT; Radeon RX 6650 XT; Radeon RX
6700 XT; Radeon RX 6750 XT; Radeon RX 6800; Radeon RX 6800 XT; Radeon RX 6900 XT; Radeon RX 6950 XT; Radeon RX 7600; Radeon
RX 7600 XT; Radeon RX 7700 XT; Radeon RX 7800 XT; Radeon RX 7900 GRE; Radeon RX 7900 XT; Radeon RX 7900 XTX; Radeon RX 9060
XT 16 GB; Radeon RX 9060 XT 8 GB; Radeon RX 9070; Radeon RX 9070 XT; GeForce GTX 1050 Ti; GeForce GTX 1060 3 GB; GeForce GTX
1060 6 GB; GeForce GTX 1070; GeForce GTX 1070 Ti; GeForce GTX 1080; GeForce GTX 1080 Ti; GeForce GTX 1650; GeForce GTX 1650
SUPER; GeForce GTX 1660; GeForce GTX 1660 SUPER; GeForce GTX 1660 Ti; GeForce RTX 2060; GeForce RTX 2060 SUPER; GeForce RTX
2070; GeForce RTX 2070 SUPER; GeForce RTX 2080; GeForce RTX 2080 SUPER; GeForce RTX 2080 Ti; GeForce RTX 3050 8 GB; GeForce
RTX 3060 12 GB; GeForce RTX 3060 8 GB; GeForce RTX 3060 Ti; GeForce RTX 3070; GeForce RTX 3070 Ti; GeForce RTX 3080 10 GB;
GeForce RTX 3080 Ti; GeForce RTX 3090; GeForce RTX 3090 Ti; GeForce RTX 4060; GeForce RTX 4060 Ti 16 GB; GeForce RTX 4060 Ti
8 GB; GeForce RTX 4070; GeForce RTX 4070 SUPER; GeForce RTX 4070 Ti; GeForce RTX 4070 Ti SUPER; GeForce RTX 4080; GeForce
RTX 4080 SUPER; GeForce RTX 4090; GeForce RTX 5050; GeForce RTX 5060; GeForce RTX 5060 Ti 16 GB; GeForce RTX 5060 Ti 8 GB;
GeForce RTX 5070; GeForce RTX 5070 Ti; GeForce RTX 5080; GeForce RTX 5090; Intel Arc A380; Intel Arc A580; Intel Arc A750;
Intel Arc A770; Intel Arc B570; Intel Arc B580.
E os vídeos integrados mais comuns, só em 1080p e no preset mais baixo que a fonte testar (diga qual): Radeon Vega 8
(Ryzen 3 3200G), Radeon Vega 11 (Ryzen 5 3400G), Radeon Vega 7 (Ryzen 5 5600G), Radeon Vega 8 (Ryzen 7 5700G).

ONDE PROCURAR (nesta ordem de preferência): reviews de laboratório com tabela de jogos (TechPowerUp, Hardware Unboxed /
TechSpot, Tom's Hardware, GamersNexus, ComputerBase, PCGH, Guru3D, KitGuru, Digital Foundry), páginas de "benchmark do
jogo" com várias placas (as mesmas fontes, TechSpot e PCGH costumam ter), e vídeos do YouTube com o número escrito na tela
ou na descrição (anote o minuto). Se uma placa não tiver nenhuma fonte com este jogo, NÃO estime: deixe sem valor e diga
onde procurou.

REGRAS:
1. Só FPS médio (não 1% low), do jogo e preset pedidos, sem upscaling, sem frame generation, sem ray tracing.
2. Cada número com: URL, nome da fonte, data de publicação, processador do teste (ex.: Ryzen 7 9800X3D), resolução, preset
   exato que a fonte usou, versão/patch do jogo se a fonte disser, e se é a mesma bancada de outra fonte (fontes que copiam
   outra contam uma vez só).
3. Mais de uma fonte por placa é melhor: quero a mediana e quantas fontes independentes. Com menos de 3 fontes, marque
   "estimativa": true.
4. Se o preset da fonte for diferente do pedido (ex.: "Ultra" em vez de "Alto"), use mesmo assim, mas marque
   "presetDiferente": true e diga qual foi.
5. Não converta nem extrapole números de uma resolução para outra, nem de uma placa para outra. Só o que está publicado.
6. Anote o processador do teste: em 1080p um processador fraco limita o FPS.

FORMATO DA RESPOSTA: só um bloco JSON, sem texto antes ou depois, neste formato:

```json
{
  "jogo": "<id do jogo>",
  "presetPedido": "<preset>",
  "dataPesquisa": "AAAA-MM-DD",
  "placas": [
    {
      "placa": "GeForce RTX 3060 12 GB",
      "resolucoes": {
        "1080p": {
          "fpsMedio": 74.5,
          "nFontes": 3,
          "estimativa": false,
          "fontes": [
            {
              "url": "https://...",
              "fonte": "TechPowerUp",
              "data": "2024-05-10",
              "fps": 75.1,
              "cpuDoTeste": "Ryzen 7 7800X3D",
              "presetDaFonte": "High",
              "presetDiferente": false,
              "observacao": "tabela 'Cyberpunk 2077 1920x1080'"
            }
          ]
        },
        "1440p": null,
        "4k": null
      },
      "ondeProcurei": "só quando faltar alguma resolução"
    }
  ]
}
```

Antes de responder, confira: todo "fps" tem "url"; nenhuma placa fora da lista; nenhuma resolução inventada.
