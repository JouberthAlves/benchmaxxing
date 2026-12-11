import { useId } from 'react';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { GraficoLinha, NotaGrafico, type SerieLinha } from '../../components/GraficoLinha';
import { Painel } from '../../components/Painel';
import { emOrdemDeData, valorBench } from '../../data/derivados';
import { fmtData } from '../../domain/formato';
import { NOTA_MAXIMA, textoNotaGeral, type NotaDaRodada } from '../../domain/nota';
import type { Rodada } from '../../domain/tipos';
import { useEstadoGuardado } from '../../estadoGuardado';

type Opcao = 'nota' | 'temperatura';

const OPCOES: readonly { valor: Opcao; rotulo: string }[] = [
  { valor: 'nota', rotulo: 'Evolução da nota' },
  { valor: 'temperatura', rotulo: 'Temperatura de pico' },
];

function ehOpcao(v: string): v is Opcao {
  return v === 'nota' || v === 'temperatura';
}

/**
 * Painel do gráfico de linha do Ranking (v0.7.0), com 2 opções que o usuário escolhe: a nota geral
 * de cada rodada ou a temperatura máxima da CPU e da GPU (do HWiNFO). A escolha fica guardada como as
 * outras do app. v0.9.0: a nota é a calculada (`notas`, pelo id da rodada), nos dois modos. v0.12.0:
 * `rodadas` são as da bateria escolhida no Ranking; `vazio` diz o que falta quando não há nenhuma.
 */
export function GraficoRodadas({
  rodadas,
  notas,
  exemplo,
  vazio = 'Nenhuma rodada salva ainda.',
}: {
  rodadas: readonly Rodada[];
  notas: ReadonlyMap<string, NotaDaRodada>;
  exemplo: boolean;
  vazio?: string;
}) {
  const id = useId();
  const [opcao, setOpcao] = useEstadoGuardado<Opcao>('ranking.linha', 'nota');
  const ordenadas = emOrdemDeData(rodadas);
  const titulo = OPCOES.find((o) => o.valor === opcao)?.rotulo ?? '';
  const eixo = ordenadas.map((r, i) => ({ curto: `R${i + 1}`, completo: `${r.nome} (${fmtData(r.data)})` }));

  let conteudo;
  if (ordenadas.length === 0) {
    conteudo = <p className="mudo">{vazio}</p>;
  } else {
    const series: SerieLinha[] =
      opcao === 'nota'
        ? [{ id: 'nota', rotulo: 'Nota geral', cor: 'var(--brand)', valores: ordenadas.map((r) => notas.get(r.id)?.geral ?? null) }]
        : [
            { id: 'cpu', rotulo: 'CPU', cor: 'var(--peca-cpu)', valores: ordenadas.map((r) => valorBench(r, 'hwinfo', 'tempMaxCpu')) },
            { id: 'gpu', rotulo: 'GPU', cor: 'var(--peca-gpu)', valores: ordenadas.map((r) => valorBench(r, 'hwinfo', 'tempMaxGpu')) },
          ];
    const comValor = ordenadas.filter((_, i) => series.some((s) => s.valores[i] !== null)).length;
    // Nota acima do topo (Threadripper): sem o teto, a escala sobe até ela.
    const ateOTopo = series.every((s) => s.valores.every((v) => v === null || v <= NOTA_MAXIMA));
    conteudo =
      comValor === 0 ? (
        <p className="mudo">
          Nenhuma rodada com a temperatura máxima da CPU e da GPU. Digite as duas no HWiNFO, na bateria da Nova rodada.
        </p>
      ) : (
        <>
          <GraficoLinha
            rodadas={eixo}
            series={series}
            unidade={opcao === 'nota' ? 'pts' : '°C'}
            melhor={opcao === 'nota' ? 'maior' : 'menor'}
            passoMinimo={opcao === 'nota' ? 100 : 5}
            teto={opcao === 'nota' && ateOTopo ? NOTA_MAXIMA : undefined}
            formatar={opcao === 'nota' ? textoNotaGeral : undefined}
            descricao={
              opcao === 'nota'
                ? 'Nota geral de cada rodada, de 0 a 10.000, em ordem de data'
                : 'Temperatura máxima da CPU e da GPU em cada rodada, em °C, em ordem de data (menor é melhor)'
            }
          />
          {comValor === 1 ? <NotaGrafico>Faça outra rodada pra ver a linha.</NotaGrafico> : null}
          {opcao === 'temperatura' && comValor > 1 ? (
            <NotaGrafico>Pico de cada rodada no log do HWiNFO. Menor é melhor.</NotaGrafico>
          ) : null}
        </>
      );
  }

  return (
    <Painel titulo={titulo} exemplo={exemplo} className="ranking-linha">
      <div className="seletor ranking-linha-opcoes">
        <span className="sr-only" id={`${id}-rotulo`}>
          Gráfico
        </span>
        <RadioGroup
          className="segmentos"
          orientation="horizontal"
          aria-labelledby={`${id}-rotulo`}
          value={opcao}
          onValueChange={(v) => {
            if (ehOpcao(v)) setOpcao(v);
          }}
        >
          {OPCOES.map((o) => (
            <Label key={o.valor} className="segmento" htmlFor={`${id}-${o.valor}`}>
              <RadioGroupItem id={`${id}-${o.valor}`} value={o.valor} />
              <span className="segmento-texto" data-texto={o.rotulo}>
                {o.rotulo}
              </span>
            </Label>
          ))}
        </RadioGroup>
      </div>
      {conteudo}
    </Painel>
  );
}
