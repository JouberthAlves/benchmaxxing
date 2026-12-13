import { type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { useEstadoGuardado } from '../../estadoGuardado';
import { AmostraRodada } from '../../components/AmostraRodada';
import { Aviso } from '../../components/Aviso';
import { BarrasRodadas, type SerieBarras } from '../../components/BarrasRodadas';
import { CampoSelect } from '../../components/Campo';
import { Diferenca } from '../../components/Diferenca';
import { BotaoVerExemplo, EstadoVazio } from '../../components/EstadoVazio';
import { GraficoTemperatura, type SerieTemperatura } from '../../components/GraficoTemperatura';
import { Painel } from '../../components/Painel';
import { TabelaJogo } from '../../components/jogos/TabelaJogo';
import '../../components/jogos/jogos.css';
import { useNotasDaTela } from '../../dados';
import { CATEGORIAS_BARRAS, nomeCurto, rodadaPorId, serieBarras } from '../../data/derivados';
import { DURACAO_BATERIA_MIN, faixasBateria, temperaturaPorRodada } from '../../data/exemplo';
import { variacoesDentroDoRuido } from '../../domain/avisos';
import { fmt, fmtData } from '../../domain/formato';
import { textoNotaGeral, type NotaDaRodada } from '../../domain/nota';
import { condicaoJogo, JOGOS_CONHECIDOS, idDoJogo, medicaoDe, mesmasCondicoes } from '../../domain/jogos';
import { textoMudancas } from '../../domain/mudancas';
import type { MedicaoJogo } from '../../domain/tipos';
import { useIrPara } from '../../navegacao';
import { usePerfil } from '../../perfil';
import type { Rodada } from '../../domain/tipos';
import { duracaoDoEixo } from '../../components/eixoTempo';
import {
  avisoDasBaterias,
  comPorcentagem,
  LINHAS,
  linhaNotaGeral,
  linhasReaisPara,
  PECAS_DA_BATERIA,
  UNIDADE_BLENDER,
  type LinhaComparacao,
} from './linhas';
import { alinhamento, faixasDaRodada, logDoHwinfo, minutosDoLog, NOME_TRECHO, serieDaRodada } from './temperatura';
import './Comparar.css';

interface Props {
  inicialA?: string;
  inicialB?: string | null;
}

/** v0.12.0: as amostras por minuto do Blender com até 1 casa ("190,3"), como no artboard "Leitura". */
const fmtBlender = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

/**
 * O valor de uma linha numa rodada. v0.12.0: nas linhas que juntam as duas baterias (CPU e GPU), o
 * teste da rodada vai antes do número ("CPU-Z 6.290", "Blender 190,3"), com a unidade dele.
 */
function mostrar(l: LinhaComparacao, r: Rodada): ReactNode {
  const v = l.valor(r);
  if (v === null) return '—';
  // A nota geral (sem unidade) acima do topo: "+10.000".
  if (!l.unidade) return textoNotaGeral(v);
  const teste = l.teste?.(r);
  const unidade = teste?.unidade ?? l.unidade;
  return (
    <>
      {teste ? `${teste.nome} ` : null}
      {unidade === UNIDADE_BLENDER ? fmtBlender.format(v) : fmt(v)} <span className="unidade-tab">{unidade}</span>
    </>
  );
}

/** "nenhuma" no 2º seletor: o Radix não aceita value="" em item, então vai um valor sentinela. */
const NENHUMA = 'nenhuma';

/**
 * Comparar rodadas. Os valores medidos (e a diferença em %), a nota geral e a nota por peça (v0.9.0:
 * calculadas nos dois modos), a curva de temperatura e os jogos.
 */
export function Comparar({ inicialA, inicialB }: Props) {
  const { rodadas, exemplo, carregando, notas } = useNotasDaTela();
  const irPara = useIrPara();

  if (!exemplo && carregando) {
    return (
      <p className="mudo" role="status">
        Carregando as rodadas…
      </p>
    );
  }

  if (!exemplo && rodadas.length === 0) {
    return (
      <div className="tela">
        <div className="tela-cab">
          <div>
            <h1 className="tela-titulo">Comparar rodadas</h1>
            <p className="tela-sub">Escolha 1 rodada para ver os valores dela, ou 2 para ver o antes × depois.</p>
          </div>
        </div>
        <Painel titulo="Rodadas">
          <EstadoVazio
            titulo="Nenhuma rodada ainda"
            acoes={
              <>
                <Button type="button" onClick={() => irPara('nova-rodada')}>
                  Fazer a primeira rodada
                </Button>
                <BotaoVerExemplo />
              </>
            }
          >
            <p>Faça uma rodada pra ver os valores dela aqui; com duas, o antes × depois.</p>
          </EstadoVazio>
        </Painel>
      </div>
    );
  }

  return (
    <CompararRodadas
      // Trocar entre exemplo e dados reais recomeça a escolha.
      key={exemplo ? 'exemplo' : 'real'}
      rodadas={rodadas}
      notas={notas}
      exemplo={exemplo}
      inicialA={inicialA}
      inicialB={inicialB}
    />
  );
}

function CompararRodadas({
  rodadas,
  notas,
  exemplo,
  inicialA,
  inicialB,
}: Props & { rodadas: readonly Rodada[]; notas: ReadonlyMap<string, NotaDaRodada>; exemplo: boolean }) {
  const prefixo = exemplo ? 'comparar' : 'comparar.real';
  // Padrão: as duas mais recentes (nos exemplos, a rodada 1 e a 2); com uma rodada só, ela e "nenhuma".
  const padraoA = exemplo ? 'r1' : ((rodadas[rodadas.length - 2] ?? rodadas[rodadas.length - 1])?.id ?? '');
  const padraoB = exemplo ? 'r2' : rodadas.length >= 2 ? (rodadas[rodadas.length - 1]?.id ?? NENHUMA) : NENHUMA;
  const veioDeNavegacao = inicialA !== undefined || inicialB !== undefined;
  const forcadoA = rodadaPorId(rodadas, inicialA) ? (inicialA as string) : veioDeNavegacao ? padraoA : undefined;
  const [idGuardadoA, setIdA] = useEstadoGuardado<string>(`${prefixo}.a`, padraoA, forcadoA);
  // Rodada guardada que foi excluída: volta ao padrão.
  const idA = rodadaPorId(rodadas, idGuardadoA) ? idGuardadoA : padraoA;
  const forcadoB = !veioDeNavegacao
    ? undefined
    : inicialB === null
      ? NENHUMA
      : inicialB && rodadaPorId(rodadas, inicialB) && inicialB !== idA
        ? inicialB
        : inicialA
          ? NENHUMA
          : padraoB;
  const [idGuardadoB, setIdB] = useEstadoGuardado<string>(`${prefixo}.b`, padraoB, forcadoB);
  const idB =
    idGuardadoB === NENHUMA || (rodadaPorId(rodadas, idGuardadoB) && idGuardadoB !== idA)
      ? idGuardadoB
      : padraoB !== idA
        ? padraoB
        : NENHUMA;

  const a = rodadaPorId(rodadas, idA);
  const b = idB !== NENHUMA ? rodadaPorId(rodadas, idB) : undefined;
  const linhas = [
    ...(exemplo ? LINHAS : linhasReaisPara([a, b])),
    linhaNotaGeral((r) => notas.get(r.id)?.geral ?? null),
  ];
  const temTraco = a ? linhas.some((l) => l.valor(a) === null || (b ? l.valor(b) === null : false)) : false;
  // v0.12.0: rodadas de baterias diferentes (Clássica e Blender): CPU, GPU e a nota geral sem a %.
  const avisoBaterias = avisoDasBaterias(a, b);
  // v0.14.0 (sinal 5 dos avisos): a mudança menor que a variação normal entre rodadas, só informativa.
  // Rodadas de baterias diferentes não se comparam (a tabela já tira a % nesse caso).
  const dentroDoRuido = a && b && !avisoBaterias ? variacoesDentroDoRuido(b, a) : [];

  function mudarA(novo: string) {
    setIdA(novo);
    if (novo === idB) setIdB(NENHUMA);
  }

  const rotuloRodada = (r: Rodada) => `${nomeCurto(r)} (${fmtData(r.data)})`;

  const series: SerieBarras[] = [];
  const notaA = a ? notas.get(a.id) : undefined;
  const notaB = b ? notas.get(b.id) : undefined;
  if (a && notaA) series.push(serieBarras(a, notaA, b ? 'listrada' : 'cheia'));
  if (b && notaB) series.push(serieBarras(b, notaB, 'cheia'));

  const comLog = [a, b].filter((r): r is Rodada => r !== undefined && logDoHwinfo(r) !== null);
  const semLog = [a, b].filter((r): r is Rodada => r !== undefined && logDoHwinfo(r) === null);
  // Duas rodadas com log: as curvas alinhadas pelo início de um teste em comum (o log de cada uma pode
  // ter sido ligado minutos antes ou depois dos testes). As faixas são as da primeira.
  const { deslocamentosS, teste: alinhadoPor } = alinhamento(comLog);
  const deslocamento = (r: Rodada) => deslocamentosS[comLog.indexOf(r)] ?? 0;

  const temperaturas: SerieTemperatura[] = [];
  if (exemplo) {
    if (a)
      temperaturas.push({
        rotulo: nomeCurto(a),
        estilo: b ? 'tracejada' : 'cheia',
        valores: temperaturaPorRodada[a.id] ?? [],
      });
    if (b) temperaturas.push({ rotulo: nomeCurto(b), estilo: 'cheia', valores: temperaturaPorRodada[b.id] ?? [] });
  } else {
    // v0.8.0: a série e os trechos reais do log do HWiNFO, quando a rodada tem.
    const sa = a ? serieDaRodada(a, nomeCurto(a), b ? 'tracejada' : 'cheia', deslocamento(a)) : null;
    const sb = b ? serieDaRodada(b, nomeCurto(b), 'cheia', deslocamento(b)) : null;
    if (sa) temperaturas.push(sa);
    if (sb) temperaturas.push(sb);
  }
  const faixasReais = comLog[0] ? faixasDaRodada(comLog[0], deslocamento(comLog[0])) : [];
  const duracaoReal = duracaoDoEixo(minutosDoLog(comLog, deslocamentosS));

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
            opcoes={rodadas.map((r) => ({ valor: r.id, rotulo: r.nome }))}
            dica={textoMudancas(a?.mudancas, true) ?? undefined}
          />
          <CampoSelect
            rotulo="Rodada 2 (depois)"
            valor={idB}
            aoMudar={setIdB}
            opcoes={[
              { valor: NENHUMA, rotulo: 'nenhuma' },
              ...rodadas.filter((r) => r.id !== idA).map((r) => ({ valor: r.id, rotulo: r.nome })),
            ]}
            dica={textoMudancas(b?.mudancas, true) ?? undefined}
          />
        </div>
      </div>

      {avisoBaterias ? <Aviso>{avisoBaterias}</Aviso> : null}

      {a ? (
        <>
          <div className="grade-2">
            <Painel titulo={b ? 'Antes × depois' : 'Valores da rodada'} exemplo={exemplo}>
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
                    {linhas.map((l) => (
                      <tr key={l.rotulo} className={l.unidade === '' ? 'comparar-total' : undefined}>
                        <th scope="row">
                          {l.rotulo}
                          {l.menorMelhor ? <span className="comparar-dica">menor é melhor</span> : null}
                        </th>
                        <td className="direita">{mostrar(l, a)}</td>
                        {b ? <td className="direita">{mostrar(l, b)}</td> : null}
                        {b ? (
                          <td className="direita">
                            {comPorcentagem(l, a, b) ? (
                              <Diferenca a={l.valor(a)} b={l.valor(b)} menorMelhor={l.menorMelhor} />
                            ) : (
                              <>
                                <span className="mudo" aria-hidden="true">
                                  —
                                </span>
                                <span className="sr-only">não se compara</span>
                              </>
                            )}
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {exemplo && (!a.completa || (b && !b.completa)) ? (
                <p className="comparar-nota">Traço (—): teste que não rodou nessa rodada (rodada incompleta).</p>
              ) : null}
              {!exemplo && temTraco ? (
                <p className="comparar-nota">Traço (—): teste que não rodou, ou que ficou sem esse número.</p>
              ) : null}
              {avisoBaterias ? (
                <p className="comparar-nota">
                  CPU, GPU e a nota geral ficam lado a lado, sem a %: a diferença só aparece entre rodadas da mesma
                  bateria. Disco, temperatura e jogos continuam com a %.
                </p>
              ) : null}
              {dentroDoRuido.length > 0 ? (
                <ul className="comparar-nota comparar-ruido">
                  {dentroDoRuido.map((v) => (
                    <li key={`${v.bench}.${v.chave}`}>{v.texto}</li>
                  ))}
                </ul>
              ) : null}
            </Painel>

            <Painel titulo="Nota por peça" exemplo={exemplo}>
              <BarrasRodadas
                categorias={CATEGORIAS_BARRAS}
                series={series}
                descricao="Nota por peça das rodadas escolhidas, de 0 a 10.000"
                semVariacao={avisoBaterias ? PECAS_DA_BATERIA : undefined}
              />
            </Painel>
          </div>

          <Painel titulo="Temperatura da CPU ao longo da bateria" exemplo={exemplo}>
            {exemplo ? (
              <GraficoTemperatura series={temperaturas} faixas={faixasBateria} duracaoMin={DURACAO_BATERIA_MIN} />
            ) : temperaturas.length > 0 ? (
              <>
                <GraficoTemperatura series={temperaturas} faixas={faixasReais} duracaoMin={duracaoReal} />
                {comLog.length > 1 && comLog[0] ? (
                  <p className="comparar-nota">
                    {alinhadoPor
                      ? `Curvas alinhadas pelo início do ${NOME_TRECHO[alinhadoPor].nome}; as faixas são as da ${nomeCurto(comLog[0])}.`
                      : `As faixas são as da ${nomeCurto(comLog[0])}: os logs não têm um teste em comum pra alinhar as curvas.`}
                  </p>
                ) : null}
                {semLog.length > 0 ? (
                  <p className="comparar-nota">
                    {semLog.map((r) => nomeCurto(r)).join(' e ')} sem o log do HWiNFO: fica fora da curva.
                  </p>
                ) : null}
              </>
            ) : (
              <EstadoVazio acoes={<BotaoVerExemplo tamanho="sm" />}>
                <p className="mudo">
                  A curva de temperatura vem do log do HWiNFO: importe o CSV dele na Nova rodada pra ver a curva aqui.
                </p>
              </EstadoVazio>
            )}
          </Painel>

          <JogosComparados a={a} b={b} exemplo={exemplo} />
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
function JogosComparados({ a, b, exemplo }: { a: Rodada; b: Rodada | undefined; exemplo: boolean }) {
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
    <Painel titulo="Jogos" exemplo={exemplo}>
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
