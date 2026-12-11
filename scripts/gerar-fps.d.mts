// Tipos do gerador do FPS estimado (scripts/gerar-fps.mjs, v0.11.0), para os testes em TypeScript.
import type { DadosFps, IndicePlaca, ValidacaoFps } from '../src/domain/fpsDados';

export const VERSAO_FPS: string;
export const FAIXA: number;
export const LIMITE_TOMS: number;
/** Em 4K, o limite do lado de baixo (a Tom's menor que o interno) da troca pelo índice interno: 1,15. */
export const LIMITE_TOMS_ABAIXO_4K: number;
export const MIN_PLACAS_BANCADA: number;
export const REFERENCIA: string;
export const JOGOS: readonly {
  arquivo: string;
  id: string;
  nome: string;
  preset: string;
  ressalva?: string;
  semDados?: true;
}[];
export const JOGOS_COM_TETO: readonly string[];
export const RESOLUCOES_COM_TETO: readonly string[];

/** A base de peças, só com o que o gerador usa (nome da placa → id). */
export interface BaseParaFps {
  gpus: readonly { id: string; nome: string }[];
  igpus: readonly { nome: string }[];
}

export function mediana(valores: readonly number[]): number;
export function medianaPonderada(itens: readonly { valor: number; peso: number }[]): number;
export function chaveDaBancada(url: string): string;
export function ehComunidade(url: string): boolean;
export function ajustarDoisFatores(
  grupos: readonly ReadonlyMap<string, number>[],
  preferidas?: ReadonlySet<string>,
  inicio?: ReadonlyMap<string, number>,
): Map<string, number>;
/**
 * `abaixo`: o limite do lado de baixo da troca (interno ÷ Tom's acima dele usa o interno). Sem ele, o
 * `LIMITE_TOMS` (35%) dos dois lados; o gerador passa o `LIMITE_TOMS_ABAIXO_4K` (15%) em 4K.
 */
export function indiceDaResolucao(
  grupos: readonly ReadonlyMap<string, number>[],
  toms: Readonly<Record<string, number>>,
  inicio?: ReadonlyMap<string, number>,
  abaixo?: number,
): { indice: Record<string, IndicePlaca>; b: Map<string, number> };
export function resumoDaValidacao(erros: readonly number[]): ValidacaoFps;
export function lerDominios(texto: string): string[];
export function gerarFps(pasta: string, base: BaseParaFps, dominios: readonly string[]): DadosFps;
export function textoDoFps(dados: DadosFps): string;
