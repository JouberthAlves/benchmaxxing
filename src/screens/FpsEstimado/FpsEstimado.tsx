import { CarregandoRodadas, EstadoVazio } from '../../components/EstadoVazio';
import { Painel } from '../../components/Painel';
import { useRodadasDaTela } from '../../dados';
import { nomeCurto, ultimaMedicao } from '../../data/derivados';
import { fmt, fmtData } from '../../domain/formato';
import { usePerfil } from '../../perfil';
import './FpsEstimado.css';

/**
 * FPS estimado (v0.9.0): a tabela estimada saiu nos dois modos (ela precisa de uma pesquisa de FPS
 * por jogo e por placa, que não entra na 0.9.0). Fica o estado vazio honesto e os jogos medidos de
 * verdade nas rodadas (as de exemplo ou as salvas).
 */
export function FpsEstimado() {
  const { rodadas, exemplo, carregando } = useRodadasDaTela();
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
          <p className="tela-sub">FPS dos jogos que você acompanha e, numa próxima versão, a estimativa por jogo.</p>
        </div>
      </div>

      <Painel titulo="Estimativa por jogo">
        <EstadoVazio>
          <p>
            A estimativa de FPS por jogo chega numa próxima versão: ela precisa de uma pesquisa de FPS por jogo e por placa,
            que ainda não foi feita.
          </p>
        </EstadoVazio>
      </Painel>

      <Painel titulo="Jogos medidos" exemplo={exemplo}>
        <p className="mudo fps-conferencia-sub">
          {exemplo
            ? 'A medição mais recente de cada jogo acompanhado, nas rodadas de exemplo.'
            : 'A medição mais recente de cada jogo acompanhado, nas suas rodadas salvas.'}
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
    </div>
  );
}
