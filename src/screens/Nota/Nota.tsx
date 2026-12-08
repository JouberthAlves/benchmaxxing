import { useEstadoGuardado } from '../../estadoGuardado';
import { Aviso } from '../../components/Aviso';
import { CampoSelect } from '../../components/Campo';
import { estiloCorPeca } from '../../components/corPeca';
import { Odometro } from '../../components/Odometro';
import { NotaAindaNaoExiste } from '../../components/EstadoVazio';
import { Painel } from '../../components/Painel';
import { useDados, useRodadasDaTela } from '../../dados';
import { rodadaPorId } from '../../data/derivados';
import { ID_RODADA_ATUAL, modelosSeuPc, notasPorRodada, testesFaltando } from '../../data/exemplo';
import { fmt } from '../../domain/formato';
import { avaliarRodada, PESOS_REAIS, type PecaPontuada } from '../../domain/metodologia';
import { calcularNotaGeral, NOTA_MAXIMA, ORDEM_NOTA, PESOS, ROTULO_NOTA } from '../../domain/nota';
import { AMOSTRA_MINIMA, REFERENCIAS } from '../../domain/referencias';
import './Nota.css';

interface Props {
  rodadaInicial?: string;
}

/** Nota do seu PC. Com dados reais (v0.9.0), pelo Blender rodado pelo app na Nova rodada. */
export function Nota({ rodadaInicial }: Props) {
  const { verExemplo } = useDados();
  if (!verExemplo) return <NotaReal rodadaInicial={rodadaInicial} />;
  return <NotaExemplo rodadaInicial={rodadaInicial} />;
}

const ROTULO_REAL: Readonly<Record<PecaPontuada, string>> = { cpu: 'Processador', gpu: 'Placa de vídeo' };

function NotaReal({ rodadaInicial }: Props) {
  const { rodadas } = useRodadasDaTela();
  const comBlender = rodadas.filter((r) => r.resultados.some((x) => x.bench === 'blenderCpu' || x.bench === 'blenderGpu'));
  const [rodadaId, setRodadaId] = useEstadoGuardado<string>(
    'nota.rodadaReal',
    comBlender.at(-1)?.id ?? '',
    rodadaPorId(comBlender, rodadaInicial) ? (rodadaInicial as string) : undefined,
  );
  const rodada = rodadaPorId(comBlender, rodadaId) ?? comBlender.at(-1);

  if (!rodada) {
    return (
      <div className="tela">
        <div className="tela-cab">
          <div>
            <h1 className="tela-titulo">Nota do seu PC</h1>
            <p className="tela-sub">Cada peça comparada no ranking do próprio benchmark.</p>
          </div>
        </div>
        <Painel titulo="Nota por peça">
          <NotaAindaNaoExiste />
        </Painel>
      </div>
    );
  }

  const { pecas, nota } = avaliarRodada(rodada);
  return (
    <div className="tela">
      <Painel rotulo="Nota do seu PC" className="nota-cab">
        <div className="nota-cab-grade">
          <div className="nota-cab-valor">
            <h1 className="nota-cab-titulo">Nota do seu PC</h1>
            <p className="nota-cab-numero">
              {nota ? (
                <>
                  <Odometro texto={fmt(nota.nota)} rotulo={fmt(nota.nota)} className="nota-cab-odometro" />
                  <span className="nota-cab-de">de 10.000{nota.parcial ? ' (parcial)' : ''}</span>
                </>
              ) : (
                <span className="nota-cab-de">sem nota: o teste rodado não bate com a base</span>
              )}
            </p>
          </div>
          <CampoSelect
            className="nota-cab-seletor"
            rotulo="Rodada"
            valor={rodada.id}
            aoMudar={setRodadaId}
            opcoes={comBlender.map((r) => ({ valor: r.id, rotulo: r.nome }))}
          />
        </div>
      </Painel>

      {nota?.parcial ? (
        <Aviso>
          <strong className="cor-aviso">Nota parcial:</strong> só entrou a peça que tem teste do Blender nesta rodada. Rode
          o outro teste na Nova rodada pra completar.
        </Aviso>
      ) : null}

      <div className="grade-2">
        <Painel titulo="Nota por peça">
          <ul className="nota-lista">
            {(['cpu', 'gpu'] as const).map((peca) => {
              const a = pecas[peca];
              return (
                <li key={peca} className="nota-item" style={estiloCorPeca(peca)}>
                  <div className="nota-item-nome">
                    <span className="nota-item-cab">
                      <span className="marca-peca" aria-hidden="true" />
                      <span className="nota-item-tipo">{ROTULO_REAL[peca]}</span>
                    </span>
                    <span className="nota-item-modelo">{a?.modelo?.modelo ?? (a ? 'modelo fora da base' : 'sem teste do Blender')}</span>
                  </div>
                  <div className="barra-h" aria-hidden="true">
                    <div className="barra-h-cheia" style={{ width: `${((a?.indice ?? 0) / NOTA_MAXIMA) * 100}%` }} />
                  </div>
                  <span className="nota-item-num">{a ? fmt(a.indice) : '—'}</span>
                  <span className="nota-item-peso">peso {PESOS_REAIS[peca]}%</span>
                  <p className="nota-item-expl">
                    {a
                      ? [
                          `${fmt(Math.round(a.pontuacao))} amostras por minuto`,
                          a.percentil !== null && a.modelo ? `melhor que ${a.percentil}% dos ${a.modelo.modelo}` : null,
                          `${a.posicao}º de ${a.totalModelos} modelos`,
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : 'Rode o Blender Benchmark na Nova rodada pra essa peça entrar na nota.'}
                  </p>
                  {a?.avisos.map((t) => (
                    <p key={t} className="nota-item-expl mudo">
                      {t}
                    </p>
                  ))}
                </li>
              );
            })}
            {(['armazenamento', 'ram'] as const).map((tipo) => (
              <li key={tipo} className="nota-item" style={estiloCorPeca(tipo)}>
                <div className="nota-item-nome">
                  <span className="nota-item-cab">
                    <span className="marca-peca" aria-hidden="true" />
                    <span className="nota-item-tipo">{ROTULO_NOTA[tipo]}</span>
                  </span>
                  <span className="nota-item-modelo">fora da nota</span>
                </div>
                <p className="nota-item-expl">Sem referência pública compatível: os números ficam no Comparar, mas não viram nota.</p>
              </li>
            ))}
          </ul>
        </Painel>

        <Painel titulo="Como a nota é calculada">
          <p className="nota-formula">
            Cada peça é comparada com os resultados públicos do Blender Open Data ({REFERENCIAS.fonte.snapshot}, Blender{' '}
            {REFERENCIAS.versaoBlender}). O índice de 0 a 10.000 só traduz a posição: 10.000 é a mediana do modelo mais rápido
            com pelo menos {AMOSTRA_MINIMA} resultados. A nota do PC é a média das peças avaliadas; peça sem teste fica de
            fora, nunca vale zero.
          </p>
        </Painel>
      </div>
    </div>
  );
}

function NotaExemplo({ rodadaInicial }: Props) {
  // As rodadas vêm do contexto (com verExemplo, as de exemplo), não de data/exemplo.ts direto.
  const { rodadas } = useRodadasDaTela();
  const [rodadaId, setRodadaId] = useEstadoGuardado<string>(
    'nota.rodada',
    ID_RODADA_ATUAL,
    rodadaPorId(rodadas, rodadaInicial) ? (rodadaInicial as string) : undefined,
  );
  const rodada = rodadaPorId(rodadas, rodadaId);
  const notas = notasPorRodada[rodadaId] ?? [];
  const geral = calcularNotaGeral(notas);
  const faltando = testesFaltando[rodadaId] ?? [];
  const itens = ORDEM_NOTA.flatMap((tipo) => notas.filter((n) => n.tipo === tipo));

  return (
    <div className="tela">
      <Painel exemplo rotulo="Nota do seu PC" className="nota-cab">
        <div className="nota-cab-grade">
          <div className="nota-cab-valor">
            <h1 className="nota-cab-titulo">Nota do seu PC</h1>
            <p className="nota-cab-numero">
              <Odometro texto={fmt(geral)} rotulo={fmt(geral)} className="nota-cab-odometro" />
              <span className="nota-cab-de">de 10.000</span>
            </p>
          </div>
          <CampoSelect
            className="nota-cab-seletor"
            rotulo="Rodada"
            valor={rodadaId}
            aoMudar={setRodadaId}
            opcoes={rodadas.map((r) => ({
              valor: r.id,
              rotulo: `${r.nome}${r.completa ? '' : ' (incompleta)'}`,
            }))}
          />
        </div>
      </Painel>

      {rodada && !rodada.completa ? (
        <Aviso>
          <strong className="cor-aviso">Sua nota será afetada:</strong> faltam testes da bateria (
          {faltando.join(', ')}). Rode a bateria inteira pra entrar no ranking com a nota certa.
        </Aviso>
      ) : null}

      <div className="grade-2">
        <Painel titulo="Nota por peça" exemplo>
          <ul className="nota-lista">
            {itens.map((n) => (
              <li key={n.tipo} className="nota-item" style={estiloCorPeca(n.tipo)}>
                <div className="nota-item-nome">
                  <span className="nota-item-cab">
                    <span className="marca-peca" aria-hidden="true" />
                    <span className="nota-item-tipo">{ROTULO_NOTA[n.tipo]}</span>
                  </span>
                  <span className="nota-item-modelo">{modelosSeuPc[n.tipo]}</span>
                </div>
                <div className="barra-h" aria-hidden="true">
                  <div className="barra-h-cheia" style={{ width: `${(n.nota / NOTA_MAXIMA) * 100}%` }} />
                </div>
                <span className="nota-item-num">{fmt(n.nota)}</span>
                <span className="nota-item-peso">peso {n.peso}%</span>
                <p className="nota-item-expl">{n.explicacao}</p>
              </li>
            ))}
          </ul>
        </Painel>

        <Painel titulo="Como a nota é calculada">
          <p className="nota-formula">
            Nota geral = soma de (peso × nota de cada item) ÷ soma dos pesos. Cada item vai de 0 a 10.000 e o
            resultado é arredondado.
          </p>
          <table className="tabela nota-pesos">
            <caption className="sr-only">Pesos de cada item na nota geral</caption>
            <thead>
              <tr>
                <th scope="col">Item</th>
                <th scope="col" className="direita">
                  Peso
                </th>
              </tr>
            </thead>
            <tbody>
              {ORDEM_NOTA.map((tipo) => (
                <tr key={tipo}>
                  <th scope="row">{ROTULO_NOTA[tipo]}</th>
                  <td className="direita">{PESOS[tipo]}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="nota-provisorio">Pesos provisórios: vão mudar quando a base de peças estiver pronta.</p>
        </Painel>
      </div>
    </div>
  );
}
