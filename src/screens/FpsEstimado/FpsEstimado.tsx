import { useEstadoGuardado } from '../../estadoGuardado';
import { CampoSelect } from '../../components/Campo';
import { CarregandoRodadas, NotaAindaNaoExiste } from '../../components/EstadoVazio';
import { Painel } from '../../components/Painel';
import { useRodadasDaTela } from '../../dados';
import { nomeCurto, notaAtualSeuPc, rodadaBase, ultimaMedicao } from '../../data/derivados';
import { buildsExemplo, fatorFps, ID_SEU_PC, jogosFps } from '../../data/exemplo';
import { fmt, fmtData } from '../../domain/formato';
import { estimarFaixas, RESOLUCOES } from '../../domain/fps';
import { medicaoDe } from '../../domain/jogos';
import type { Rodada } from '../../domain/tipos';
import { usePerfil } from '../../perfil';
import './FpsEstimado.css';

/**
 * FPS estimado. Com dados de exemplo, a tabela de estimativa e a conferência. Com dados reais
 * (v0.7.0), a estimativa fica vazia (depende da nota, 0.9.0), mas os jogos medidos mostram os
 * valores reais.
 */
export function FpsEstimado() {
  const { rodadas, exemplo, carregando } = useRodadasDaTela();
  return exemplo ? <FpsExemplo /> : <FpsReal rodadas={rodadas} carregando={carregando} />;
}

function NotaFps() {
  return (
    <p className="fps-nota">
      Estimativa feita com resultados públicos dessas peças (a GPU é o que mais pesa). Pode variar com driver, Windows e
      atualização do jogo.
    </p>
  );
}

function FpsReal({ rodadas, carregando }: { rodadas: readonly Rodada[]; carregando: boolean }) {
  const { perfil } = usePerfil();
  const medidos = perfil.jogos.flatMap((j) => {
    const achado = ultimaMedicao(rodadas, j.id);
    return achado ? [{ jogo: j, ...achado }] : [];
  });

  return (
    <div className="tela">
      <div className="tela-cab">
        <div>
          <h1 className="tela-titulo">FPS estimado</h1>
          <p className="tela-sub">Faixa de FPS esperada em cada jogo e resolução.</p>
        </div>
      </div>

      <Painel titulo="Jogos × resoluções: Seu PC">
        <NotaAindaNaoExiste />
      </Painel>

      <Painel titulo="Jogos medidos">
        <p className="mudo fps-conferencia-sub">
          A medição mais recente de cada jogo acompanhado, nas suas rodadas salvas.
        </p>
        {carregando ? (
          <CarregandoRodadas />
        ) : medidos.length === 0 ? (
          <p className="mudo">Nenhum jogo acompanhado foi medido ainda.</p>
        ) : (
          <ul className="fps-conferencia">
            {medidos.map(({ jogo, rodada, medicao }) => (
              <li key={jogo.id}>
                {jogo.nome} medido: <strong>{fmt(medicao.fpsMedio)} FPS</strong> ({medicao.resolucao}, {medicao.preset}),
                na {nomeCurto(rodada)} ({fmtData(rodada.data)}).
              </li>
            ))}
          </ul>
        )}
      </Painel>

      <NotaFps />
    </div>
  );
}

function FpsExemplo() {
  const { rodadas } = useRodadasDaTela();
  const [configId, setConfigId] = useEstadoGuardado<string>('fps.config', ID_SEU_PC);
  const faixas = estimarFaixas(jogosFps, fatorFps[configId] ?? 1);
  const build = buildsExemplo.find((b) => b.id === configId);
  const nomeConfig = build ? build.nome : 'Seu PC';
  const { perfil } = usePerfil();
  // Conferência: cada jogo acompanhado medido na rodada base (a completa mais recente, a mesma da
  // Nova rodada), ao lado da faixa estimada do seu PC.
  const rodadaAtual = rodadaBase(rodadas);
  const faixasSeuPc = estimarFaixas(jogosFps, fatorFps[ID_SEU_PC] ?? 1);
  const conferencia = perfil.jogos.flatMap((j) => {
    const m = medicaoDe(rodadaAtual, j.id);
    if (!m) return [];
    const daTabela = faixasSeuPc.find((f) => f.jogo === j.nome && f.resolucao === m.resolucao);
    // Só compara com o mesmo preset da tabela: outro preset dá outro FPS.
    const faixa = daTabela && daTabela.preset === m.preset ? daTabela : undefined;
    return [{ jogo: j, medicao: m, faixa, outroPreset: daTabela !== undefined && faixa === undefined }];
  });

  const opcoes = [
    { valor: ID_SEU_PC, rotulo: `Seu PC (${fmt(notaAtualSeuPc())})` },
    ...buildsExemplo.map((b) => ({ valor: b.id, rotulo: `${b.nome} (${fmt(b.nota)})` })),
  ];

  return (
    <div className="tela">
      <div className="tela-cab">
        <div>
          <h1 className="tela-titulo">FPS estimado</h1>
          <p className="tela-sub">Faixa de FPS esperada em cada jogo e resolução.</p>
        </div>
        <CampoSelect
          className="fps-seletor"
          rotulo="Configuração"
          valor={configId}
          aoMudar={setConfigId}
          opcoes={opcoes}
        />
      </div>

      <Painel titulo={`Jogos × resoluções: ${nomeConfig}`} exemplo>
        <div className="tabela-caixa">
          <table className="tabela fps-tabela">
            <caption className="sr-only">FPS estimado para {nomeConfig}, por jogo e resolução</caption>
            <colgroup>
              <col className="fps-col-jogo" />
              <col />
              <col />
              <col />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">Jogo e preset</th>
                {RESOLUCOES.map((r) => (
                  <th scope="col" key={r} className="direita">
                    {r}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {jogosFps.map((j) => (
                <tr key={j.jogo}>
                  <th scope="row">
                    <span className="fps-jogo">{j.jogo}</span>
                    <span className="fps-preset">preset {j.preset}</span>
                  </th>
                  {RESOLUCOES.map((r) => {
                    const f = faixas.find((x) => x.jogo === j.jogo && x.resolucao === r);
                    return (
                      <td key={r} className="direita fps-celula">
                        {f ? (
                          <>
                            {fmt(f.min)}–{fmt(f.max)} <span className="unidade-tab">FPS</span>
                          </>
                        ) : (
                          '—'
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Painel>

      {configId === ID_SEU_PC ? (
        <Painel titulo="Conferência" exemplo>
          <p className="mudo fps-conferencia-sub">
            Jogos acompanhados medidos na {rodadaAtual ? nomeCurto(rodadaAtual).toLowerCase() : 'rodada atual'}, a
            rodada que vale para o ranking.
          </p>
          {conferencia.length === 0 ? (
            <p className="mudo">Nenhum jogo acompanhado foi medido nessa rodada.</p>
          ) : (
            <ul className="fps-conferencia">
              {conferencia.map(({ jogo, medicao, faixa, outroPreset }) => (
                <li key={jogo.id}>
                  {jogo.nome} medido: <strong>{fmt(medicao.fpsMedio)} FPS</strong> ({medicao.resolucao},{' '}
                  {medicao.preset}). Estimado:{' '}
                  {faixa ? (
                    <>
                      {fmt(faixa.min)}–{fmt(faixa.max)}.
                    </>
                  ) : (
                    <span className="mudo">{outroPreset ? 'sem estimativa pra esse preset.' : 'sem estimativa.'}</span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Painel>
      ) : null}

      <NotaFps />
    </div>
  );
}
