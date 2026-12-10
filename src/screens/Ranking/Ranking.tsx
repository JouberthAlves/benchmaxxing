import { BarrasRodadas, type SerieBarras } from '../../components/BarrasRodadas';
import { NotaSemRodada } from '../../components/EstadoVazio';
import { Odometro } from '../../components/Odometro';
import { Painel } from '../../components/Painel';
import { Placar } from '../../components/Placar';
import { AltitudeTema, CarimboTema, ContaGiros, MangaPontuacao } from '../../components/tema/DetalhesTema';
import { useNotasDaTela } from '../../dados';
import {
  CATEGORIAS_BARRAS,
  ID_SEU_PC,
  linhasPlacar,
  nomeCurto,
  posicaoSeuPc,
  primeiraRodada,
  serieBarras,
  ultimaRodada,
  variacaoSobrePrimeira,
} from '../../data/derivados';
import { BUILDS } from '../../domain/builds';
import { fmtPct } from '../../domain/formato';
import { textoNotaGeral } from '../../domain/nota';
import { useTema } from '../../tema';
import { GraficoRodadas } from './GraficoRodadas';
import { Iniciais } from './Iniciais';
import './Ranking.css';

interface Props {
  iniciais: string;
  aoConfirmarIniciais: (iniciais: string) => void;
}

/** Sem rodada, o seu PC não tem nota: a Pontuação diz como entrar no placar. */
const TEXTO_SEM_RODADA = 'Faça uma rodada para o seu PC entrar no placar.';

/** O rótulo da nota geral pra o leitor de tela (no odômetro e no conta-giros da Garagem). */
function rotuloPontuacao(nota: number): string {
  const texto = textoNotaGeral(nota);
  return nota > 10000 ? `${texto} pontos, acima da escala` : `${texto} pontos de 10.000`;
}

/**
 * "+6,1% acima da primeira rodada" (ou "−x% abaixo"): a última rodada sobre a primeira por data. O
 * nome da rodada é livre e a "Rodada 1" pode ter sido excluída, por isso o texto não cita o nome.
 */
function VariacaoRodada1({ pct }: { pct: number | null }) {
  if (pct === null) return null;
  const arred = Math.round(pct * 10) / 10;
  if (arred === 0) return <p className="pontuacao-variacao">igual à primeira rodada</p>;
  const subiu = arred > 0;
  return (
    <p className="pontuacao-variacao">
      <strong className={subiu ? 'cor-ok' : 'cor-erro'}>{fmtPct(pct)}</strong> {subiu ? 'acima' : 'abaixo'} da primeira rodada
    </p>
  );
}

/**
 * Ranking (v0.9.0): o placar com as builds da base e o seu PC (nota da última rodada), as barras por
 * peça da primeira × última rodada e o gráfico de linha. As mesmas contas nos dois modos; o exemplo
 * só troca as rodadas (e as peças).
 */
export function Ranking({ iniciais, aoConfirmarIniciais }: Props) {
  const { rodadas, exemplo, notas } = useNotasDaTela();
  // v0.10.0: os detalhes do tema no card da pontuação (carimbo, mascote, conta-giros, altitude).
  const tema = useTema();
  const ultima = ultimaRodada(rodadas);
  const primeira = primeiraRodada(rodadas);
  const notaUltima = ultima ? notas.get(ultima.id) : undefined;
  const notaPrimeira = primeira ? notas.get(primeira.id) : undefined;
  const nota = notaUltima?.geral ?? null;
  const linhas = linhasPlacar(BUILDS, nota);
  const posicao = posicaoSeuPc(linhas);
  const variacao =
    primeira && ultima && primeira.id !== ultima.id
      ? variacaoSobrePrimeira(nota, notaPrimeira?.geral ?? null)
      : null;

  const series: SerieBarras[] = [];
  const comparando = Boolean(primeira && ultima && primeira.id !== ultima.id);
  if (primeira && notaPrimeira && comparando) series.push(serieBarras(primeira, notaPrimeira, 'listrada'));
  if (ultima && notaUltima) series.push(serieBarras(ultima, notaUltima, 'cheia'));
  const tituloBarras =
    comparando && primeira && ultima ? `${nomeCurto(primeira)} × ${nomeCurto(ultima)}` : 'Nota por peça';

  return (
    <div className="tela">
      <h1 className="sr-only">Ranking</h1>
      <div className="ranking-grade">
        {nota !== null && posicao !== null ? (
          <Painel exemplo={exemplo} rotulo="Pontuação" className="ranking-pontuacao">
            <MangaPontuacao tema={tema} posicao={posicao} />
            <p className="pontuacao-rotulo rotulo-caps">Pontuação</p>
            {tema === 'garagem' ? (
              <div className="pontuacao-giros">
                <ContaGiros nota={nota} rotulo={rotuloPontuacao(nota)} />
              </div>
            ) : (
              <p className="pontuacao-numero">
                <Odometro texto={textoNotaGeral(nota)} rotulo={rotuloPontuacao(nota)} />
                <span className="unidade" aria-hidden="true">
                  pts
                </span>
                <CarimboTema tema={tema} />
              </p>
            )}
            <AltitudeTema tema={tema} nota={nota} />
            <p className="pontuacao-posicao">
              Posição <span className="pontuacao-posicao-num">{posicao}</span> de {linhas.length}
            </p>
            <VariacaoRodada1 pct={variacao} />
          </Painel>
        ) : (
          <Painel titulo="Pontuação" className="ranking-pontuacao">
            <NotaSemRodada texto={TEXTO_SEM_RODADA} />
          </Painel>
        )}

        <Painel rotulo="Iniciais" className="ranking-iniciais">
          <Iniciais valor={iniciais} aoConfirmar={aoConfirmarIniciais} />
        </Painel>

        <Painel titulo="Placar" exemplo={exemplo} className="ranking-placar">
          <Placar linhas={linhas} idSeuPc={ID_SEU_PC} iniciais={iniciais} />
          <p className="ranking-dica">Clique numa build para ver as peças e a nota de cada uma.</p>
        </Painel>

        <div className="ranking-lado">
          <Painel titulo={tituloBarras} exemplo={exemplo} className="ranking-grafico">
            {series.length > 0 ? (
              <BarrasRodadas
                categorias={CATEGORIAS_BARRAS}
                series={series}
                descricao={
                  comparando
                    ? 'Nota por peça na primeira e na última rodada, de 0 a 10.000'
                    : 'Nota por peça na última rodada, de 0 a 10.000'
                }
              />
            ) : (
              <NotaSemRodada compacto />
            )}
          </Painel>
          <GraficoRodadas rodadas={rodadas} notas={notas} exemplo={exemplo} />
        </div>
      </div>
    </div>
  );
}
