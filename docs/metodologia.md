# Metodologia da nota real (versão 1)

A nota real compara o seu PC com resultados públicos, sem inventar valor. Cada peça é pontuada pelo ranking do próprio benchmark. O índice de 0 a 10.000 só traduz essa posição.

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

## Comparações

1. **Com PCs da mesma peça:** o percentil da sua pontuação na distribuição do modelo ("melhor que 62% das rodadas da RX 9060 XT"). Modelo com menos de 5 resultados mostra "amostra insuficiente"; modelo fora da base mostra só a posição.
2. **Com outros modelos:** a posição da sua pontuação entre as medianas dos modelos com amostra suficiente.
3. **Índice de 0 a 10.000:** `10.000 × sua pontuação ÷ mediana do modelo mais rápido do ranking`. Acima da âncora, o índice para em 10.000 e a tela avisa.

GPUs de fabricantes diferentes usam backends diferentes (OptiX, HIP, oneAPI), então a comparação entre marcas é aproximada e a tela avisa.

## Regras

- Medição de outra versão do Blender ou de backend que não é da peça é recusada.
- Peça sem medição fica **sem nota**, nunca zero.
- Nota do PC = média ponderada só das peças medidas, com pesos provisórios **CPU 50 / GPU 50**. Faltou peça: a nota aparece como parcial.
- Mesma pontuação, mesmo retrato e mesma versão da metodologia dão sempre o mesmo resultado (`VERSAO_METODOLOGIA` em `src/domain/metodologia.ts`).

## Fora da nota

- **RAM e armazenamento:** não há base pública compatível (mesmo teste e parâmetros). A tela diz isso e compara só com as suas rodadas.
- **FurMark 2:** teste térmico e de estabilidade. Sem base pública licenciada, compara só com as suas rodadas.
- **Temperatura, fonte e placa-mãe:** segurança e compatibilidade, não desempenho. Viram indicadores à parte.
- O modo de demonstração continua com os valores de exemplo, separado da nota real.
