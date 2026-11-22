import { fmt, fmtPct } from '../domain/formato';
import { NOTA_MAXIMA } from '../domain/nota';
import type { TipoNota } from '../domain/tipos';
import { AmostraRodada, PadraoListras, type EstiloRodada } from './AmostraRodada';
import { corPeca } from './corPeca';
import { useIdSvg } from './useIdSvg';
import { useLargura } from './useLargura';
import './graficos.css';

export interface SerieBarras {
  rotulo: string;
  /** Rodada 1 (base) listrada, rodada 2 cheia. */
  estilo: EstiloRodada;
  /** Nota geral da rodada, mostrada na legenda. */
  total: number;
  valores: readonly number[];
}

export interface CategoriaBarras {
  tipo: TipoNota;
  rotulo: string;
}

interface Props {
  categorias: readonly CategoriaBarras[];
  series: readonly SerieBarras[];
  /** Descrição para leitor de tela (legenda da tabela de dados). */
  descricao: string;
}

const ALTURA = 244;
const MARGEM = { topo: 24, direita: 6, base: 28, esquerda: 48 };
const MARCAS = [0, 2500, 5000, 7500, 10000];
const CONTORNO = 1.5;

/** Variação da 2ª série sobre a 1ª, em %. Nas notas, maior é sempre melhor (a de temperatura já vem em 0–10.000). */
function variacao(a: number | undefined, b: number | undefined): number | null {
  if (a === undefined || b === undefined || a === 0) return null;
  return ((b - a) / a) * 100;
}

function classeVariacao(pct: number): string {
  const arred = Math.round(pct * 10) / 10;
  if (arred > 0) return 'barra-var barra-var--ok';
  if (arred < 0) return 'barra-var barra-var--erro';
  return 'barra-var';
}

/**
 * Barras lado a lado por peça (nunca linha ligando categorias), eixo 0 a 10.000 com fios a cada 2.500.
 * Cada peça na sua cor fixa: rodada 1 listrada com contorno, rodada 2 cheia, e a variação em % em cima do par.
 * As barras crescem do zero na primeira vez que aparecem (scaleY, keyframe só com `from`); as listras não se movem.
 */
export function BarrasRodadas({ categorias, series, descricao }: Props) {
  const [ref, largura] = useLargura<HTMLDivElement>(300);
  const idBase = useIdSvg('listras');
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
  const comparando = series.length === 2;
  const temListrada = series.some((s) => s.estilo === 'listrada');

  return (
    <figure className="grafico">
      <div className="legenda">
        {series.map((s, k) => (
          <span key={k} className="legenda-item">
            <AmostraRodada estilo={s.estilo} />
            <span>
              {s.rotulo} · <strong className="num">{fmt(s.total)}</strong>
            </span>
          </span>
        ))}
        <span className="legenda-item mudo">cor = peça</span>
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
          {temListrada ? (
            <defs>
              {categorias.map((c, i) => (
                <PadraoListras key={c.tipo} id={`${idBase}-${i}`} cor={corPeca(c.tipo)} />
              ))}
            </defs>
          ) : null}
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
            const cor = corPeca(c.tipo);
            const pct = comparando ? variacao(series[0]?.valores[i], series[1]?.valores[i]) : null;
            const topoPar = Math.min(...series.map((s) => y(s.valores[i] ?? 0)));
            return (
              <g key={c.tipo}>
                {series.map((s, k) => {
                  const v = s.valores[i] ?? 0;
                  const topo = y(v);
                  const x = x0 + k * (larguraBarra + vao);
                  const altura = Math.max(0, base - topo);
                  const titulo = <title>{`${c.rotulo}, ${s.rotulo}: ${fmt(v)}`}</title>;
                  return s.estilo === 'listrada' ? (
                    <rect
                      key={k}
                      className="barra barra--listrada"
                      x={x + CONTORNO / 2}
                      y={topo + CONTORNO / 2}
                      width={Math.max(0, larguraBarra - CONTORNO)}
                      height={Math.max(0, altura - CONTORNO / 2)}
                      style={{ fill: `url(#${idBase}-${i})`, stroke: cor, strokeWidth: CONTORNO }}
                    >
                      {titulo}
                    </rect>
                  ) : (
                    <rect key={k} className="barra" x={x} y={topo} width={larguraBarra} height={altura} style={{ fill: cor }}>
                      {titulo}
                    </rect>
                  );
                })}
                {pct !== null ? (
                  <text
                    className={classeVariacao(pct)}
                    x={x0 + larguraGrupo / 2}
                    y={topoPar - 6}
                    textAnchor="middle"
                  >
                    {fmtPct(pct)}
                  </text>
                ) : null}
                <text
                  className="grafico-rotulo"
                  x={MARGEM.esquerda + banda * i + banda / 2}
                  y={ALTURA - 8}
                  textAnchor="middle"
                >
                  {c.rotulo}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      {/* Num div: a <table> ignora o width de 1px do .sr-only (rolagem horizontal). */}
      <div className="sr-only">
        <table>
          <caption>{descricao}</caption>
          <thead>
            <tr>
              <th scope="col">Peça</th>
              {series.map((s, k) => (
                <th scope="col" key={k}>
                  {s.rotulo}
                </th>
              ))}
              {comparando ? <th scope="col">Variação</th> : null}
            </tr>
          </thead>
          <tbody>
            {categorias.map((c, i) => {
              const pct = comparando ? variacao(series[0]?.valores[i], series[1]?.valores[i]) : null;
              return (
                <tr key={c.tipo}>
                  <th scope="row">{c.rotulo}</th>
                  {series.map((s, k) => (
                    <td key={k}>{fmt(s.valores[i] ?? 0)}</td>
                  ))}
                  {comparando ? <td>{pct === null ? '—' : fmtPct(pct)}</td> : null}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
