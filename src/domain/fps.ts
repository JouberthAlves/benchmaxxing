import type { FpsFaixa, Resolucao } from './tipos';

export interface JogoFps {
  jogo: string;
  preset: string;
  /** Faixa de FPS em 1080p para a configuração de referência (fator 1). */
  base1080: readonly [number, number];
  /** Quanto sobra do FPS de 1080p em 1440p e em 4K. */
  fator1440: number;
  fator4k: number;
}

export const RESOLUCOES: readonly Resolucao[] = ['1080p', '1440p', '4K'];

function arredondarFps(v: number): number {
  if (v < 20) return Math.max(1, Math.round(v));
  return Math.round(v / 5) * 5;
}

/** Estima as faixas de FPS de uma configuração a partir do fator dela (a GPU é o que mais pesa). */
export function estimarFaixas(jogos: readonly JogoFps[], fator: number): FpsFaixa[] {
  const faixas: FpsFaixa[] = [];
  for (const j of jogos) {
    for (const resolucao of RESOLUCOES) {
      const r = resolucao === '1080p' ? 1 : resolucao === '1440p' ? j.fator1440 : j.fator4k;
      const min = arredondarFps(j.base1080[0] * fator * r);
      const max = Math.max(min + 1, arredondarFps(j.base1080[1] * fator * r));
      faixas.push({ jogo: j.jogo, resolucao, preset: j.preset, min, max });
    }
  }
  return faixas;
}
