// Tipos do gerador da base (scripts/gerar-base.mjs), para os testes em TypeScript.
import type { BaseDePecas, MetricaBase, PecaBaseCpu, PecaBaseIgpu } from '../src/domain/base';

export const VERSAO_BASE: string;
export function gerarBase(pasta: string): BaseDePecas;
export function textoDaBase(base: BaseDePecas): string;
export function metricaDaPesquisa(m: Record<string, unknown>): MetricaBase | null;
export function nomeLimpo(modelo: string): string;
export function idDeHardware(texto: string): string | null;
export const MIN_ENVIOS_QUANTIS: number;
export function percentil(ordenados: readonly number[], p: number): number;
export function quantisDe(pontos: unknown): number[] | null;
// v1.0.0: processadores Intel.
export interface PontoIntel {
  valor: number;
  veiculo: string;
}
export const VEREDITOS_QUE_CONTAM: readonly string[];
export function versaoConfirmada(texto: unknown): boolean;
export function novaFonteConta(n: { valor?: unknown; versaoBench?: unknown; nota?: unknown }, notaDoPar?: string): boolean;
export function veiculoDaFonte(fonte: string, url?: string): string;
export function medianaDe(valores: readonly number[]): number;
export function metricaIntel(pontos: readonly PontoIntel[], igpu?: boolean): MetricaBase | null;
export function idIntel(nome: string): string;
export function igpuIntelNoWindows(igpu: string): string;
// v1.1.0: AM5, fontes novas dos LGA1851, iGPUs AM5 e SSDs PCIe 5.0 (docs/pesquisa-base/v1.1/).
export interface PesquisaV11 {
  fichas: Record<string, unknown>[];
  cpuz: Record<string, unknown>[];
  igpus: Record<string, unknown>[];
  discos: Record<string, unknown>[];
  ajustes: {
    fontesExcluidas?: { modelo: string; metrica: string; url: string; motivo?: string }[];
    enviosExcluidos?: { item: string; envio: number; motivo?: string }[];
  };
}
export const MIN_ENVIOS_PROPRIOS_2CU: number;
export function lerPesquisaV11(pasta: string): PesquisaV11 | null;
export function veiculoDaUrl(url: string): string;
export function umPontoDoValidador<P extends PontoIntel>(pontos: readonly P[]): P[];
export function pontosAm5(
  modeloId: string,
  metrica: Record<string, unknown>,
  excluidas: ReadonlySet<string>,
  usadas?: Set<string>,
): (PontoIntel & { papel: string })[];
export function am5De(
  v11: PesquisaV11,
  existentes: readonly PecaBaseCpu[],
): { cpus: PecaBaseCpu[]; pulados: string[] };
export function igpusAm5De(v11: PesquisaV11, cpus: readonly PecaBaseCpu[]): PecaBaseIgpu[];
export function completarIgpusIntel(v11: PesquisaV11, igpus: readonly PecaBaseIgpu[]): PecaBaseIgpu[];
export function codigosDoDisco(texto: unknown): string[];
