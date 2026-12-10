// Tipos do gerador da base Blender (scripts/gerar-base-blender.mjs), para os testes em TypeScript.
import type { BaseBlender, ReferenciaBlender, TipoDispositivoGpu } from '../src/domain/blender/tipos';

/** Os tipos de dispositivo que entram na base. */
export type TipoUsado = 'CPU' | TipoDispositivoGpu;
export type MotivoPulo = 'json' | 'schema' | 'versao' | 'cenas' | 'tipo' | 'multiplos' | 'amostras' | 'duplicado';

/** Uma execução completa do Blender 4.5.0 lida do snapshot. */
export interface ExecucaoOpenData {
  /** O `id` do registro (null quando o registro não tem). */
  id: string | null;
  tipo: TipoUsado;
  /** O nome do dispositivo, normalizado. */
  nome: string;
  /** `system_info.system` do 1º item é Windows. */
  windows: boolean;
  /** Soma das amostras por minuto das 3 cenas, com 2 casas. */
  total: number;
}

/** As execuções de um `tipo|nome`: os totais de todos os sistemas e os do Windows. */
export interface AgregadoOpenData {
  chave: string;
  tipo: TipoUsado;
  nome: string;
  todos: number[];
  windows: number[];
}

/** O mínimo da base de peças que o gerador usa (a `BaseDePecas` serve). */
export interface BaseParaBlender {
  cpus: readonly { id: string; nome: string; threadripper?: boolean }[];
  gpus: readonly { id: string; nome: string; fabricante: string }[];
  igpus?: readonly { id: string }[];
}

export type Apelidos = Readonly<Record<string, readonly string[]>>;

export interface LinhaCobertura {
  id: string;
  nome: string;
  tipo: 'cpu' | 'gpu';
  tipoDispositivo: TipoUsado | null;
  nomesOpenData: string[];
  nWindows: number;
  nTodos: number;
  referencia: ReferenciaBlender | null;
  compartilhadaCom: string[];
}

export interface CoberturaBlender {
  cpus: LinhaCobertura[];
  gpus: LinhaCobertura[];
  semSuporte: { id: string; motivo: string }[];
  naoCasados: Record<TipoUsado, { nome: string; n: number; nWindows: number }[]>;
  apelidosSemPeca: string[];
}

export interface ContagensOpenData {
  /** Linhas não vazias do .jsonl. */
  registros: number;
  execucoes: number;
  pulados: Record<MotivoPulo, number>;
}

export interface RelatorioOpenData {
  proveniencia: {
    fonte: string;
    arquivo: string;
    sha256: string;
    jsonl: string;
    data: string;
    versaoBlender: string;
  };
  filtros: string[];
  contagens: ContagensOpenData;
  dispositivos: {
    tipo: TipoUsado;
    nome: string;
    todos: { n: number; mediana: number | null };
    windows: { n: number; mediana: number | null };
  }[];
}

export interface OpcoesGerarBaseBlender {
  /** O zip do snapshot: o SHA-256 da proveniência sai dele (senão, do .jsonl). */
  zip?: string;
  /** AAAA-MM-DD; senão, a data do nome do .jsonl. */
  data?: string;
  base?: BaseParaBlender;
  apelidos?: Apelidos;
  pesquisa?: string;
  saida?: string;
  /** Padrão true; false nos testes. */
  escrever?: boolean;
}

export interface GeracaoBaseBlender {
  base: BaseBlender;
  /** O texto do blender.json. */
  texto: string;
  relatorio: RelatorioOpenData;
  /** O texto do opendata-4.5.0.json. */
  textoRelatorio: string;
  cobertura: CoberturaBlender;
  /** O texto do cobertura-4.5.0.md. */
  textoCobertura: string;
  contagens: ContagensOpenData;
}

export const VERSAO_BLENDER: string;
export const CENAS: readonly string[];
export const TIPOS_USADOS: readonly TipoUsado[];
export const MOTIVOS_PULO: readonly MotivoPulo[];
export const MIN_FONTE_UNICA: number;
export const ID_ANCORA_GPU: string;
export const TEXTO_IGPU_SEM_SUPORTE: string;
export const TEXTO_POLARIS_SEM_SUPORTE: string;
export const IDS_POLARIS: readonly string[];

export function normalizarNome(nome: string): string;
export function chaveCpu(nome: string): string;
export function chaveCpuDaBase(nome: string): string;
export function chaveGpu(nome: string): string;
export function chaveGpuSemMemoria(chave: string): string | null;
export function backendDoFabricante(fabricante: string): TipoDispositivoGpu | null;
export function mediana(lista: readonly number[]): number | null;
export function execucaoDoRegistro(registro: unknown, vistos?: Set<string>): ExecucaoOpenData | { pulado: MotivoPulo };
export function agregar(execucoes: Iterable<ExecucaoOpenData>): AgregadoOpenData[];
export function montarBaseBlender(
  agregados: readonly AgregadoOpenData[],
  opcoes: { base: BaseParaBlender; apelidos?: Apelidos; versao: string; snapshot: { arquivo: string; sha256: string } },
): { baseBlender: BaseBlender; cobertura: CoberturaBlender };
export function textoDaBaseBlender(base: unknown): string;
export function textoDaCobertura(cobertura: CoberturaBlender, baseBlender: BaseBlender, contagens: ContagensOpenData): string;
export function dataDoSnapshot(caminhoJsonl: string, data?: string): string;
export function lerApelidos(caminho: string): Record<string, string[]>;
export function gerarBaseBlender(caminhoJsonl: string, opcoes?: OpcoesGerarBaseBlender): Promise<GeracaoBaseBlender>;
export function lerArgumentos(args: readonly string[]): {
  jsonl: string;
  zip?: string;
  data?: string;
  saida?: string;
  pesquisa?: string;
};
