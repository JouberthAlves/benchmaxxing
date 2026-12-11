/**
 * Leitor do benchmark do Cyberpunk 2077 (v0.8.0): o `summary.json` e o `frames.csv` da mesma pasta
 * de `benchmarkResults/benchmark_<data>/`. Os dois juntos dão tudo; só o summary dá o FPS médio; só
 * o frames dá tudo (o FPS médio sai dos quadros).
 * Amostra: benchmark_2026-11-17_21-52-24 (média 44,32; 1% low 35,50; 0,1% low 33,96; pior quadro 33,61).
 */
import { palavrasDoNome, SUFIXOS_DE_LINHA } from '../pecas';
import { arredondar, decodificar, dividirCsv, falha, linhasDe, type Leitura } from './comum';

/** Um arquivo solto: os bytes e o nome. */
export interface ArquivoBytes {
  bytes: Uint8Array;
  nome: string;
}

export interface DetalhesCyberpunk {
  versaoJogo: string | null;
  cpu: string | null;
  gpu: string | null;
  preset: string | null;
  /**
   * v0.11.0: o `rayTracingEnabled` do summary.json (null sem ele). Só o teste no High sem ray tracing
   * entra na estimativa dos outros jogos.
   */
  rayTracing: boolean | null;
  /** "1920×1080". */
  resolucao: string | null;
  /** Quadros lidos do frames.csv (0 sem ele). */
  quadros: number;
  /** Duração somando os quadros, em segundos (null sem o frames.csv). */
  duracaoS: number | null;
  /** Qual arquivo veio: summary, frames ou os dois. */
  arquivos: { summary: string | null; frames: string | null };
}

export interface OpcoesCyberpunk {
  /** Nomes da CPU e da GPU do perfil, pra conferir se o arquivo é deste PC. */
  cpu?: string;
  gpu?: string;
}

export const AVISO_SEM_FRAMES =
  'Sem o frames.csv não dá pra calcular 1% low, 0,1% low e mínimo: solte também o frames.csv da mesma pasta.';
export const AVISO_OUTRO_PC = 'Este arquivo parece ser de outro PC.';
export const AVISO_EXECUCOES_DIFERENTES =
  'O summary.json e o frames.csv parecem de execuções diferentes do benchmark: solte os dois da mesma pasta.';

const ERRO_FORMATO =
  'Este arquivo não é do benchmark do Cyberpunk 2077: solte o summary.json e o frames.csv da pasta benchmarkResults.';

interface Summary {
  averageFps: number | null;
  gameVersion: string | null;
  cpuName: string | null;
  gpuName: string | null;
  preset: string | null;
  rayTracing: boolean | null;
  resolucao: string | null;
  /** Quadros e duração (s) da execução, pra conferir com o frames.csv. */
  quadros: number | null;
  duracaoS: number | null;
}

function texto(v: unknown): string | null {
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
}

function numero(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

/** O summary.json, ou null se não for um. */
function lerSummary(t: string): Summary | null {
  let dado: unknown;
  try {
    dado = JSON.parse(t);
  } catch {
    return null;
  }
  if (typeof dado !== 'object' || dado === null) return null;
  const raiz = dado as Record<string, unknown>;
  const d = (typeof raiz.Data === 'object' && raiz.Data !== null ? raiz.Data : raiz) as Record<string, unknown>;
  if (raiz.RootType !== 'worldBenchmarkSummary' && numero(d.averageFps) === null) return null;
  const largura = numero(d.renderWidth);
  const altura = numero(d.renderHeight);
  return {
    averageFps: numero(d.averageFps),
    gameVersion: texto(d.gameVersion),
    cpuName: texto(d.cpuName),
    gpuName: texto(d.gpuName),
    preset: texto(d.presetName),
    rayTracing: typeof d.rayTracingEnabled === 'boolean' ? d.rayTracingEnabled : null,
    resolucao: largura !== null && altura !== null ? `${largura}×${altura}` : null,
    quadros: numero(d.frameNumber),
    duracaoS: numero(d.time),
  };
}

/** O cabeçalho é o do frames.csv do benchmark ("Frame index, Frame time (ms), …")? */
function ehFrames(t: string): boolean {
  const primeira = (linhasDe(t.slice(0, 4096))[0] ?? '').toLowerCase();
  return /^frame index\s*,\s*frame time/.test(primeira);
}

/**
 * Tempos dos quadros (ms) do frames.csv. O cabeçalho tem 7 nomes e as linhas 6 valores: lê por
 * posição (coluna 2 = tempo do quadro), com espaço depois da vírgula.
 */
function temposDosQuadros(t: string): number[] {
  const tempos: number[] = [];
  for (const linha of linhasDe(t).slice(1)) {
    const v = Number(dividirCsv(linha, ',')[1]);
    if (Number.isFinite(v) && v > 0) tempos.push(v);
  }
  return tempos;
}

/** FPS da média dos `fracao` quadros mais lentos (ao menos 1): 1000 / média do tempo deles. */
function lowDe(ordenadosDesc: readonly number[], fracao: number): number {
  const k = Math.max(1, Math.ceil(ordenadosDesc.length * fracao));
  const piores = ordenadosDesc.slice(0, k);
  return 1000 / (piores.reduce((a, b) => a + b, 0) / piores.length);
}

/**
 * Nome do PC "bate" com o do arquivo: as palavras de um estão todas no outro (sem marca e sem "16 GB"),
 * sem sobrar de um lado um sufixo de linha que o outro não tem (a RTX 4060 Ti não é a RTX 4060: a
 * mesma regra do casamento com a base, em `domain/base.ts`).
 */
export function mesmoNomeDePeca(doPerfil: string, doArquivo: string): boolean {
  const limpar = (n: string) => palavrasDoNome(n.replace(/\b\d+\s*gb\b/gi, ' ')).filter((p) => p !== 'radeon' && p !== 'geforce');
  const a = limpar(doPerfil);
  const b = limpar(doArquivo);
  if (a.length === 0 || b.length === 0) return true;
  const sa = new Set(a);
  const sb = new Set(b);
  if ([...sa, ...sb].some((p) => SUFIXOS_DE_LINHA.has(p) && !(sa.has(p) && sb.has(p)))) return false;
  return a.every((p) => sb.has(p)) || b.every((p) => sa.has(p));
}

/** Qual arquivo do benchmark do Cyberpunk é este texto: o frames.csv, o summary.json ou nenhum dos dois. */
export function tipoCyberpunk(t: string): 'frames' | 'summary' | null {
  if (ehFrames(t)) return 'frames';
  return lerSummary(t) !== null ? 'summary' : null;
}

/** O texto é do benchmark do Cyberpunk (summary ou frames)? Pro `reconhecer`. */
export function pareceCyberpunk(t: string): boolean {
  return ehFrames(t) || lerSummary(t) !== null;
}

/**
 * Lê o summary.json e/ou o frames.csv. Um de cada tipo: se vierem dois do mesmo tipo, vale o último.
 * `low1` e `low01` = FPS da média do 1% e do 0,1% de quadros mais lentos; `minimo` = FPS do pior
 * quadro (o `minFps` do summary não é o pior quadro).
 */
export function lerCyberpunk(arquivos: readonly ArquivoBytes[], opcoes: OpcoesCyberpunk = {}): Leitura<DetalhesCyberpunk> {
  if (arquivos.length === 0) return falha('Nenhum arquivo do benchmark do Cyberpunk 2077.');
  let summary: Summary | null = null;
  let nomeSummary: string | null = null;
  let tempos: number[] | null = null;
  let nomeFrames: string | null = null;

  for (const a of arquivos) {
    const lido = decodificar(a.bytes);
    if (!lido.ok) return falha(`${a.nome}: ${lido.erro}`);
    if (ehFrames(lido.texto)) {
      const t = temposDosQuadros(lido.texto);
      if (t.length === 0) return falha(`${a.nome}: o frames.csv não tem nenhum quadro.`);
      tempos = t;
      nomeFrames = a.nome;
      continue;
    }
    const s = lerSummary(lido.texto);
    if (!s) return falha(arquivos.length > 1 ? `${a.nome}: ${ERRO_FORMATO}` : ERRO_FORMATO);
    summary = s;
    nomeSummary = a.nome;
  }

  const valores: Record<string, number> = {};
  const avisos: string[] = [];
  const mediaSummary = summary?.averageFps ?? null;
  if (mediaSummary !== null) valores.fpsMedio = arredondar(mediaSummary, 2);

  let duracaoS: number | null = null;
  if (tempos) {
    const soma = tempos.reduce((a, b) => a + b, 0);
    duracaoS = arredondar(soma / 1000, 1);
    if (valores.fpsMedio === undefined) valores.fpsMedio = arredondar(1000 / (soma / tempos.length), 2);
    const desc = [...tempos].sort((a, b) => b - a);
    valores.low1 = arredondar(lowDe(desc, 0.01), 2);
    valores.low01 = arredondar(lowDe(desc, 0.001), 2);
    valores.minimo = arredondar(1000 / (desc[0] as number), 2);
    // Os dois da mesma execução: o mesmo número de quadros (folga de 1) ou, sem ele, a mesma duração.
    if (summary) {
      const outraExecucao =
        summary.quadros !== null
          ? Math.abs(summary.quadros - tempos.length) > 1
          : summary.duracaoS !== null && Math.abs(summary.duracaoS - soma / 1000) > Math.max(1, summary.duracaoS * 0.02);
      if (outraExecucao) avisos.push(AVISO_EXECUCOES_DIFERENTES);
    }
  } else {
    avisos.push(AVISO_SEM_FRAMES);
  }
  if (valores.fpsMedio === undefined) return falha('O summary.json não tem o FPS médio (averageFps).');

  const cpuNaoBate = opcoes.cpu && summary?.cpuName ? !mesmoNomeDePeca(opcoes.cpu, summary.cpuName) : false;
  const gpuNaoBate = opcoes.gpu && summary?.gpuName ? !mesmoNomeDePeca(opcoes.gpu, summary.gpuName) : false;
  if (cpuNaoBate || gpuNaoBate) {
    const quais = [cpuNaoBate ? `CPU ${summary?.cpuName}` : null, gpuNaoBate ? `GPU ${summary?.gpuName}` : null]
      .filter(Boolean)
      .join(' e ');
    avisos.push(`${AVISO_OUTRO_PC} (${quais}).`);
  }

  return {
    ok: true,
    valores,
    avisos,
    detalhes: {
      versaoJogo: summary?.gameVersion ?? null,
      cpu: summary?.cpuName ?? null,
      gpu: summary?.gpuName ?? null,
      preset: summary?.preset ?? null,
      rayTracing: summary?.rayTracing ?? null,
      resolucao: summary?.resolucao ?? null,
      quadros: tempos?.length ?? 0,
      duracaoS,
      arquivos: { summary: nomeSummary, frames: nomeFrames },
    },
  };
}
