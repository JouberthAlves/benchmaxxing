import { useEstadoGuardado } from '../../estadoGuardado';
import { CampoSelect } from '../../components/Campo';
import { Painel } from '../../components/Painel';
import { notaAtualSeuPc } from '../../data/derivados';
import { buildsExemplo, cyberpunkMedido, fatorFps, ID_SEU_PC, jogosFps } from '../../data/exemplo';
import { fmt } from '../../domain/formato';
import { estimarFaixas, RESOLUCOES } from '../../domain/fps';
import './FpsEstimado.css';

export function FpsEstimado() {
  const [configId, setConfigId] = useEstadoGuardado<string>('fps.config', ID_SEU_PC);
  const faixas = estimarFaixas(jogosFps, fatorFps[configId] ?? 1);
  const build = buildsExemplo.find((b) => b.id === configId);
  const nomeConfig = build ? build.nome : 'Seu PC';
  const cyberpunk1080 = estimarFaixas(jogosFps, fatorFps[ID_SEU_PC] ?? 1).find(
    (f) => f.jogo === 'Cyberpunk 2077' && f.resolucao === cyberpunkMedido.resolucao,
  );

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
        <CampoSelect className="fps-seletor" rotulo="Configuração" valor={configId} aoMudar={setConfigId} opcoes={opcoes} />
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
                          "—"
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

      {configId === ID_SEU_PC && cyberpunk1080 ? (
        <Painel titulo="Conferência" exemplo>
          <p>
            Cyberpunk 2077 medido na sua rodada: <strong>{fmt(cyberpunkMedido.fps)} FPS</strong> (
            {cyberpunkMedido.resolucao}, {cyberpunkMedido.preset}). Estimado: {fmt(cyberpunk1080.min)}–
            {fmt(cyberpunk1080.max)}.
          </p>
        </Painel>
      ) : null}

      <p className="fps-nota">
        Estimativa feita com resultados públicos dessas peças (a GPU é o que mais pesa). Pode variar com driver,
        Windows e atualização do jogo.
      </p>
    </div>
  );
}
