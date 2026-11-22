import { BarrasRodadas, type SerieBarras } from '../../components/BarrasRodadas';
import { NotaAindaNaoExiste } from '../../components/EstadoVazio';
import { Odometro } from '../../components/Odometro';
import { Painel } from '../../components/Painel';
import { Placar } from '../../components/Placar';
import { useRodadasDaTela } from '../../dados';
import {
  CATEGORIAS_BARRAS,
  linhasPlacar,
  notaAtualSeuPc,
  notaDaRodada,
  rodadaPorId,
  serieBarras,
} from '../../data/derivados';
import { ID_SEU_PC } from '../../data/exemplo';
import { fmt, fmtPct } from '../../domain/formato';
import { GraficoRodadas } from './GraficoRodadas';
import { Iniciais } from './Iniciais';
import './Ranking.css';

interface Props {
  iniciais: string;
  aoConfirmarIniciais: (iniciais: string) => void;
}

/** "+6,1% acima da rodada 1" (ou "−x% abaixo"), da nota atual sobre a nota da rodada 1. */
function VariacaoRodada1({ atual, base }: { atual: number; base: number | null }) {
  if (base === null || base === 0) return null;
  const pct = ((atual - base) / base) * 100;
  const arred = Math.round(pct * 10) / 10;
  if (arred === 0) return <p className="pontuacao-variacao">igual à rodada 1</p>;
  const subiu = arred > 0;
  return (
    <p className="pontuacao-variacao">
      <strong className={subiu ? 'cor-ok' : 'cor-erro'}>{fmtPct(pct)}</strong> {subiu ? 'acima' : 'abaixo'} da rodada 1
    </p>
  );
}

/**
 * Ranking. Com dados de exemplo, como sempre; com dados reais (v0.7.0), pontuação, placar e barras
 * de nota mostram o estado vazio da nota (ela só existe na 0.9.0). As iniciais e a temperatura de
 * pico já são reais.
 */
export function Ranking({ iniciais, aoConfirmarIniciais }: Props) {
  const { rodadas, exemplo } = useRodadasDaTela();
  const nota = notaAtualSeuPc();
  const linhas = linhasPlacar();
  const posicao = linhas.findIndex((l) => l.id === ID_SEU_PC) + 1;
  const r1 = rodadaPorId(rodadas, 'r1');
  const r2 = rodadaPorId(rodadas, 'r2');
  const series: SerieBarras[] = [];
  if (r1) series.push(serieBarras(r1, r2 ? 'listrada' : 'cheia'));
  if (r2) series.push(serieBarras(r2, 'cheia'));

  return (
    <div className="tela">
      <h1 className="sr-only">Ranking</h1>
      <div className="ranking-grade">
        {exemplo ? (
          <Painel exemplo rotulo="Pontuação" className="ranking-pontuacao">
            <p className="pontuacao-rotulo rotulo-caps">Pontuação</p>
            <p className="pontuacao-numero">
              <Odometro texto={fmt(nota)} rotulo={`${fmt(nota)} pontos de 10.000`} />
              <span className="unidade" aria-hidden="true">
                pts
              </span>
            </p>
            <p className="pontuacao-posicao">
              posição <span className="pontuacao-posicao-num">{posicao}</span> de {linhas.length}
            </p>
            <VariacaoRodada1 atual={nota} base={r1 ? notaDaRodada(r1.id) : null} />
          </Painel>
        ) : (
          <Painel titulo="Pontuação" className="ranking-pontuacao">
            <NotaAindaNaoExiste />
          </Painel>
        )}

        <Painel rotulo="Iniciais" className="ranking-iniciais">
          <Iniciais valor={iniciais} aoConfirmar={aoConfirmarIniciais} />
        </Painel>

        <Painel titulo="Placar" exemplo={exemplo} className="ranking-placar">
          {exemplo ? (
            <>
              <Placar linhas={linhas} idSeuPc={ID_SEU_PC} iniciais={iniciais} />
              <p className="ranking-dica">Clique numa build para ver as peças e as fontes da nota.</p>
            </>
          ) : (
            // A Pontuação, logo acima, já explica por inteiro: aqui vai a versão curta.
            <NotaAindaNaoExiste compacto />
          )}
        </Painel>

        <div className="ranking-lado">
          <Painel titulo="Rodada 1 × Rodada 2" exemplo={exemplo} className="ranking-grafico">
            {exemplo ? (
              <BarrasRodadas
                categorias={CATEGORIAS_BARRAS}
                series={series}
                descricao="Nota por peça na rodada 1 e na rodada 2, de 0 a 10.000"
              />
            ) : (
              <NotaAindaNaoExiste compacto />
            )}
          </Painel>
          <GraficoRodadas rodadas={rodadas} exemplo={exemplo} />
        </div>
      </div>
    </div>
  );
}
