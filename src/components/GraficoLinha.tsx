import type { CSSProperties, ReactNode } from 'react';
import { fmt } from '../domain/formato';
import { afastarRotulos, escalaY, melhorPonto, pontosDaLinha, type AreaLinha } from './geometriaLinha';
import { useLargura } from './useLargura';
import './graficos.css';

export interface SerieLinha {
  id: string;
  rotulo: string;
  /** Cor da série: um token (`var(--peca-cpu)`, `var(--brand)`…), nunca hex. */
  cor: string;
  /** Um valor por rodada, na ordem do eixo X; null = rodada sem o valor (ponto faltando). */
  valores: readonly (number | null)[];
}

export interface RotuloRodada {
  /** "R1", "R2"… */
  curto: string;
  /** Nome completo da rodada (dica ao passar o mouse e tabela pra leitor de tela). */
  completo: string;
}

interface Props {
  rodadas: readonly RotuloRodada[];
  series: readonly SerieLinha[];
  /** Unidade depois do número ("pts", "°C"). */
  unidade: string;
  /** Qual é o melhor ponto: a maior nota ou a menor temperatura. */
  melhor: 'maior' | 'menor';
  /** Passo mínimo entre as marcas do eixo Y (evita escala de 1 em 1). */
  passoMinimo: number;
  /** Valor máximo possível (a nota: 10.000). */
  teto?: number;
  /** Legenda da tabela de dados (leitor de tela). */
  descricao: string;
  /** Como escrever um valor (padrão: o número formatado). A nota usa "+10.000" acima do topo. */
  formatar?: (v: number) => string;
}

const ALTURA = 210;
const MARGEM = { topo: 18, direita: 44, base: 26, esquerda: 50 };
/** Distância mínima entre os valores do último ponto de duas séries (o texto tem ~11,5 px). */
const DISTANCIA_ROTULOS = 13;

function comUnidade(texto: string, unidade: string): string {
  return unidade === '°C' ? `${texto} °C` : `${texto} ${unidade}`;
}

/**
 * Gráfico de linha (v0.7.0, Ranking): uma linha por série ao longo das rodadas, em SVG feito à mão.
 * Ponto faltando não quebra a linha: ela liga os que existem. O valor vai ao lado do último ponto e o
 * melhor ponto ganha um anel. A linha se desenha em 400 ms (stroke-dashoffset), instantânea com
 * movimento reduzido.
 */
export function GraficoLinha({ rodadas, series, unidade, melhor, passoMinimo, teto, descricao, formatar = fmt }: Props) {
  const [ref, largura] = useLargura<HTMLDivElement>(300);
  const w = Math.max(220, largura);
  const area: AreaLinha = {
    x0: MARGEM.esquerda + 14,
    x1: w - MARGEM.direita,
    topo: MARGEM.topo,
    base: ALTURA - MARGEM.base,
  };
  const todos = series.flatMap((s) => s.valores.filter((v): v is number => v !== null));
  const escala = escalaY(todos, passoMinimo, teto);
  const y = (v: number) => area.base - ((v - escala.min) / (escala.max - escala.min || 1)) * (area.base - area.topo);
  const desenhos = series.map((s) => {
    const { pontos, caminho } = pontosDaLinha(s.valores, area, escala);
    return { serie: s, pontos, caminho, melhor: pontos.length > 1 ? melhorPonto(pontos, melhor) : undefined };
  });
  // O valor ao lado do último ponto de cada série; valores iguais ou próximos (CPU 75 e GPU 75) se afastam.
  const yDosRotulos = afastarRotulos(
    desenhos.map((d) => d.pontos[d.pontos.length - 1]?.y ?? 0),
    DISTANCIA_ROTULOS,
  );
  const xDe = (i: number) =>
    rodadas.length <= 1 ? (area.x0 + area.x1) / 2 : area.x0 + (i / (rodadas.length - 1)) * (area.x1 - area.x0);

  return (
    <figure className="grafico grafico-linha">
      {series.length > 1 ? (
        <div className="legenda">
          {series.map((s) => (
            <span key={s.id} className="legenda-item">
              <svg className="legenda-linha" width={20} height={8} viewBox="0 0 20 8" aria-hidden="true" focusable="false">
                <line className="linha-serie" style={{ '--cor-serie': s.cor } as CSSProperties} x1={1} x2={19} y1={4} y2={4} />
              </svg>
              <span>{s.rotulo}</span>
            </span>
          ))}
          <span className="legenda-item mudo">
            <svg className="legenda-linha" width={12} height={12} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
              <circle className="linha-melhor linha-melhor--legenda" cx={6} cy={6} r={4.5} />
            </svg>
            {melhor === 'maior' ? 'melhor (maior)' : 'melhor (menor)'}
          </span>
        </div>
      ) : (
        <div className="legenda">
          <span className="legenda-item mudo">
            <svg className="legenda-linha" width={12} height={12} viewBox="0 0 12 12" aria-hidden="true" focusable="false">
              <circle className="linha-melhor linha-melhor--legenda" cx={6} cy={6} r={4.5} />
            </svg>
            {melhor === 'maior' ? 'melhor rodada (maior)' : 'melhor rodada (menor)'}
          </span>
        </div>
      )}
      <div ref={ref} className="grafico-area">
        <svg className="grafico-svg" width={w} height={ALTURA} viewBox={`0 0 ${w} ${ALTURA}`} aria-hidden="true" focusable="false">
          {escala.marcas.map((m) => (
            <g key={m}>
              <line className="grafico-fio" x1={MARGEM.esquerda} x2={w - 6} y1={y(m)} y2={y(m)} />
              <text className="grafico-rotulo" x={MARGEM.esquerda - 6} y={y(m)} textAnchor="end" dominantBaseline="middle">
                {unidade === '°C' ? `${fmt(m)} °C` : fmt(m)}
              </text>
            </g>
          ))}
          {rodadas.map((r, i) => (
            <text key={i} className="grafico-rotulo" x={xDe(i)} y={ALTURA - 8} textAnchor="middle">
              <title>{r.completo}</title>
              {r.curto}
            </text>
          ))}
          {desenhos.map(({ serie, pontos, caminho, melhor: destaque }, indiceSerie) => {
            const estilo = { '--cor-serie': serie.cor } as CSSProperties;
            const ultimo = pontos[pontos.length - 1];
            return (
              <g key={serie.id} style={estilo}>
                {caminho ? <path className="linha-serie linha-serie--desenhar" d={caminho} pathLength={1} /> : null}
                {destaque ? <circle className="linha-melhor" cx={destaque.x} cy={destaque.y} r={7} /> : null}
                {pontos.map((p) => (
                  <circle key={p.indice} className="linha-ponto" cx={p.x} cy={p.y} r={3.5}>
                    <title>{`${rodadas[p.indice]?.completo ?? ''} · ${serie.rotulo}: ${comUnidade(formatar(p.valor), unidade)}`}</title>
                  </circle>
                ))}
                {ultimo ? (
                  <text className="linha-valor" x={ultimo.x + 9} y={yDosRotulos[indiceSerie] ?? ultimo.y} dominantBaseline="middle">
                    {formatar(ultimo.valor)}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      </div>
      {/* Num div: a <table> ignora o width de 1px do .sr-only e criaria rolagem horizontal na página. */}
      <div className="sr-only">
        <table>
          <caption>{descricao}</caption>
          <thead>
            <tr>
              <th scope="col">Rodada</th>
              {series.map((s) => (
                <th scope="col" key={s.id}>
                  {s.rotulo} ({unidade})
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rodadas.map((r, i) => (
              <tr key={i}>
                <th scope="row">{r.completo}</th>
                {series.map((s) => {
                  const v = s.valores[i];
                  const ehMelhor = desenhos.find((d) => d.serie.id === s.id)?.melhor?.indice === i;
                  return (
                    <td key={s.id}>
                      {v === null || v === undefined ? 'sem valor' : formatar(v)}
                      {ehMelhor ? ' (melhor)' : ''}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}

/** Texto curto embaixo do gráfico (1 rodada só, nenhum valor…). */
export function NotaGrafico({ children }: { children: ReactNode }) {
  return <p className="grafico-nota">{children}</p>;
}
