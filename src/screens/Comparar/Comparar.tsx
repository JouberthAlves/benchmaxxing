import { type ReactNode } from 'react';
import { useEstadoGuardado } from '../../estadoGuardado';
import { AmostraRodada } from '../../components/AmostraRodada';
import { BarrasRodadas, type SerieBarras } from '../../components/BarrasRodadas';
import { CampoSelect } from '../../components/Campo';
import { Diferenca } from '../../components/Diferenca';
import { GraficoTemperatura, type SerieTemperatura } from '../../components/GraficoTemperatura';
import { Painel } from '../../components/Painel';
import { TabelaJogo } from '../../components/jogos/TabelaJogo';
import '../../components/jogos/jogos.css';
import { CATEGORIAS_BARRAS, nomeCurto, notaDaRodada, rodadaPorId, serieBarras, valorBench } from '../../data/derivados';
import { DURACAO_BATERIA_MIN, faixasBateria, rodadasExemplo, temperaturaPorRodada } from '../../data/exemplo';
import { fmt, fmtData } from '../../domain/formato';
import { condicaoJogo, JOGOS_CONHECIDOS, idDoJogo, medicaoDe, mesmasCondicoes } from '../../domain/jogos';
import type { MedicaoJogo } from '../../domain/tipos';
import { usePerfil } from '../../perfil';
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
  if (a)
    temperaturas.push({
      rotulo: nomeCurto(a),
      estilo: b ? 'tracejada' : 'cheia',
      valores: temperaturaPorRodada[a.id] ?? [],
    });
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
                        <span className="comparar-cab-cor">
                          <AmostraRodada estilo={b ? 'listrada' : 'cheia'} tamanho={10} />
                        </span>
                        {rotuloRodada(a)}
                      </th>
                      {b ? (
                        <th scope="col" className="direita">
                          <span className="comparar-cab-cor">
                            <AmostraRodada estilo="cheia" tamanho={10} />
                          </span>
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

          <JogosComparados a={a} b={b} />
        </>
      ) : null}
    </div>
  );
}

/**
 * Nome do jogo: do perfil, senão o nome guardado na medição (jogo que deixou de ser acompanhado),
 * senão o do catálogo. Nunca o id.
 */
function nomeDoJogo(
  id: string,
  jogosPerfil: readonly { id: string; nome: string }[],
  medicoes: readonly (MedicaoJogo | undefined)[],
): string {
  return (
    jogosPerfil.find((j) => j.id === id)?.nome ??
    medicoes.find((m) => m?.nome)?.nome ??
    JOGOS_CONHECIDOS.find((j) => idDoJogo(j.nome) === id)?.nome ??
    'Jogo que não é mais acompanhado'
  );
}

/** Seção "Jogos" (v0.4.0): uma tabela por jogo medido nas rodadas escolhidas. Fora da nota. */
function JogosComparados({ a, b }: { a: Rodada; b: Rodada | undefined }) {
  const { perfil } = usePerfil();
  const ids: string[] = [];
  for (const m of [...(a.jogos ?? []), ...(b?.jogos ?? [])]) if (!ids.includes(m.jogoId)) ids.push(m.jogoId);
  // Na ordem do perfil; os que não são mais acompanhados vão pro fim.
  const ordem = (id: string) => {
    const i = perfil.jogos.findIndex((j) => j.id === id);
    return i === -1 ? Number.MAX_SAFE_INTEGER : i;
  };
  ids.sort((x, y) => ordem(x) - ordem(y));

  return (
    <Painel titulo="Jogos" exemplo>
      {ids.length === 0 ? (
        <p className="mudo">Nenhum jogo medido {b ? 'nessas rodadas' : 'nessa rodada'}.</p>
      ) : (
        <ul className="jogos-lista">
          {ids.map((id, i) => {
            const ma = medicaoDe(a, id);
            const mb = b ? medicaoDe(b, id) : undefined;
            const nome = nomeDoJogo(id, perfil.jogos, [mb, ma]);
            const condicao = ma ?? mb;
            const faltou = b ? (!ma ? a : !mb ? b : null) : null;
            const naoVale = b && ma && mb && !mesmasCondicoes(ma, mb);
            return (
              <li key={id} className="jogo-bloco" style={{ animationDelay: `${i * 40}ms` }}>
                <h3 className="jogo-titulo">
                  {nome}
                  {condicao ? <span className="jogo-condicao">{condicaoJogo(condicao)}</span> : null}
                </h3>
                <TabelaJogo
                  legenda={b ? `${nome}: ${a.nome} comparada com ${b.nome}` : `${nome}: ${a.nome}`}
                  colunas={
                    b
                      ? [
                          { rotulo: nomeCurto(a), valores: ma ?? null },
                          { rotulo: nomeCurto(b), valores: mb ?? null },
                        ]
                      : [{ rotulo: nomeCurto(a), valores: ma ?? null }]
                  }
                  diferenca={Boolean(b)}
                  diferencaNeutra={Boolean(naoVale)}
                />
                {faltou ? <p className="mudo jogo-nota">Sem medição na {nomeCurto(faltou)}.</p> : null}
                {naoVale ? (
                  <p className="cor-aviso jogo-nota">
                    A comparação não vale: na {nomeCurto(a)} foi {condicaoJogo(ma)} e na {nomeCurto(b)},{' '}
                    {condicaoJogo(mb)}.
                  </p>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      <p className="comparar-nota">Os jogos ficam fora da nota.</p>
    </Painel>
  );
}
