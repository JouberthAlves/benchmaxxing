/**
 * FurMark 2 rodando pelo app (v0.9.1, ideia do PR #2 do Gabriel, reescrita sobre a 0.9.0). Só acha o
 * FurMark 2 já instalado em caminhos fixos (nada de download), roda com argumentos fixos, com tempo
 * limite e cancelamento, e diz se o teste terminou de verdade (o `_scores.csv` ganhou uma linha). O
 * renderer só manda o comando; caminho e argumentos saem daqui. Sem `import` de 'electron', pra rodar
 * no Vitest: o `spawn` e a conferência de arquivo entram por parâmetro.
 */
import { spawn as spawnNode, spawnSync as spawnSyncNode, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** Argumentos fixos do FurMark 2 (do PR #2): OpenGL, 1920×1080 em tela cheia, 60 s, com pontuação. */
export const ARGS_FURMARK: readonly string[] = [
  '--demo',
  'furmark-gl',
  '--width',
  '1920',
  '--height',
  '1080',
  '--fullscreen',
  '--max-time',
  '60',
  '--benchmark',
  '--no-score-box',
];

/** Teto da execução: 60 s de teste mais a abertura e o fechamento do programa. */
export const TEMPO_LIMITE_FURMARK = 3 * 60_000;

/**
 * Depois de mandar matar (tempo esgotado ou cancelado), quanto esperar o processo fechar antes de dar
 * a execução por encerrada mesmo assim (um FurMark preso no driver de vídeo pode não morrer): sem
 * isso, o app ficaria em "Rodando" e recusaria toda execução nova.
 */
export const FOLGA_MATAR_MS = 10_000;

/** O arquivo de pontuações que o FurMark 2 grava na pasta do executável. */
export const ARQUIVO_SCORES = '_scores.csv';

/** Caminho absoluto e local (não de rede) vindo do ambiente; senão, o padrão. */
function raizLocal(valor: string | undefined, padrao: string): string {
  return valor && path.win32.isAbsolute(valor) && !/^[\\/]{2}/.test(valor) ? valor : padrao;
}

/**
 * Os únicos lugares onde o app procura o FurMark 2 para rodar: `%ProgramFiles%\Geeks3D\FurMark2_x64`
 * e `FurMark2_x86`, nessa ordem.
 */
export function caminhosDoFurmark(programFiles: string | undefined = process.env.ProgramFiles): string[] {
  const raiz = raizLocal(programFiles, 'C:\\Program Files');
  return ['FurMark2_x64', 'FurMark2_x86'].map((pasta) => path.win32.join(raiz, 'Geeks3D', pasta, 'furmark.exe'));
}

/** O primeiro FurMark 2 instalado da lista fixa, ou null. */
export function acharFurmark(
  existe: (caminho: string) => boolean = ehArquivo,
  programFiles: string | undefined = process.env.ProgramFiles,
): string | null {
  return caminhosDoFurmark(programFiles).find((c) => existe(c)) ?? null;
}

function ehArquivo(caminho: string): boolean {
  try {
    return fs.statSync(caminho).isFile();
  } catch {
    return false;
  }
}

/** O `_scores.csv` ao lado do executável. */
export function scoresDoFurmark(exe: string): string {
  return path.join(path.dirname(exe), ARQUIVO_SCORES);
}

/** Linhas com conteúdo de um arquivo de texto; 0 se ele não existe. */
export function linhasDoArquivo(arquivo: string): number {
  try {
    return fs.readFileSync(arquivo, 'utf8').split('\n').filter((l) => l.trim()).length;
  } catch {
    return 0;
  }
}

/* ------------------------------------------------------------------ */
/* Execução                                                            */
/* ------------------------------------------------------------------ */

export type FimExecucao = { codigo: number | null; motivo: 'ok' | 'tempo' | 'cancelado' | 'falhou' };

/**
 * O FurMark 2 sai com código 1 mesmo depois de um teste completo. Vale como concluído quando saiu
 * sozinho (nem tempo esgotado, nem cancelado, nem erro ao abrir) e o `_scores.csv` ganhou uma linha
 * nova: sem a linha nova, o app leria o resultado de um teste antigo.
 */
export function furmarkConcluiu(fim: FimExecucao, linhasAntes: number, linhasDepois: number): boolean {
  if (fim.motivo !== 'ok' && fim.motivo !== 'falhou') return false;
  return fim.codigo !== null && linhasDepois > linhasAntes;
}

/** O `taskkill` que mata o processo e os filhos, pelo caminho absoluto da pasta do Windows. */
export function comandoCancelar(pid: number, raizDoSistema: string | undefined = process.env.SystemRoot): { exe: string; args: string[] } {
  const raiz = raizLocal(raizDoSistema, 'C:\\Windows');
  return { exe: path.win32.join(raiz, 'System32', 'taskkill.exe'), args: ['/PID', String(pid), '/T', '/F'] };
}

/**
 * Mata a árvore do processo (`taskkill /PID <pid> /T /F`); se o taskkill nem abrir, ou sair com erro,
 * o `kill` do Node como segunda tentativa.
 */
export function matarArvore(filho: ChildProcess, criar: typeof spawnNode = spawnNode): void {
  if (filho.pid === undefined) return;
  const { exe, args } = comandoCancelar(filho.pid);
  try {
    const taskkill = criar(exe, args, { windowsHide: true, stdio: 'ignore', shell: false });
    taskkill.once('error', () => filho.kill());
    taskkill.once('close', (codigo: number | null) => {
      if (codigo !== 0) filho.kill();
    });
  } catch {
    filho.kill();
  }
}

/**
 * O mesmo `taskkill /T /F`, mas esperando ele terminar (até 5 s). Pro app fechando: um taskkill
 * assíncrono morreria junto com o app antes de percorrer a árvore do FurMark.
 */
export function matarArvoreAgora(pid: number, criarSync: typeof spawnSyncNode = spawnSyncNode): void {
  const { exe, args } = comandoCancelar(pid);
  try {
    criarSync(exe, args, { windowsHide: true, stdio: 'ignore', shell: false, timeout: 5000 });
  } catch {
    // O app está fechando: não há o que fazer além de tentar.
  }
}

export interface OpcoesExecucao {
  timeoutMs: number;
  sinal?: AbortSignal;
  cwd?: string;
  spawn?: typeof spawnNode;
  /** Mata o processo e os filhos (padrão: `matarArvore`). */
  matar?: (filho: ChildProcess) => void;
  /** Espera depois de mandar matar (padrão: `FOLGA_MATAR_MS`). */
  folgaMs?: number;
  /** O processo abriu (main.ts guarda o pid pra matar a árvore ao fechar o app). */
  aoAbrir?: (filho: ChildProcess) => void;
}

/** Roda um executável com argumentos fixos, sem shell, com tempo limite e cancelamento. Nunca lança. */
export function executar(exe: string, args: readonly string[], o: OpcoesExecucao): Promise<FimExecucao> {
  const criar = o.spawn ?? spawnNode;
  const matar = o.matar ?? ((f: ChildProcess) => matarArvore(f));
  // v1.5.0: já cancelado antes de começar: nem abre o processo.
  if (o.sinal?.aborted) return Promise.resolve({ codigo: null, motivo: 'cancelado' });
  return new Promise((resolver) => {
    let motivo: FimExecucao['motivo'] | null = null;
    let filho: ChildProcess;
    try {
      filho = criar(exe, [...args], { cwd: o.cwd, windowsHide: false, shell: false, stdio: 'ignore' });
    } catch {
      resolver({ codigo: null, motivo: 'falhou' });
      return;
    }
    o.aoAbrir?.(filho);
    let terminou = false;
    let folga: ReturnType<typeof setTimeout> | undefined;
    const terminar = (codigo: number | null, erro = false) => {
      if (terminou) return;
      terminou = true;
      clearTimeout(relogio);
      clearTimeout(folga);
      o.sinal?.removeEventListener('abort', aoAbortar);
      resolver({ codigo, motivo: motivo ?? (erro || codigo !== 0 ? 'falhou' : 'ok') });
    };
    const parar = (porque: 'tempo' | 'cancelado') => {
      if (motivo || terminou) return;
      motivo = porque;
      matar(filho);
      // Se o processo não fechar nem depois de mandar matar, a execução termina do mesmo jeito.
      if (!terminou) folga = setTimeout(() => terminar(null), o.folgaMs ?? FOLGA_MATAR_MS);
    };
    function aoAbortar() {
      parar('cancelado');
    }
    filho.once('error', () => terminar(null, true));
    filho.once('close', (codigo: number | null) => terminar(codigo));
    // Só os eventos e os relógios chamam `terminar`/`parar`, então `relogio` já existe quando rodam.
    const relogio = setTimeout(() => parar('tempo'), o.timeoutMs);
    if (o.sinal?.aborted) aoAbortar();
    else o.sinal?.addEventListener('abort', aoAbortar, { once: true });
  });
}

/* ------------------------------------------------------------------ */
/* O teste inteiro                                                     */
/* ------------------------------------------------------------------ */

/** O arquivo de pontuações depois de um teste concluído (no formato de um arquivo achado). */
export interface ScoresDoFurmark {
  caminho: string;
  nome: string;
  modificadoEm: string;
  tamanho: number;
}

export type ResultadoFurmark =
  | { ok: true; arquivo: ScoresDoFurmark }
  | { ok: false; motivo: 'sem-furmark' | 'cancelado' | 'falhou' | 'tempo' };

/**
 * Roda o FurMark 2 achado na lista fixa e confere o `_scores.csv`. `exe` vem de `acharFurmark` (quem
 * chama não escolhe o caminho).
 */
export async function rodarFurmark(
  exe: string | null,
  o: Omit<OpcoesExecucao, 'timeoutMs' | 'cwd'> & { timeoutMs?: number } = {},
): Promise<ResultadoFurmark> {
  if (!exe) return { ok: false, motivo: 'sem-furmark' };
  const scores = scoresDoFurmark(exe);
  const antes = linhasDoArquivo(scores);
  const fim = await executar(exe, ARGS_FURMARK, { ...o, timeoutMs: o.timeoutMs ?? TEMPO_LIMITE_FURMARK, cwd: path.dirname(exe) });
  if (!furmarkConcluiu(fim, antes, linhasDoArquivo(scores))) {
    return { ok: false, motivo: fim.motivo === 'cancelado' || fim.motivo === 'tempo' ? fim.motivo : 'falhou' };
  }
  try {
    const info = fs.statSync(scores);
    return {
      ok: true,
      arquivo: { caminho: scores, nome: ARQUIVO_SCORES, modificadoEm: info.mtime.toISOString(), tamanho: info.size },
    };
  } catch {
    return { ok: false, motivo: 'falhou' };
  }
}
