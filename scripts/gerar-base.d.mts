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
