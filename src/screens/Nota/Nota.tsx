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
import { avaliarRodada, type PecaPontuada } from '../../domain/metodologia';
import { calcularNotaGeral, NOTA_MAXIMA, ORDEM_NOTA, PESOS, ROTULO_NOTA } from '../../domain/nota';
import { AMOSTRA_MINIMA, REFERENCIAS } from '../../domain/referencias';
import './Nota.css';

interface Props {
  rodadaInicial?: string;
}

/**
 * Nota do seu PC. Com dados reais (v0.9.0): a harmonia (0 a 10.000) do PC e, por peça, a escala
 * absoluta e a relativa do Blender rodado pelo app na Nova rodada.
 */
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
            <p className="tela-sub">A harmonia do PC e cada peça no ranking do próprio benchmark.</p>
          </div>
        </div>
        <Painel titulo="Suas peças no benchmark">
          <NotaAindaNaoExiste />
        </Painel>
      </div>
    );
  }

  const { pecas, harmonia } = avaliarRodada(rodada);
  return (
    <div className="tela">
      <Painel rotulo="Nota do seu PC" className="nota-cab">
        <div className="nota-cab-grade">
          <div className="nota-cab-valor">
            <h1 className="nota-cab-titulo">Nota do seu PC</h1>
            <p className="nota-cab-numero">
              {harmonia ? (
                <>
                  <Odometro texto={fmt(harmonia.nota)} rotulo={`Harmonia ${fmt(harmonia.nota)}`} className="nota-cab-odometro" />
                  <span className="nota-cab-de">de 10.000 de harmonia</span>
                </>
              ) : (
                <span className="nota-cab-de">Harmonia: falta medir o processador e a placa de vídeo</span>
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

      {harmonia?.gargalo ? (
        <Aviso>
          <strong className="cor-aviso">Gargalo:</strong> {ROTULO_REAL[harmonia.gargalo].toLowerCase()} está mais abaixo no ranking
          mundial e segura o resto do PC.
        </Aviso>
      ) : !harmonia ? (
        <Aviso>
          <strong className="cor-aviso">Sem harmonia ainda:</strong> ela compara o processador com a placa de vídeo. Rode os dois
          testes do Blender na Nova rodada.
        </Aviso>
      ) : null}

      <div className="grade-2">
        <Painel titulo="Suas peças no benchmark">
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
                    <div className="barra-h-cheia" style={{ width: `${a?.nivel ?? 0}%` }} />
                  </div>
                  <span className="nota-item-num">{a ? fmt(Math.round(a.pontuacao)) : '—'}</span>
                  <span className="nota-item-peso">amostras/min</span>
                  {a ? (
                    <div className="nota-item-expl">
                    <dl className="nota-escalas">
                      <dt>No mundo</dt>
                      <dd>
                        {a.posicao}º de {a.totalModelos} modelos (acima de {fmt(a.nivel)}% deles)
                      </dd>
                      <dt>Entre iguais</dt>
                      <dd>
                        {a.percentil !== null && a.modelo
                          ? `melhor que ${a.percentil}% dos ${a.modelo.modelo}`
                          : 'sem resultados suficientes do mesmo modelo'}
                      </dd>
                    </dl>
                    {a.avisos.map((t) => (
                      <p key={t} className="mudo">
                        {t}
                      </p>
                    ))}
                    </div>
                  ) : (
                    <p className="nota-item-expl">Rode o Blender Benchmark na Nova rodada pra ver essa peça.</p>
                  )}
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
                  <span className="nota-item-modelo">fora da harmonia</span>
                </div>
                <p className="nota-item-expl">Sem referência pública compatível: os números ficam no Comparar, mas ainda não entram na harmonia.</p>
              </li>
            ))}
          </ul>
        </Painel>

        <Painel titulo="Como é calculado">
          <p className="nota-formula">
            Cada peça é comparada com os resultados públicos do Blender Open Data ({REFERENCIAS.fonte.snapshot}, Blender{' '}
            {REFERENCIAS.versaoBlender}) em duas escalas: no mundo (a posição entre todos os modelos com pelo menos{' '}
            {AMOSTRA_MINIMA} resultados) e entre iguais (contra outros PCs com o mesmo modelo).
          </p>
          <p className="nota-formula">
            A harmonia, de 0 a 10.000, diz se as peças estão equilibradas: é o nível no mundo da peça mais fraca dividido pelo
            da mais forte. 10.000 = equilibrado; perto de 0 = uma peça segura a outra (gargalo).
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
