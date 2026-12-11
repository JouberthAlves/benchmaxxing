/**
 * FPS estimado por jogo (v0.11.0): a conta, em funções puras. FPS = peso do jogo (âncora, por
 * bancada) × força da placa (índice relativo), com faixa de ±22% (÷ 1,22 a × 1,22). O número
 * publicado vence a estimativa. O Cyberpunk que o usuário mediu (preset Alto sem ray tracing, na
 * mesma placa e resolução) vira uma segunda estimativa, combinada pela média geométrica. Os dados vêm
 * do fps.json (fpsDados.ts); nada daqui é gravado (como a nota).
 */
import type { PecaBaseGpu, PecaBaseIgpu } from './base';
import { DADOS_FPS, type BancadaFps, type DadosFps, type FonteDaPesquisa, type IndicePlaca, type ValidacaoFps } from './fpsDados';
import type { Resolucao } from './tipos';

/** A faixa: fps ÷ 1,22 a fps × 1,22 (na validação, ela acerta cerca de 80% dos casos). */
export const FAIXA_FPS = 1.22;
/** Abaixo disto de CPU-Z single, o processador pode segurar o FPS nos jogos com teto. */
export const LIMITE_SINGLE_TETO = 560;
/** Placas com os dois números publicados (o jogo e o Cyberpunk) que a segunda estimativa pede. */
export const MIN_PLACAS_SEGUNDA = 3;
export const ID_CYBERPUNK = 'cyberpunk-2077';
export const ID_MINECRAFT = 'minecraft';

/** Por que não há número: o painel explica cada um. */
export type MotivoSemFps =
  | 'video-integrado'
  | 'placa-fora-da-base'
  | 'jogo-sem-pesquisa'
  | 'minecraft'
  | 'placa-sem-indice'
  | 'sem-bancada';

/** Por que o Cyberpunk do usuário não entrou como segunda estimativa. */
export type MotivoSemSegunda =
  | 'mesmo-jogo'
  | 'sem-medicao'
  | 'nao-elegivel'
  | 'outra-placa'
  | 'outra-resolucao'
  | 'poucas-placas';

/** O Cyberpunk que o usuário mediu (a última medição). */
export interface CyberpunkMedido {
  fps: number;
  resolucao: Resolucao;
  /** Id da base da placa em que a rodada foi feita. */
  gpuId: string;
  /** O arquivo disse preset Alto/High sem ray tracing: só assim ele entra na conta. */
  elegivel: boolean;
}

export interface EntradaFps {
  gpu: PecaBaseGpu | PecaBaseIgpu | null;
  semPlacaDeVideo: boolean;
  /** CPU-Z single do processador (da base, ou o medido na última rodada). */
  cpuSingle?: number;
  cyberpunk?: CyberpunkMedido;
}

/** Uma fonte do número publicado, com o fps dela. */
export interface FonteFps extends FonteDaPesquisa {
  fps: number;
}

interface ComumFps {
  jogoId: string;
  resolucao: Resolucao;
  /** A ressalva do jogo (Fortnite, Cyberpunk, Warzone, CS2). */
  ressalva?: string;
  /** "Seu processador pode segurar o FPS aqui" (CS2 e PUBG, 1080p e 1440p, CPU-Z single abaixo de 560). */
  avisoProcessador: boolean;
}

export interface FpsPublicado extends ComumFps {
  tipo: 'publicado';
  /** A mediana das fontes. */
  fps: number;
  fontes: number;
  sites: number;
  presetDiferente: boolean;
  lista: FonteFps[];
}

export interface SegundaEstimativa {
  /** cyberpunk × razão. */
  fps: number;
  /** O FPS que o usuário mediu no Cyberpunk. */
  cyberpunk: number;
  /** Mediana de (fps do jogo ÷ fps do Cyberpunk) nas placas com os dois publicados. */
  razao: number;
  placas: number;
}

export interface FpsEstimado extends ComumFps {
  tipo: 'estimativa';
  /** O número do meio (depois da segunda estimativa e do teto). */
  fps: number;
  /** fps ÷ 1,22. */
  min: number;
  /** fps × 1,22, sem passar do teto (nos jogos com teto). */
  max: number;
  indice: IndicePlaca;
  /** As bancadas usadas, com o peso de cada uma. */
  bancadas: BancadaFps[];
  /** O peso final: mediana ponderada (pelas placas) dos pesos das bancadas. */
  peso: number;
  /** peso × índice: a estimativa antes da segunda e do teto. */
  porIndice: number;
  segunda: SegundaEstimativa | null;
  /** Por que não houve segunda estimativa (null quando houve). */
  semSegunda: MotivoSemSegunda | null;
  /** O teto do processador do jogo nesta resolução, quando há. */
  teto: number | null;
  limitadoPeloTeto: boolean;
  validacao: ValidacaoFps;
}

export interface FpsSem {
  tipo: 'sem';
  jogoId: string;
  resolucao: Resolucao;
  motivo: MotivoSemFps;
}

export type ResultadoFps = FpsPublicado | FpsEstimado | FpsSem;

/* ------------------------------------------------------------------ */
/* Contas                                                              */
/* ------------------------------------------------------------------ */

/** Mediana (com número par de valores, a média dos dois do meio); NaN numa lista vazia. */
export function mediana(valores: readonly number[]): number {
  if (valores.length === 0) return Number.NaN;
  const ord = [...valores].sort((a, b) => a - b);
  const meio = Math.floor(ord.length / 2);
  return ord.length % 2 === 1 ? (ord[meio] as number) : ((ord[meio - 1] as number) + (ord[meio] as number)) / 2;
}

/**
 * Mediana ponderada: o valor em que o peso acumulado (do menor pro maior) passa da metade; caindo
 * exatamente na metade, a média com o próximo. Com pesos iguais, é a mediana comum. NaN numa lista vazia.
 */
export function medianaPonderada(itens: readonly { valor: number; peso: number }[]): number {
  if (itens.length === 0) return Number.NaN;
  const ord = [...itens].sort((a, b) => a.valor - b.valor);
  const total = ord.reduce((s, x) => s + x.peso, 0);
  let acumulado = 0;
  for (let i = 0; i < ord.length; i++) {
    const item = ord[i] as { valor: number; peso: number };
    acumulado += item.peso;
    if (acumulado * 2 > total) return item.valor;
    const proximo = ord[i + 1];
    if (acumulado * 2 === total && proximo) return (item.valor + proximo.valor) / 2;
  }
  return (ord[ord.length - 1] as { valor: number }).valor;
}

/**
 * O peso final do jogo: a mediana ponderada (pelo número de placas) dos pesos das bancadas, em
 * logaritmo (entre dois do meio, a média geométrica).
 */
export function pesoFinal(bancadas: readonly BancadaFps[]): number {
  return Math.exp(medianaPonderada(bancadas.map((b) => ({ valor: Math.log(b.peso), peso: b.placas }))));
}

/**
 * Arredondamento pra mostrar: abaixo de 20, uma casa; de 20 a 99, inteiro; de 100 pra cima, múltiplo
 * de 5 nas faixas (estimativa) e inteiro no publicado.
 */
export function arredondarFps(valor: number, tipo: 'faixa' | 'publicado'): number {
  if (valor < 20) return Math.round(valor * 10) / 10;
  if (valor < 100 || tipo === 'publicado') return Math.round(valor);
  return Math.round(valor / 5) * 5;
}

/** A faixa de uma estimativa, arredondada pra mostrar ("160 a 235"). */
export function faixaParaMostrar(r: FpsEstimado): { min: number; max: number } {
  return { min: arredondarFps(r.min, 'faixa'), max: arredondarFps(r.max, 'faixa') };
}

/**
 * "Seu processador pode segurar o FPS aqui": nos jogos com teto (CS2 e PUBG, em 1080p e 1440p), quando
 * o CPU-Z single é menor que 560. Sem o single, não avisa.
 */
export function processadorPodeSegurar(
  jogoId: string,
  resolucao: Resolucao,
  cpuSingle: number | undefined,
  dados: DadosFps = DADOS_FPS,
): boolean {
  if (cpuSingle === undefined || !Number.isFinite(cpuSingle) || cpuSingle <= 0) return false;
  return dados.teto[jogoId]?.[resolucao] !== undefined && cpuSingle < LIMITE_SINGLE_TETO;
}

/** A segunda estimativa, pelo Cyberpunk do usuário; ou o motivo de não haver. */
function segundaEstimativa(
  jogoId: string,
  resolucao: Resolucao,
  gpuId: string,
  cyberpunk: CyberpunkMedido | undefined,
  dados: DadosFps,
): SegundaEstimativa | MotivoSemSegunda {
  if (jogoId === ID_CYBERPUNK) return 'mesmo-jogo';
  if (!cyberpunk || !Number.isFinite(cyberpunk.fps) || cyberpunk.fps <= 0) return 'sem-medicao';
  if (!cyberpunk.elegivel) return 'nao-elegivel';
  if (cyberpunk.gpuId !== gpuId) return 'outra-placa';
  if (cyberpunk.resolucao !== resolucao) return 'outra-resolucao';
  const doJogo = dados.publicado[jogoId]?.[resolucao] ?? {};
  const doCyberpunk = dados.publicado[ID_CYBERPUNK]?.[resolucao] ?? {};
  const razoes: number[] = [];
  for (const [id, p] of Object.entries(doJogo)) {
    const c = doCyberpunk[id];
    if (c) razoes.push(p.fps / c.fps);
  }
  if (razoes.length < MIN_PLACAS_SEGUNDA) return 'poucas-placas';
  const razao = mediana(razoes);
  return { fps: cyberpunk.fps * razao, cyberpunk: cyberpunk.fps, razao, placas: razoes.length };
}

/**
 * O FPS de um jogo numa resolução para a placa da entrada: o número publicado (vence), a estimativa
 * (peso do jogo × índice da placa, com a segunda estimativa e o teto) ou "sem", com o motivo.
 */
export function estimarFps(
  jogoId: string,
  resolucao: Resolucao,
  entrada: EntradaFps,
  dados: DadosFps = DADOS_FPS,
): ResultadoFps {
  const sem = (motivo: MotivoSemFps): FpsSem => ({ tipo: 'sem', jogoId, resolucao, motivo });
  const jogo = dados.jogos.find((j) => j.id === jogoId);
  if (!jogo) return sem('jogo-sem-pesquisa');
  if (jogoId === ID_MINECRAFT) return sem('minecraft');
  const gpu = entrada.gpu;
  if (entrada.semPlacaDeVideo || (gpu && 'cpu' in gpu)) return sem('video-integrado');
  if (!gpu) return sem('placa-fora-da-base');

  const comum: ComumFps = {
    jogoId,
    resolucao,
    ...(jogo.ressalva ? { ressalva: jogo.ressalva } : {}),
    avisoProcessador: processadorPodeSegurar(jogoId, resolucao, entrada.cpuSingle, dados),
  };

  const publicado = dados.publicado[jogoId]?.[resolucao]?.[gpu.id];
  if (publicado) {
    return {
      ...comum,
      tipo: 'publicado',
      fps: publicado.fps,
      fontes: publicado.fontes,
      sites: publicado.sites,
      presetDiferente: publicado.presetDiferente,
      lista: publicado.lista.flatMap((f) => {
        const fonte = dados.fontes[f.fonte];
        return fonte ? [{ ...fonte, fps: f.fps }] : [];
      }),
    };
  }

  const indice: IndicePlaca | undefined = dados.indice[resolucao]?.[gpu.id];
  if (!indice) return sem('placa-sem-indice');
  const bancadas = dados.bancadas[jogoId]?.[resolucao] ?? [];
  if (bancadas.length === 0) return sem('sem-bancada');

  const peso = pesoFinal(bancadas);
  const porIndice = peso * indice.valor;
  const segunda = segundaEstimativa(jogoId, resolucao, gpu.id, entrada.cyberpunk, dados);
  const combinado = typeof segunda === 'string' ? porIndice : Math.sqrt(porIndice * segunda.fps);
  const teto = dados.teto[jogoId]?.[resolucao] ?? null;
  const limitadoPeloTeto = teto !== null && combinado > teto;
  const fps = limitadoPeloTeto ? teto : combinado;
  return {
    ...comum,
    tipo: 'estimativa',
    fps,
    min: fps / FAIXA_FPS,
    // A faixa também não passa do teto: cortada por ele, ou quando só o +22% passaria.
    max: teto === null ? fps * FAIXA_FPS : Math.min(fps * FAIXA_FPS, teto),
    indice,
    bancadas,
    peso,
    porIndice,
    segunda: typeof segunda === 'string' ? null : segunda,
    semSegunda: typeof segunda === 'string' ? segunda : null,
    teto,
    limitadoPeloTeto,
    validacao: dados.validacao[resolucao],
  };
}

/** Como o FPS medido ficou perto do esperado. */
export interface Conferencia {
  situacao: 'dentro' | 'acima' | 'abaixo';
  /** "dentro do esperado", "acima do esperado", "abaixo do esperado". */
  texto: string;
  /** Só no "abaixo". */
  dica?: string;
}

/** A dica de quando o medido fica abaixo do esperado. */
export const DICA_ABAIXO = 'Confira o preset, o ray tracing e o driver.';

/**
 * Confere o FPS medido com o esperado: dentro da faixa da estimativa (ou a ±22% do publicado, ÷ 1,22
 * a × 1,22) é "dentro do esperado"; fora, "acima" ou "abaixo" (com a dica). Na estimativa, compara os
 * números que a tela mostra: o medido arredondado como o `fmtFps` mostra e a faixa arredondada
 * (`faixaParaMostrar`), pra um medido dentro da faixa na tela nunca sair "acima" ou "abaixo". null sem
 * número esperado ou com um medido inválido.
 */
export function conferirMedido(resultado: ResultadoFps, medidoFps: number): Conferencia | null {
  if (resultado.tipo === 'sem' || !Number.isFinite(medidoFps) || medidoFps <= 0) return null;
  const faixa = resultado.tipo === 'estimativa' ? faixaParaMostrar(resultado) : null;
  const min = faixa ? faixa.min : resultado.fps / FAIXA_FPS;
  const max = faixa ? faixa.max : resultado.fps * FAIXA_FPS;
  const medido = faixa ? arredondarFps(medidoFps, 'publicado') : medidoFps;
  if (medido < min) return { situacao: 'abaixo', texto: 'abaixo do esperado', dica: DICA_ABAIXO };
  if (medido > max) return { situacao: 'acima', texto: 'acima do esperado' };
  return { situacao: 'dentro', texto: 'dentro do esperado' };
}
