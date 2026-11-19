import { fmt } from '../domain/formato';
import { NOTA_MAXIMA } from '../domain/nota';
import { useLargura } from './useLargura';
import './graficos.css';

export interface SerieBarras {
  rotulo: string;
  cor: 'r1' | 'r2';
  /** Nota geral da rodada, mostrada na legenda. */
  total: number;
  valores: readonly number[];
}

interface Props {
  categorias: readonly string[];
  series: readonly SerieBarras[];
  /** Descrição para leitor de tela (legenda da tabela de dados). */
  descricao: string;
}

const ALTURA = 230;
const MARGEM = { topo: 10, direita: 6, base: 28, esquerda: 48 };
const MARCAS = [0, 2500, 5000, 7500, 10000];

/**
 * Barras lado a lado por peça (nunca linha ligando categorias), eixo 0 a 10.000 com fios a cada 2.500.
 * As barras crescem do zero na primeira vez que aparecem (scaleY, keyframe só com `from`).
 */
export function BarrasRodadas({ categorias, series, descricao }: Props) {
  const [ref, largura] = useLargura<HTMLDivElement>(300);
  const w = Math.max(200, largura);
  const plotW = w - MARGEM.esquerda - MARGEM.direita;
  const plotH = ALTURA - MARGEM.topo - MARGEM.base;
  const base = MARGEM.topo + plotH;
  const y = (v: number) => base - (Math.min(NOTA_MAXIMA, Math.max(0, v)) / NOTA_MAXIMA) * plotH;
  const banda = plotW / Math.max(1, categorias.length);
  const vao = 3;
  const n = Math.max(1, series.length);
  const larguraBarra = Math.max(6, Math.min(30, (banda * 0.72 - vao * (n - 1)) / n));
  const larguraGrupo = larguraBarra * n + vao * (n - 1);

  return (
    <figure className="grafico">
      <div className="legenda">
        {series.map((s) => (
          <span key={s.cor} className="legenda-item">
            <span className={`legenda-amostra legenda-amostra--${s.cor}`} aria-hidden="true" />
            <span>
              {s.rotulo} · <strong className="num">{fmt(s.total)}</strong>
            </span>
          </span>
        ))}
      </div>
      <div ref={ref} className="grafico-area">
        <svg
          className="grafico-svg"
          width={w}
          height={ALTURA}
          viewBox={`0 0 ${w} ${ALTURA}`}
          aria-hidden="true"
          focusable="false"
        >
          {MARCAS.map((m) => (
            <g key={m}>
              <line className="grafico-fio" x1={MARGEM.esquerda} x2={w - MARGEM.direita} y1={y(m)} y2={y(m)} />
              <text
                className="grafico-rotulo"
                x={MARGEM.esquerda - 6}
                y={y(m)}
                textAnchor="end"
                dominantBaseline="middle"
              >
                {fmt(m)}
              </text>
            </g>
          ))}
          {categorias.map((c, i) => {
            const x0 = MARGEM.esquerda + banda * i + (banda - larguraGrupo) / 2;
            return (
              <g key={c}>
                {series.map((s, k) => {
                  const v = s.valores[i] ?? 0;
                  const topo = y(v);
                  return (
                    <rect
                      key={s.cor}
                      className={`barra barra--${s.cor}`}
                      x={x0 + k * (larguraBarra + vao)}
                      y={topo}
                      width={larguraBarra}
                      height={Math.max(0, base - topo)}
                    >
                      <title>{`${c}, ${s.rotulo}: ${fmt(v)}`}</title>
                    </rect>
                  );
                })}
                <text
                  className="grafico-rotulo"
                  x={MARGEM.esquerda + banda * i + banda / 2}
                  y={ALTURA - 8}
                  textAnchor="middle"
                >
                  {c}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <table className="sr-only">
        <caption>{descricao}</caption>
        <thead>
          <tr>
            <th scope="col">Peça</th>
            {series.map((s) => (
              <th scope="col" key={s.cor}>
                {s.rotulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {categorias.map((c, i) => (
            <tr key={c}>
              <th scope="row">{c}</th>
              {series.map((s) => (
                <td key={s.cor}>{fmt(s.valores[i] ?? 0)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
