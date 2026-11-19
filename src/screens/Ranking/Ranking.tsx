import { BarrasRodadas } from '../../components/BarrasRodadas';
import { Odometro } from '../../components/Odometro';
import { Painel } from '../../components/Painel';
import { Placar } from '../../components/Placar';
import { CATEGORIAS_BARRAS, linhasPlacar, notaAtualSeuPc, rodadaPorId, serieBarras } from '../../data/derivados';
import { ID_SEU_PC } from '../../data/exemplo';
import { fmt, fmtPlacar } from '../../domain/formato';
import type { SerieBarras } from '../../components/BarrasRodadas';
import { Iniciais } from './Iniciais';
import './Ranking.css';

interface Props {
  iniciais: string;
  aoConfirmarIniciais: (iniciais: string) => void;
}

export function Ranking({ iniciais, aoConfirmarIniciais }: Props) {
  const nota = notaAtualSeuPc();
  const linhas = linhasPlacar();
  const posicao = linhas.findIndex((l) => l.id === ID_SEU_PC) + 1;
  const r1 = rodadaPorId('r1');
  const r2 = rodadaPorId('r2');
  const series: SerieBarras[] = [];
  if (r1) series.push(serieBarras(r1, 'r1'));
  if (r2) series.push(serieBarras(r2, 'r2'));

  return (
    <div className="tela">
      <h1 className="sr-only">Ranking</h1>
      <div className="ranking-grade">
        <Painel exemplo rotulo="Pontuação" className="ranking-pontuacao">
          <p className="pontuacao-rotulo">Pontuação</p>
          <p className="pontuacao-numero">
            <Odometro texto={fmtPlacar(nota)} rotulo={`${fmt(nota)} de 10.000`} />
          </p>
          <p className="pontuacao-posicao">
            posição <span className="pontuacao-posicao-num">{posicao}</span> de {linhas.length}
          </p>
        </Painel>

        <Painel rotulo="Iniciais" className="ranking-iniciais">
          <Iniciais valor={iniciais} aoConfirmar={aoConfirmarIniciais} />
        </Painel>

        <Painel titulo="Placar" exemplo className="ranking-placar">
          <Placar linhas={linhas} idSeuPc={ID_SEU_PC} iniciais={iniciais} />
          <p className="ranking-dica">Clique numa build para ver as peças e as fontes da nota.</p>
        </Painel>

        <Painel titulo="Rodada 1 × Rodada 2" exemplo className="ranking-grafico">
          <BarrasRodadas
            categorias={CATEGORIAS_BARRAS.map((c) => c.rotulo)}
            series={series}
            descricao="Nota por peça na rodada 1 e na rodada 2, de 0 a 10.000"
          />
        </Painel>
      </div>
    </div>
  );
}
