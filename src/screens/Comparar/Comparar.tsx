import { type ReactNode } from 'react';
import { useEstadoGuardado } from '../../estadoGuardado';
import { AmostraRodada } from '../../components/AmostraRodada';
import { BarrasRodadas, type SerieBarras } from '../../components/BarrasRodadas';
import { CampoSelect } from '../../components/Campo';
import { GraficoTemperatura, type SerieTemperatura } from '../../components/GraficoTemperatura';
import { Painel } from '../../components/Painel';
import {
  CATEGORIAS_BARRAS,
  nomeCurto,
  notaDaRodada,
  rodadaPorId,
  serieBarras,
  valorBench,
} from '../../data/derivados';
import { DURACAO_BATERIA_MIN, faixasBateria, rodadasExemplo, temperaturaPorRodada } from '../../data/exemplo';
import { fmt, fmtData, fmtPct } from '../../domain/formato';
import type { IdBench, Rodada } from '../../domain/tipos';
import './Comparar.css';

interface Props {
  inicialA?: string;
  inicialB?: string | null;
}

interface LinhaComparacao {
  rotulo: string;
  unidade: string;
  /** Temperatura: menor é melhor. */
  menorMelhor?: boolean;
  valor: (r: Rodada) => number | null;
}

function bench(id: IdBench, chave: string) {
  return (r: Rodada) => valorBench(r, id, chave);
}

const LINHAS: readonly LinhaComparacao[] = [
  { rotulo: 'Cinebench 2024 multi', unidade: 'pts', valor: bench('cinebench2024', 'multi') },
  { rotulo: 'Cinebench 2024 single', unidade: 'pts', valor: bench('cinebench2024', 'single') },
  { rotulo: 'CPU-Z multi', unidade: 'pts', valor: bench('cpuz', 'multi') },
  { rotulo: 'CPU-Z single', unidade: 'pts', valor: bench('cpuz', 'single') },
  { rotulo: 'FurMark 2 pontos', unidade: 'pts', valor: bench('furmark2', 'pontos') },
  { rotulo: 'CrystalDiskMark leitura seq.', unidade: 'MB/s', valor: bench('crystaldiskmark', 'leituraSeq') },
  { rotulo: 'CrystalDiskMark escrita seq.', unidade: 'MB/s', valor: bench('crystaldiskmark', 'escritaSeq') },
  { rotulo: 'Temperatura máx. CPU', unidade: '°C', menorMelhor: true, valor: bench('hwinfo', 'tempMaxCpu') },
  { rotulo: 'Temperatura máx. GPU', unidade: '°C', menorMelhor: true, valor: bench('hwinfo', 'tempMaxGpu') },
  { rotulo: 'Nota geral', unidade: '', valor: (r) => notaDaRodada(r.id) },
];

function mostrar(v: number | null, unidade: string): ReactNode {
  if (v === null) return '—';
  return unidade ? (
    <>
      {fmt(v)} <span className="unidade-tab">{unidade}</span>
    </>
  ) : (
    fmt(v)
  );
}

function Diferenca({ a, b, menorMelhor }: { a: number | null; b: number | null; menorMelhor?: boolean }) {
  if (a === null || b === null || a === 0) return <span className="mudo">—</span>;
  const pct = ((b - a) / a) * 100;
  const arred = Math.round(pct * 10) / 10;
  if (arred === 0) return <span className="mudo">{fmtPct(0)}</span>;
  const melhorou = menorMelhor ? arred < 0 : arred > 0;
  return (
    <span className={melhorou ? 'cor-ok' : 'cor-erro'}>
      {fmtPct(pct)}
      <span className="sr-only">{melhorou ? ' (melhorou)' : ' (piorou)'}</span>
    </span>
  );
}

/** "nenhuma" no 2º seletor: o Radix não aceita value="" em item, então vai um valor sentinela. */
const NENHUMA = 'nenhuma';

export function Comparar({ inicialA, inicialB }: Props) {
  const veioDeNavegacao = inicialA !== undefined || inicialB !== undefined;
  const forcadoA = rodadaPorId(inicialA) ? (inicialA as string) : veioDeNavegacao ? 'r1' : undefined;
  const [idA, setIdA] = useEstadoGuardado<string>('comparar.a', 'r1', forcadoA);
  const forcadoB = !veioDeNavegacao
    ? undefined
    : inicialB === null
      ? NENHUMA
      : inicialB && rodadaPorId(inicialB) && inicialB !== idA
        ? inicialB
        : inicialA
          ? NENHUMA
          : 'r2';
  const [idB, setIdB] = useEstadoGuardado<string>('comparar.b', 'r2', forcadoB);

  const a = rodadaPorId(idA);
  const b = idB !== NENHUMA ? rodadaPorId(idB) : undefined;

  function mudarA(novo: string) {
    setIdA(novo);
    if (novo === idB) setIdB(NENHUMA);
  }

  const rotuloRodada = (r: Rodada) => `${nomeCurto(r)} (${fmtData(r.data)})`;

  const series: SerieBarras[] = [];
  if (a) series.push(serieBarras(a, b ? 'listrada' : 'cheia'));
  if (b) series.push(serieBarras(b, 'cheia'));

  const temperaturas: SerieTemperatura[] = [];
  if (a) temperaturas.push({ rotulo: nomeCurto(a), estilo: b ? 'tracejada' : 'cheia', valores: temperaturaPorRodada[a.id] ?? [] });
  if (b) temperaturas.push({ rotulo: nomeCurto(b), estilo: 'cheia', valores: temperaturaPorRodada[b.id] ?? [] });

  return (
    <div className="tela">
      <div className="tela-cab">
        <div>
          <h1 className="tela-titulo">Comparar rodadas</h1>
          <p className="tela-sub">Escolha 1 rodada para ver os valores dela, ou 2 para ver o antes × depois.</p>
        </div>
        <div className="comparar-seletores">
          <CampoSelect
            rotulo="Rodada 1 (antes)"
            valor={idA}
            aoMudar={mudarA}
            opcoes={rodadasExemplo.map((r) => ({ valor: r.id, rotulo: r.nome }))}
          />
          <CampoSelect
            rotulo="Rodada 2 (depois)"
            valor={idB}
            aoMudar={setIdB}
            opcoes={[
              { valor: NENHUMA, rotulo: 'nenhuma' },
              ...rodadasExemplo.filter((r) => r.id !== idA).map((r) => ({ valor: r.id, rotulo: r.nome })),
            ]}
          />
        </div>
      </div>

      {a ? (
        <>
          <div className="grade-2">
            <Painel titulo={b ? 'Antes × depois' : 'Valores da rodada'} exemplo>
              <div className="tabela-caixa">
                <table className="tabela comparar-tabela">
                  <caption className="sr-only">
                    {b ? `${a.nome} comparada com ${b.nome}` : `Valores da ${a.nome}`}
                  </caption>
                  <colgroup>
                    <col className="comparar-col-teste" />
                    <col />
                    {b ? <col /> : null}
                    {b ? <col /> : null}
                  </colgroup>
                  <thead>
                    <tr>
                      <th scope="col">Teste</th>
                      <th scope="col" className="direita">
                        <span className="comparar-cab-cor"><AmostraRodada estilo={b ? 'listrada' : 'cheia'} tamanho={10} /></span>
                        {rotuloRodada(a)}
                      </th>
                      {b ? (
                        <th scope="col" className="direita">
                          <span className="comparar-cab-cor"><AmostraRodada estilo="cheia" tamanho={10} /></span>
                          {rotuloRodada(b)}
                        </th>
                      ) : null}
                      {b ? (
                        <th scope="col" className="direita">
                          Diferença
                        </th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody>
                    {LINHAS.map((l) => {
                      const va = l.valor(a);
                      const vb = b ? l.valor(b) : null;
                      return (
                        <tr key={l.rotulo} className={l.unidade === '' ? 'comparar-total' : undefined}>
                          <th scope="row">
                            {l.rotulo}
                            {l.menorMelhor ? <span className="comparar-dica">menor é melhor</span> : null}
                          </th>
                          <td className="direita">{mostrar(va, l.unidade)}</td>
                          {b ? <td className="direita">{mostrar(vb, l.unidade)}</td> : null}
                          {b ? (
                            <td className="direita">
                              <Diferenca a={va} b={vb} menorMelhor={l.menorMelhor} />
                            </td>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {!a.completa || (b && !b.completa) ? (
                <p className="comparar-nota">Traço (—): teste que não rodou nessa rodada (rodada incompleta).</p>
              ) : null}
            </Painel>

            <Painel titulo="Nota por peça" exemplo>
              <BarrasRodadas
                categorias={CATEGORIAS_BARRAS}
                series={series}
                descricao="Nota por peça das rodadas escolhidas, de 0 a 10.000"
              />
            </Painel>
          </div>

          <Painel titulo="Temperatura da CPU ao longo da bateria" exemplo>
            <GraficoTemperatura series={temperaturas} faixas={faixasBateria} duracaoMin={DURACAO_BATERIA_MIN} />
          </Painel>
        </>
      ) : null}
    </div>
  );
}
