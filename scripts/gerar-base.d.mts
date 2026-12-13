// Tipos do gerador da base (scripts/gerar-base.mjs), para os testes em TypeScript.
import type { BaseDePecas, MetricaBase } from '../src/domain/base';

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
