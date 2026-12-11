import { useId, useMemo } from 'react';
import { CarregandoRodadas } from '../../components/EstadoVazio';
import { Painel } from '../../components/Painel';
import { useFpsDaTela } from '../../dados';
import { ID_CYBERPUNK } from '../../domain/fps';
import { useEstadoGuardado } from '../../estadoGuardado';
import { DetalheFps } from './DetalheFps';
import {
  acharSelecao,
  celulaInicial,
  linhasDaTabela,
  medidoParaMostrar,
  resolucaoEmDestaque,
  type LinhaFps,
  type SelecaoFps,
} from './tabela';
import './FpsEstimado.css';

/**
 * FPS estimado (v0.11.0, opção B do canvas): a tabela jogo × resolução (os 7 jogos da pesquisa e os
 * que o usuário adicionou) com o número publicado por review ou a estimativa calculada (peso do jogo
 * × força da placa, ±22%) e, ao lado, o painel que explica o número escolhido. Mesmas contas nos dois
 * modos: com "Dados de exemplo", o PC e as rodadas de exemplo (selo EXEMPLO). Nada é gravado.
 */
export function FpsEstimado() {
  const { rodadas, exemplo, carregando, pecas, jogos, entrada } = useFpsDaTela();
  const linhas = useMemo(() => linhasDaTabela(jogos, rodadas, entrada), [jogos, rodadas, entrada]);
  const destaque = resolucaoEmDestaque(jogos);
  const [escolhida, setEscolhida] = useEstadoGuardado<SelecaoFps | null>('fps.celula', null);
  // A escolhida que não existe mais (jogo que saiu, troca de modo) volta pra de início.
  const selecao = acharSelecao(linhas, escolhida) ?? acharSelecao(linhas, celulaInicial(linhas, destaque));
  const idDetalhe = useId();
  const cyberpunk = linhas.find((l) => l.jogoId === ID_CYBERPUNK)?.medido?.medicao ?? null;
  const pc = [pecas.gpu.nome, pecas.cpu.nome].map((n) => n.trim()).filter(Boolean).join(' · ');

  return (
    <div className="tela">
      <div className="tela-cab">
        <div>
          <h1 className="tela-titulo">FPS estimado</h1>
          <p className="tela-sub">
            {pc ? `${pc}. ` : null}Clique num número para ver de onde ele veio.
          </p>
        </div>
      </div>

      <div className="fps-corpo">
        <div className="fps-grade">
          <Painel titulo="Por jogo" exemplo={exemplo} className="fps-tabela-painel">
            {carregando ? (
              <CarregandoRodadas />
            ) : (
              <>
                <ul className="fps-legenda" aria-label="Legenda">
                  <li>
                    <span className="fps-marca fps-marca--publicado" aria-hidden="true" />
                    publicado por review
                  </li>
                  <li>
                    <span className="fps-marca fps-marca--estimativa" aria-hidden="true" />
                    estimativa calculada (±22%)
                  </li>
                </ul>
                <TabelaFps
                  linhas={linhas}
                  destaque={destaque}
                  selecao={selecao ? { jogoId: selecao.linha.jogoId, resolucao: selecao.celula.resolucao } : null}
                  idDetalhe={idDetalhe}
                  aoEscolher={setEscolhida}
                />
              </>
            )}
          </Painel>

          {!carregando && selecao ? (
            <DetalheFps
              id={idDetalhe}
              linha={selecao.linha}
              celula={selecao.celula}
              exemplo={exemplo}
              pecas={pecas}
              placa={entrada.gpu?.nome ?? pecas.gpu.nome}
              cyberpunk={cyberpunk}
            />
          ) : null}
        </div>
      </div>

      <p className="mudo fps-rodape">Os reviews usam processador topo de linha: em 1080p o seu PC pode ficar abaixo.</p>
    </div>
  );
}

/**
 * A tabela: uma linha por jogo, as colunas 1080p, 1440p e 4K (a resolução dos jogos acompanhados em
 * destaque) e "Você mediu". Cada número é um botão (teclado e leitor de tela) que abre o porquê dele
 * no painel ao lado; o escolhido fica marcado (aria-pressed).
 */
function TabelaFps({
  linhas,
  destaque,
  selecao,
  idDetalhe,
  aoEscolher,
}: {
  linhas: readonly LinhaFps[];
  destaque: SelecaoFps['resolucao'];
  selecao: SelecaoFps | null;
  idDetalhe: string;
  aoEscolher: (s: SelecaoFps) => void;
}) {
  const resolucoes = linhas[0]?.celulas.map((c) => c.resolucao) ?? [];
  return (
    <div className="tabela-caixa fps-tabela-caixa">
      <table className="tabela fps-tabela">
        <caption className="sr-only">
          FPS por jogo e resolução, publicado por review ou estimado. Escolha um número para ver de onde ele veio.
        </caption>
        <colgroup>
          <col className="fps-col-jogo" />
          {resolucoes.map((r) => (
            <col key={r} />
          ))}
          <col className="fps-col-medido" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Jogo</th>
            {resolucoes.map((r) => (
              <th scope="col" key={r} className={r === destaque ? 'direita fps-th-destaque' : 'direita'}>
                {r}
                {r === destaque ? <span className="sr-only"> (em destaque)</span> : null}
              </th>
            ))}
            <th scope="col" className="direita">
              Você mediu
            </th>
          </tr>
        </thead>
        <tbody>
          {linhas.map((linha) => {
            const medido = linha.medido ? medidoParaMostrar(linha.medido.medicao, destaque) : null;
            return (
              <tr key={linha.jogoId}>
                <th scope="row">
                  <span className="fps-jogo">{linha.nome}</span>
                  <span className="fps-preset">{linha.preset}</span>
                </th>
                {linha.celulas.map((c) => {
                  const escolhida = selecao?.jogoId === linha.jogoId && selecao.resolucao === c.resolucao;
                  return (
                    <td key={c.resolucao} className={c.resolucao === destaque ? 'fps-td fps-td--destaque' : 'fps-td'}>
                      <button
                        type="button"
                        className="fps-celula"
                        data-tipo={c.resultado.tipo}
                        aria-pressed={escolhida}
                        aria-controls={idDetalhe}
                        aria-label={c.rotulo}
                        onClick={() => aoEscolher({ jogoId: linha.jogoId, resolucao: c.resolucao })}
                      >
                        {c.resultado.tipo === 'sem' ? null : (
                          <span className={`fps-marca fps-marca--${c.resultado.tipo}`} aria-hidden="true" />
                        )}
                        {c.texto}
                      </button>
                    </td>
                  );
                })}
                <td className="direita fps-td-medido">
                  {medido ? (
                    <>
                      {medido.fps}
                      {medido.outraResolucao ? <span className="fps-medido-res"> ({medido.outraResolucao})</span> : null}
                    </>
                  ) : (
                    <>
                      <span className="mudo" aria-hidden="true">
                        —
                      </span>
                      <span className="sr-only">não mediu</span>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
