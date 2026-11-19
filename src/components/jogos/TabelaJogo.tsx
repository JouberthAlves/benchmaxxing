import type { ReactNode } from 'react';
import { fmt } from '../../domain/formato';
import { Diferenca } from '../Diferenca';
import { METRICAS, type ChaveMetrica } from '../../domain/jogos';

export type ValoresJogo = Partial<Record<ChaveMetrica, number | null>>;

export interface ColunaJogo {
  rotulo: ReactNode;
  /** null: sem medição nessa rodada (mostra "—"). */
  valores: ValoresJogo | null;
}

interface Props {
  /** Texto da legenda da tabela (só pra leitor de tela). */
  legenda: string;
  colunas: readonly ColunaJogo[];
  /** Mostra a coluna Diferença (maior é melhor em todas as métricas). */
  diferenca?: boolean;
  /** Resolução ou preset mudou: a Diferença vai em --muted, sem verde nem vermelho. */
  diferencaNeutra?: boolean;
}

function valor(v: number | null | undefined): ReactNode {
  if (v === null || v === undefined) return '—';
  return (
    <>
      {fmt(v)} <span className="unidade-tab">FPS</span>
    </>
  );
}

/** Métrica | rodada A | rodada B | Diferença, com FPS médio, 1% low, 0,1% low e mínimo. */
export function TabelaJogo({ legenda, colunas, diferenca = false, diferencaNeutra = false }: Props) {
  const [a, b] = colunas;
  const comDiferenca = diferenca && colunas.length === 2;
  return (
    <div className="tabela-caixa">
      <table className="tabela jogo-tabela">
        <caption className="sr-only">{legenda}</caption>
        <colgroup>
          <col className="jogo-col-metrica" />
          {colunas.map((_, i) => (
            <col key={i} />
          ))}
          {comDiferenca ? <col /> : null}
        </colgroup>
        <thead>
          <tr>
            <th scope="col">Métrica</th>
            {colunas.map((c, i) => (
              <th scope="col" className="direita" key={i}>
                {c.rotulo}
              </th>
            ))}
            {comDiferenca ? (
              <th scope="col" className="direita">
                Diferença
              </th>
            ) : null}
          </tr>
        </thead>
        <tbody>
          {METRICAS.map((m) => (
            <tr key={m.chave}>
              <th scope="row">
                <span title={`${m.rotulo}: ${m.dica}`}>{m.rotulo}</span>
                <span className="sr-only">: {m.dica}</span>
              </th>
              {colunas.map((c, i) => (
                <td className="direita" key={i}>
                  {valor(c.valores?.[m.chave])}
                </td>
              ))}
              {comDiferenca ? (
                <td className="direita">
                  <Diferenca a={a?.valores?.[m.chave]} b={b?.valores?.[m.chave]} neutra={diferencaNeutra} />
                </td>
              ) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
