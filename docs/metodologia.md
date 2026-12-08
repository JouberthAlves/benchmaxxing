# Metodologia (versão 1)

O app compara o seu PC com resultados públicos, sem inventar valor. São duas coisas diferentes:

- **Por peça:** a pontuação do próprio benchmark, em duas escalas (no mundo e entre iguais). Peça não tem nota de 0 a 10.000.
- **Do PC:** a **harmonia**, de 0 a 10.000. 10.000 = peças equilibradas entre si; 0 = totalmente gargalado.

## Fonte

| Item | Valor |
|---|---|
| Base | [Blender Open Data](https://opendata.blender.org/) |
| Licença | CC0 1.0 (domínio público) |
| Retrato usado | `src/data/referencias/blender-opendata.json` (data no campo `fonte.snapshot`) |
| Versão do Blender | 4.5.0 (a com mais resultados para CPU, NVIDIA e AMD) |
| Cenas | monster, junkshop, classroom |
| Métrica | amostras por minuto, soma das 3 cenas na mesma rodada |

O app nunca consulta a rede para comparar: usa o retrato fixo, gerado por `node scripts/agregar-opendata.mjs <snapshot.jsonl>`.

### Como o retrato é montado

- Só entra a rodada com as 3 cenas, na versão 4.5.0, num único dispositivo (duas GPUs ou CPU + GPU ficam de fora).
- Backends: `CPU`, e um por fabricante de GPU: `OPTIX` (NVIDIA), `HIP` (AMD), `ONEAPI` (Intel).
- Por modelo: tamanho da amostra (`n`) e 21 quantis (0%, 5%, …, 100%). A mediana é o quantil de 50%.
- Os resultados são da comunidade: não são garantidamente de peças em configuração de fábrica.

## Escalas de cada peça

1. **Absoluta (no mundo):** a posição da sua pontuação entre as medianas de todos os modelos com pelo menos 5 resultados ("37º de 506 modelos"), e o nível de 0 a 100: quanto desses modelos ela supera.
2. **Relativa (entre iguais):** o percentil da sua pontuação na distribuição do mesmo modelo ("melhor que 62% das RTX 3070 Ti"). Modelo com menos de 5 resultados mostra "amostra insuficiente"; modelo fora da base mostra só a escala absoluta.

## Harmonia (0 a 10.000)

```text
harmonia = 10.000 × nível no mundo da peça mais fraca ÷ nível no mundo da peça mais forte
```

- Processador e placa de vídeo no mesmo nível: 10.000. Um no topo e o outro no fundo do ranking: perto de 0.
- A peça de nível mais baixo é apontada como o **gargalo**.
- Precisa das duas peças medidas: com uma só não dá para falar de equilíbrio, e a tela pede o outro teste.

GPUs de fabricantes diferentes usam backends diferentes (OptiX, HIP, oneAPI), então a comparação entre marcas é aproximada e a tela avisa.

## Regras

- Medição de outra versão do Blender ou de backend que não é da peça é recusada.
- Peça sem medição fica fora da comparação, nunca vira zero.
- Mesma pontuação, mesmo retrato e mesma versão da metodologia dão sempre o mesmo resultado (`VERSAO_METODOLOGIA` em `src/domain/metodologia.ts`).

## Fora da harmonia (por enquanto)

- **RAM e armazenamento:** não há base pública compatível (mesmo teste e parâmetros). A tela diz isso e compara só com as suas rodadas.
- **FurMark 2:** teste térmico e de estabilidade. Sem base pública licenciada, compara só com as suas rodadas.
- **Temperatura, fonte e placa-mãe:** segurança e compatibilidade, não desempenho. Viram indicadores à parte.
- O modo de demonstração continua com os valores de exemplo, separado das medições reais.
