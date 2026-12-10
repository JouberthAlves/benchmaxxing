/**
 * Geometria do conta-giros da Garagem (v0.10.0), a nota geral no Ranking: arco de 240° (de 150° a
 * 390°, no sentido do relógio, com 0° apontando pra direita), marcas de 0 a 10 (× 1.000), faixa
 * vermelha nos últimos 20% e o ponteiro. Acima de 10.000 ("+10.000") o ponteiro passa do fim.
 */
import { NOTA_MAXIMA } from '../../domain/nota';

export const GIRO = {
  largura: 150,
  altura: 124,
  cx: 75,
  cy: 78,
  raio: 60,
  inicio: 150,
  fim: 390,
  /** Fração do arco onde começa a faixa vermelha. */
  faixa: 0.8,
  /** Quanto o ponteiro passa do fim acima de 10.000 (fração do arco). */
  alem: 0.05,
} as const;

export interface Ponto {
  x: number;
  y: number;
}

const arred = (n: number) => Math.round(n * 10) / 10;

export function pontoNoArco(graus: number, raio: number): Ponto {
  const rad = (graus * Math.PI) / 180;
  return { x: arred(GIRO.cx + raio * Math.cos(rad)), y: arred(GIRO.cy + raio * Math.sin(rad)) };
}

/** Caminho SVG de um arco de `de` a `ate` graus, no sentido do relógio. */
export function arco(de: number, ate: number, raio: number = GIRO.raio): string {
  const a = pontoNoArco(de, raio);
  const b = pontoNoArco(ate, raio);
  return `M${a.x} ${a.y} A${raio} ${raio} 0 ${ate - de > 180 ? 1 : 0} 1 ${b.x} ${b.y}`;
}

/** O ângulo da fração `f` do arco (0 = começo, 1 = fim). */
export function anguloDaFracao(f: number): number {
  return GIRO.inicio + (GIRO.fim - GIRO.inicio) * f;
}

/** Fração do arco da nota: 0 a 1; acima de 10.000, um pouco além do fim. Negativa ou NaN: 0. */
export function fracaoDaNota(nota: number): number {
  if (!Number.isFinite(nota) || nota <= 0) return 0;
  return nota > NOTA_MAXIMA ? 1 + GIRO.alem : nota / NOTA_MAXIMA;
}

export interface Marca {
  /** 0 a 10 (× 1.000). */
  valor: number;
  de: Ponto;
  ate: Ponto;
  /** O número da marca (só nas pares). */
  texto?: Ponto;
  /** Na faixa vermelha. */
  vermelha: boolean;
  /** Marca grande (0, 5 e 10). */
  grande: boolean;
}

export function marcas(): Marca[] {
  return Array.from({ length: 11 }, (_, valor) => {
    const a = anguloDaFracao(valor / 10);
    const grande = valor % 5 === 0;
    return {
      valor,
      de: pontoNoArco(a, GIRO.raio - 2),
      ate: pontoNoArco(a, GIRO.raio - (grande ? 13 : 8)),
      texto: valor % 2 === 0 ? pontoNoArco(a, GIRO.raio - 22) : undefined,
      vermelha: valor / 10 >= GIRO.faixa,
      grande,
    };
  });
}
