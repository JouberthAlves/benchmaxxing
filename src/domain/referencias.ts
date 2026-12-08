/**
 * Base de referências reais (v0.9.0): um retrato fixo do Blender Open Data (CC0), gerado por
 * `scripts/agregar-opendata.mjs`. Cada modelo tem 21 quantis (0%, 5%, …, 100%) da pontuação Blender
 * (amostras por minuto, soma das 3 cenas) e o tamanho da amostra.
 */
import base from '../data/referencias/blender-opendata.json' with { type: 'json' };

/** CPU, ou o backend de GPU de cada fabricante: OPTIX (NVIDIA), HIP (AMD), ONEAPI (Intel). */
export type BackendBlender = 'CPU' | 'OPTIX' | 'HIP' | 'ONEAPI';

export const BACKENDS_GPU: readonly BackendBlender[] = ['OPTIX', 'HIP', 'ONEAPI'];

export interface ModeloReferencia {
  backend: BackendBlender;
  modelo: string;
  /** Quantas rodadas do Open Data entraram (mesma versão do Blender e as 3 cenas). */
  n: number;
  /** 21 quantis, do menor (0%) ao maior (100%); a mediana é o do meio. */
  quantis: number[];
}

export interface BaseReferencias {
  versao: 1;
  fonte: { nome: string; url: string; licenca: string; snapshot: string };
  versaoBlender: string;
  cenas: string[];
  metrica: string;
  modelos: ModeloReferencia[];
}

export const REFERENCIAS = base as BaseReferencias;

/** Abaixo disso a comparação aparece como "amostra insuficiente". */
export const AMOSTRA_MINIMA = 5;

export function mediana(m: Pick<ModeloReferencia, 'quantis'>): number {
  return m.quantis[10] ?? 0;
}

/**
 * Nome comparável entre o Windows e o Open Data: sem marcas registradas, sem a VRAM que o app cola
 * no nome da GPU ("AMD Radeon RX 9060 XT 16 GB"), sem fabricante na frente e sem espaços sobrando.
 */
export function chaveDoNome(nome: string): string {
  return nome
    .toLowerCase()
    .replace(/\((r|tm|c)\)|[®™©]/g, ' ')
    .replace(/\b\d+\s*gb\b/g, ' ')
    .replace(/\s+@\s*[\d.]+\s*ghz/g, ' ')
    .replace(/^\s*(amd|nvidia|intel)\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * O modelo da base com esse nome no backend pedido (o de mais amostras, quando o Open Data tem o
 * mesmo modelo com nomes diferentes, como "AMD Radeon RX 7900 XTX" e "Radeon RX 7900 XTX").
 */
export function acharModelo(
  nome: string,
  backends: readonly BackendBlender[],
  base: BaseReferencias = REFERENCIAS,
): ModeloReferencia | undefined {
  const chave = chaveDoNome(nome);
  if (!chave) return undefined;
  return base.modelos
    .filter((m) => backends.includes(m.backend) && chaveDoNome(m.modelo) === chave)
    .sort((a, b) => b.n - a.n)[0];
}
