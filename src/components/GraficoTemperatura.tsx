import { fmt } from '../domain/formato';
import { passoMarcasX } from './eixoTempo';
import { useLargura } from './useLargura';
import './graficos.css';

export interface SerieTemperatura {
  rotulo: string;
  /** Rodada 1 (base) = linha tracejada em --muted; rodada 2 = linha cheia em --peca-temp. */
  estilo: 'tracejada' | 'cheia';
  valores: readonly number[];
  /**
   * v0.8.0 (log real do HWiNFO): o minuto de cada valor, desde o início do log. Sem isto, os valores
   * se espalham por igual na duração (a série de exemplo).
   */
  minutos?: readonly number[];
}

export interface FaixaGrafico {
  nome: string;
  curto?: string;
  inicio: number;
  fim: number;
}

interface Props {
  series: readonly SerieTemperatura[];
  faixas: readonly FaixaGrafico[];
  duracaoMin: number;
}

const ALTURA = 270;
const MARGEM = { topo: 26, direita: 12, base: 30, esquerda: 50 };
/** Largura média estimada de um caractere de 11 px, para decidir se o nome da faixa cabe. */
const LARGURA_LETRA = 6.6;

/** Linha da temperatura da CPU ao longo da bateria; faixas de fundo com o nome de cada teste. */
export function GraficoTemperatura({ series, faixas, duracaoMin }: Props) {
  const [ref, largura] = useLargura<HTMLDivElement>(320);
  const w = Math.max(240, largura);
  const plotW = w - MARGEM.esquerda - MARGEM.direita;
  const plotH = ALTURA - MARGEM.topo - MARGEM.base;
  const base = MARGEM.topo + plotH;

  const todos = series.flatMap((s) => [...s.valores]);
  const menor = todos.length ? Math.min(...todos) : 30;
  const maior = todos.length ? Math.max(...todos) : 90;
  const yMin = Math.floor((menor - 4) / 10) * 10;
  const yMax = Math.ceil((maior + 3) / 10) * 10;
  const marcasY: number[] = [];
  for (let v = yMin; v <= yMax; v += 10) marcasY.push(v);
  const marcasX: number[] = [];
  const passo = passoMarcasX(duracaoMin);
  for (let m = 0; m <= duracaoMin; m += passo) marcasX.push(m);

  const x = (minuto: number) => MARGEM.esquerda + (minuto / duracaoMin) * plotW;
  const y = (c: number) => base - ((c - yMin) / (yMax - yMin)) * plotH;

  function caminho(s: SerieTemperatura): string {
    const n = s.valores.length;
    return s.valores
      .map((v, i) => {
        const minuto = s.minutos?.[i] ?? (i / n) * duracaoMin;
        return `${i === 0 ? 'M' : 'L'}${x(minuto).toFixed(1)},${y(v).toFixed(1)}`;
      })
      .join('');
  }

  return (
    <figure className="grafico">
      <div className="legenda">
        {series.map((s, k) => (
          <span key={k} className="legenda-item">
            <svg className="legenda-linha" width={20} height={8} viewBox="0 0 20 8" aria-hidden="true" focusable="false">
              <line className={`linha linha--${s.estilo}`} x1={1} x2={19} y1={4} y2={4} />
            </svg>
            <span>
              {s.rotulo} · pico <strong className="num">{s.valores.length ? `${fmt(Math.max(...s.valores))} °C` : "—"}</strong>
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
          {faixas.map((f, i) => {
            const x0 = x(f.inicio);
            const larguraFaixa = x(f.fim) - x0;
            const nome = f.nome.length * LARGURA_LETRA < larguraFaixa - 4 ? f.nome : (f.curto ?? f.nome);
            const cabe = nome.length * LARGURA_LETRA < larguraFaixa;
            return (
              <g key={f.nome}>
                <rect
                  className={i % 2 === 0 ? 'faixa faixa--par' : 'faixa'}
                  x={x0}
                  y={MARGEM.topo}
                  width={larguraFaixa}
                  height={plotH}
                />
                {cabe ? (
                  <text className="grafico-rotulo" x={x0 + larguraFaixa / 2} y={MARGEM.topo - 9} textAnchor="middle">
                    {nome}
                  </text>
                ) : null}
              </g>
            );
          })}
          {marcasY.map((v) => (
            <g key={v}>
              <line className="grafico-fio" x1={MARGEM.esquerda} x2={w - MARGEM.direita} y1={y(v)} y2={y(v)} />
              <text
                className="grafico-rotulo"
                x={MARGEM.esquerda - 6}
                y={y(v)}
                textAnchor="end"
                dominantBaseline="middle"
              >
                {`${v} °C`}
              </text>
            </g>
          ))}
          {marcasX.map((m) => (
            <text
              key={m}
              className="grafico-rotulo"
              x={x(m)}
              y={ALTURA - 10}
              textAnchor={m === 0 ? 'start' : m === duracaoMin ? 'end' : 'middle'}
            >
              {m === duracaoMin ? `${m} min` : String(m)}
            </text>
          ))}
          {series.map((s, k) => (
            <path key={k} className={`linha linha--${s.estilo}`} d={caminho(s)} />
          ))}
        </svg>
      </div>
      <figcaption className="grafico-nota">
        Eixo horizontal: minutos desde o início da bateria. Temperatura da CPU no log do HWiNFO.
      </figcaption>
    </figure>
  );
}
