# Benchmaxxing

App de desktop que compara as rodadas de benchmark do seu PC (antes × depois de uma mudança, como pasta térmica, SSD, BIOS ou driver), guarda o histórico, dá uma nota de 0 a 10.000 para cada peça e para o PC, coloca o seu PC num ranking de builds prontas e estima o FPS em jogos.

## Beta

**Esta é uma versão beta.** A versão atual é só a interface, rodando no navegador, com dados de exemplo. Os dados marcados como **EXEMPLO** não são medições. Nada é medido de verdade ainda.

## O que ele faz

- Rodadas e histórico: registra cada rodada de benchmark com as condições em que foi feita.
- Comparação de 1 ou 2 rodadas, com diferença em % e gráfico de temperatura.
- Nota por peça (CPU, GPU, armazenamento, RAM, fonte, placa-mãe e temperatura), com a conta à mostra.
- Ranking com 15 builds de referência. Na escala, 10.000 é a melhor build do mundo hoje.
- FPS estimado em faixas por resolução (1080p, 1440p e 4K) em Fortnite, Cyberpunk 2077, PUBG, Warzone, CS2, Minecraft e Death Stranding.
- Aviso de rodada inválida: um checklist antes de rodar, porque gabinete aberto, plano de energia, driver e BIOS mudam o resultado.

## Bateria de testes

Todos os programas são gratuitos:

- HWiNFO: log de temperatura e sensores.
- Cinebench 2024.
- CPU-Z (teste de benchmark).
- FurMark 2.
- CrystalDiskMark.
- Cyberpunk 2077 (opcional): fica fora da nota e serve para conferir o FPS estimado.

O app vai importar os arquivos que cada programa exporta. Os resultados de programas que não salvam arquivo podem ser digitados.

## Planos futuros

- Virar app de desktop com Electron.
- Importar de verdade os arquivos de cada programa.
- Rodar o Cinebench sozinho.
- Ler as peças do PC automaticamente.
- Montar a base de peças e as 15 builds com notas tiradas de resultados públicos.
- Estimar FPS com dados reais de vídeos e reviews.
- Suporte a DDR5 (hoje só DDR4).
- Pesos da nota definitivos (hoje são provisórios).

## Como rodar

Precisa do Node.js.

```
npm install
npm run dev
```

## Tecnologia

Vite, React e TypeScript. Electron nos planos.

## Licença

MIT. Veja o arquivo [LICENSE](LICENSE).
