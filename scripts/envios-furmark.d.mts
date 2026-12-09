// Tipos de scripts/envios-furmark.mjs (v0.9.1), para os testes em TypeScript.
export const TOLERANCIA_MEDIANA: number;
export function pontuacaoDoEnvio(html: string, idEsperado?: number | string): number | null;
export function mediana(lista: readonly number[]): number | null;
export function enviosFurmark(pastaEnvios: string, pastaPesquisa: string): { dados: Record<string, number[]>; avisos: string[] };
export function textoDosEnvios(dados: Record<string, number[]>): string;
