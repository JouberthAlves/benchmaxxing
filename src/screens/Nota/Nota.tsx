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
import { calcularNotaGeral, NOTA_MAXIMA, ORDEM_NOTA, PESOS, ROTULO_NOTA } from '../../domain/nota';
import './Nota.css';

interface Props {
  rodadaInicial?: string;
}

/** Nota do seu PC. Com dados reais (v0.7.0), o estado vazio: a nota só existe na 0.9.0. */
export function Nota({ rodadaInicial }: Props) {
  const { verExemplo } = useDados();
  if (!verExemplo) {
    return (
      <div className="tela">
        <div className="tela-cab">
          <div>
            <h1 className="tela-titulo">Nota do seu PC</h1>
            <p className="tela-sub">De 0 a 10.000, por peça e geral.</p>
          </div>
        </div>
        <Painel titulo="Nota por peça">
          <NotaAindaNaoExiste />
        </Painel>
      </div>
    );
  }
  return <NotaExemplo rodadaInicial={rodadaInicial} />;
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
