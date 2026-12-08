/**
 * Benchmarks automáticos (v0.9.0): baixar o Blender Benchmark (launcher oficial de linha de
 * comando), rodar o Blender e o FurMark 2 com argumentos fixos e ler o resultado. O renderer só
 * manda o id do teste; caminho e argumentos saem daqui. Sem `import` de 'electron', pra rodar no
 * Vitest: o `spawn` e o `fetch` entram por parâmetro.
 */
import { spawn as spawnNode, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { BackendBlender } from '../src/domain/referencias';
import { caminhoDoPowershell } from './pecas';

/** O launcher oficial (a versão e o hash da página de metadados do Blender Open Data). */
export const LAUNCHER = {
  versao: '3.3.0',
  url: 'https://download.blender.org/release/BlenderBenchmark2.0/launcher/benchmark-launcher-cli-3.3.0-windows.zip',
  bytes: 7_755_878,
  sha256Zip: '3f00bb68915800f14ddad6877083544aa25c56aac252b77b161bf7962ee67dde',
  sha256Exe: '9d01636a9f9cf2386289bc4ab0cf1be9cd88b65097f0664066d519a197aee236',
  exe: 'benchmark-launcher-cli.exe',
} as const;

/** A versão e as cenas da base de referências (`src/data/referencias/blender-opendata.json`). */
export const VERSAO_BLENDER = '4.5.0';
export const CENAS = ['monster', 'junkshop', 'classroom'] as const;

/** Teto de cada etapa: o download do Blender (~930 MB no disco) e as 3 cenas são as mais longas. */
export const TEMPO_LIMITE = { baixar: 30 * 60_000, rodarBlender: 20 * 60_000, furmark: 3 * 60_000 } as const;

export type IdExecutavel = 'blenderCpu' | 'blenderGpu' | 'furmark2';
export const IDS_EXECUTAVEIS: readonly IdExecutavel[] = ['blenderCpu', 'blenderGpu', 'furmark2'];

/** Argumentos fixos do FurMark 2: o protocolo da bateria (OpenGL, 1920×1080 em tela cheia, 60 s, com pontuação). */
export const ARGS_FURMARK = ['--demo', 'furmark-gl', '--width', '1920', '--height', '1080', '--fullscreen', '--max-time', '60', '--benchmark', '--no-score-box'];

export const argsBlender = {
  baixarBlender: () => ['blender', 'download', VERSAO_BLENDER],
  baixarCenas: () => ['scenes', 'download', '--blender-version', VERSAO_BLENDER, ...CENAS],
  dispositivos: () => ['devices', '--blender-version', VERSAO_BLENDER],
  rodar: (backend: BackendBlender) => ['benchmark', '--blender-version', VERSAO_BLENDER, '--device-type', backend, '--json', ...CENAS],
};

/* ------------------------------------------------------------------ */
/* Leitura das saídas                                                  */
/* ------------------------------------------------------------------ */

/** O backend de GPU do PC, pela lista do `devices` ("nome<TAB>TIPO" por linha): OptiX, HIP ou oneAPI. */
export function backendGpuDe(saida: string): { backend: BackendBlender; dispositivo: string } | null {
  const linhas = saida
    .split(/\r?\n/)
    .map((l) => l.split('\t').map((x) => x.trim()))
    .filter((p) => p.length >= 2 && p[0]);
  for (const backend of ['OPTIX', 'HIP', 'ONEAPI'] as const) {
    const achada = linhas.find((p) => p[1] === backend);
    if (achada) return { backend, dispositivo: achada[0]! };
  }
  return null;
}

export interface ResultadoBlender {
  versaoBlender: string;
  backend: BackendBlender;
  dispositivo: string;
  /** Amostras por minuto de cada cena e a soma delas (a pontuação comparada com a base). */
  porCena: Record<(typeof CENAS)[number], number>;
  pontuacao: number;
}

type Objeto = Record<string, unknown>;
const ehObjeto = (v: unknown): v is Objeto => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Lê o JSON do `benchmark --json`. O launcher escreve outras linhas antes; o JSON é a lista que
 * começa numa linha só com "[". Recusa resultado sem as 3 cenas, de outra versão ou com mais de um
 * dispositivo: não seria comparável com a base.
 */
export function lerResultadoBlender(saida: string): { ok: true; resultado: ResultadoBlender } | { ok: false; erro: string } {
  // O JSON começa em "[" seguido do primeiro objeto. Não exige começo de linha: a barra de progresso
  // do launcher (na saída de erro, sem quebra de linha no fim) pode chegar grudada antes do "[".
  const inicio = saida.search(/\[\s*\{\s*"timestamp"/);
  const fim = saida.lastIndexOf(']');
  if (inicio < 0 || fim < inicio) return { ok: false, erro: 'O Blender Benchmark terminou sem mandar o resultado.' };
  let lista: unknown;
  try {
    lista = JSON.parse(saida.slice(inicio, fim + 1));
  } catch {
    return { ok: false, erro: 'O resultado do Blender Benchmark veio num formato que o app não reconhece.' };
  }
  if (!Array.isArray(lista)) return { ok: false, erro: 'O resultado do Blender Benchmark veio num formato que o app não reconhece.' };
  const porCena: Partial<Record<string, number>> = {};
  let backend: string | undefined;
  let dispositivo: string | undefined;
  let versao: string | undefined;
  for (const item of lista) {
    if (!ehObjeto(item)) continue;
    const cena = ehObjeto(item.scene) ? item.scene.label : undefined;
    const info = ehObjeto(item.device_info) ? item.device_info : {};
    const nomes = [...new Set((Array.isArray(info.compute_devices) ? info.compute_devices : []).map((c) => (ehObjeto(c) ? String(c.name).replace(/\s+/g, ' ').trim() : '')))];
    const spm = ehObjeto(item.stats) ? item.stats.samples_per_minute : undefined;
    const v = ehObjeto(item.blender_version) ? item.blender_version.version : undefined;
    if (typeof cena !== 'string' || typeof spm !== 'number' || !(spm > 0) || nomes.length !== 1) {
      return { ok: false, erro: 'O Blender Benchmark rodou em mais de um dispositivo ou sem pontuação: o resultado não dá pra comparar.' };
    }
    if ((backend && backend !== info.device_type) || (dispositivo && dispositivo !== nomes[0])) {
      return { ok: false, erro: 'As cenas rodaram em dispositivos diferentes: o resultado não dá pra comparar.' };
    }
    backend = String(info.device_type);
    dispositivo = nomes[0];
    versao = String(v);
    porCena[cena] = spm;
  }
  if (versao !== VERSAO_BLENDER) return { ok: false, erro: `O resultado é de outra versão do Blender (precisa ser a ${VERSAO_BLENDER}).` };
  if (!CENAS.every((c) => typeof porCena[c] === 'number')) return { ok: false, erro: 'Faltou alguma das 3 cenas no resultado.' };
  if (!['CPU', 'OPTIX', 'HIP', 'ONEAPI'].includes(backend ?? '')) return { ok: false, erro: 'O Blender rodou num modo que a base não tem.' };
  const cenas = Object.fromEntries(CENAS.map((c) => [c, porCena[c]!])) as ResultadoBlender['porCena'];
  return {
    ok: true,
    resultado: {
      versaoBlender: versao,
      backend: backend as BackendBlender,
      dispositivo: dispositivo!,
      porCena: cenas,
      pontuacao: Math.round(CENAS.reduce((t, c) => t + cenas[c], 0) * 100) / 100,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Execução                                                            */
/* ------------------------------------------------------------------ */

export type FimExecucao = { codigo: number | null; saida: string; motivo: 'ok' | 'tempo' | 'cancelado' | 'falhou' };

/**
 * Progresso de uma etapa de download do launcher, que não informa porcentagem: pelo quanto a pasta
 * de dados cresceu em relação ao tamanho esperado. Fica entre `de` e um pouco antes de `ate`.
 */
export function fracaoDoDownload(bytesAgora: number, bytesInicio: number, bytesEsperados: number, de: number, ate: number): number {
  const parte = bytesEsperados > 0 ? (bytesAgora - bytesInicio) / bytesEsperados : 0;
  return de + Math.min(Math.max(parte, 0), 1) * (ate - 0.01 - de);
}

/**
 * O FurMark 2 sai com código 1 mesmo depois de um teste completo. Vale como concluído quando saiu
 * sozinho (nem tempo esgotado nem cancelado) e gravou uma linha nova no _scores.csv.
 */
export function furmarkConcluiu(fim: FimExecucao, linhasAntes: number, linhasDepois: number): boolean {
  if (fim.motivo === 'ok') return true;
  return fim.motivo === 'falhou' && fim.codigo !== null && linhasDepois > linhasAntes;
}

export interface OpcoesExecucao {
  timeoutMs: number;
  sinal?: AbortSignal;
  /** Ambiente do processo; o launcher guarda o Blender e as cenas no %LOCALAPPDATA% dele. */
  env?: NodeJS.ProcessEnv;
  cwd?: string;
  aoLinha?: (linha: string) => void;
  spawn?: typeof spawnNode;
  /** Mata o processo e os filhos (o launcher abre o Blender). */
  matar?: (filho: ChildProcess) => void;
}

const TETO_SAIDA = 4 * 1024 * 1024;

/** taskkill pelo caminho absoluto (o mesmo cuidado do PowerShell em pecas.ts). */
export function matarArvore(filho: ChildProcess, raiz: string | undefined = process.env.SystemRoot): void {
  if (filho.pid === undefined) return;
  // A pasta System32 da raiz do Windows (três níveis acima do powershell.exe).
  const system32 = path.win32.dirname(path.win32.dirname(path.win32.dirname(caminhoDoPowershell(raiz))));
  const taskkill = path.win32.join(system32, 'taskkill.exe');
  try {
    spawnNode(taskkill, ['/PID', String(filho.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
  } catch {
    filho.kill();
  }
}

/** Roda um executável com argumentos fixos, sem shell, com tempo limite e cancelamento. Nunca lança. */
export function executar(exe: string, args: readonly string[], o: OpcoesExecucao): Promise<FimExecucao> {
  const criar = o.spawn ?? spawnNode;
  const matar = o.matar ?? ((f: ChildProcess) => matarArvore(f));
  return new Promise((resolver) => {
    let saida = '';
    let resto = '';
    let motivo: FimExecucao['motivo'] | null = null;
    let filho: ChildProcess;
    try {
      filho = criar(exe, [...args], { cwd: o.cwd, env: o.env, windowsHide: true, shell: false, stdio: ['ignore', 'pipe', 'pipe'] });
    } catch {
      resolver({ codigo: null, saida: '', motivo: 'falhou' });
      return;
    }
    const parar = (porque: 'tempo' | 'cancelado') => {
      if (motivo) return;
      motivo = porque;
      matar(filho);
    };
    const relogio = setTimeout(() => parar('tempo'), o.timeoutMs);
    const aoAbortar = () => parar('cancelado');
    if (o.sinal?.aborted) aoAbortar();
    o.sinal?.addEventListener('abort', aoAbortar, { once: true });
    const juntar = (pedaco: Buffer) => {
      const texto = pedaco.toString('utf8');
      if (saida.length < TETO_SAIDA) saida += texto;
      const linhas = (resto + texto).split(/\r?\n|\r/);
      resto = linhas.pop() ?? '';
      for (const l of linhas) if (l.trim()) o.aoLinha?.(l);
    };
    filho.stdout?.on('data', juntar);
    filho.stderr?.on('data', juntar);
    const terminar = (codigo: number | null, falhou = false) => {
      clearTimeout(relogio);
      o.sinal?.removeEventListener('abort', aoAbortar);
      if (resto.trim()) o.aoLinha?.(resto);
      resto = '';
      resolver({ codigo, saida, motivo: motivo ?? (falhou || codigo !== 0 ? 'falhou' : 'ok') });
    };
    filho.once('error', () => terminar(null, true));
    filho.once('close', (codigo) => terminar(codigo));
  });
}

/* ------------------------------------------------------------------ */
/* Download do launcher                                                */
/* ------------------------------------------------------------------ */

export function sha256De(arquivo: string): string {
  return createHash('sha256').update(fs.readFileSync(arquivo)).digest('hex');
}

/** O launcher já baixado e conferido nessa pasta? */
export function launcherPronto(pasta: string): string | null {
  const exe = path.join(pasta, LAUNCHER.exe);
  try {
    return fs.existsSync(exe) && sha256De(exe) === LAUNCHER.sha256Exe ? exe : null;
  } catch {
    return null;
  }
}

/**
 * Baixa o zip do launcher, confere o hash, extrai com o Expand-Archive do Windows e confere o hash
 * do executável. Qualquer diferença apaga o que foi baixado. Devolve o caminho do executável.
 */
export async function baixarLauncher(
  pasta: string,
  o: {
    buscar?: typeof fetch;
    sinal?: AbortSignal;
    aoProgresso?: (fracao: number) => void;
    extrair?: (zip: string, destino: string) => Promise<boolean>;
    /** Só pra teste: o hash e o tamanho esperados (o padrão é o do launcher oficial). */
    oficial?: { sha256Zip: string; bytes: number };
  },
): Promise<{ ok: true; exe: string } | { ok: false; erro: string }> {
  const pronto = launcherPronto(pasta);
  if (pronto) return { ok: true, exe: pronto };
  fs.mkdirSync(pasta, { recursive: true });
  const oficial = o.oficial ?? LAUNCHER;
  const parcial = path.join(pasta, 'launcher.zip.part');
  // O Expand-Archive só aceita arquivo terminado em .zip: o download vira .zip depois de conferido.
  const zip = path.join(pasta, 'launcher.zip');
  const limpar = () => {
    fs.rmSync(parcial, { force: true });
    fs.rmSync(zip, { force: true });
  };
  try {
    const resposta = await (o.buscar ?? fetch)(LAUNCHER.url, { signal: o.sinal });
    if (!resposta.ok || !resposta.body) return { ok: false, erro: 'O site do Blender não respondeu. Confira a internet e tente de novo.' };
    const arquivo = fs.createWriteStream(parcial);
    let recebidos = 0;
    for await (const pedaco of resposta.body as AsyncIterable<Uint8Array>) {
      recebidos += pedaco.byteLength;
      if (recebidos > oficial.bytes * 2) throw new Error('grande demais');
      arquivo.write(pedaco);
      o.aoProgresso?.(Math.min(1, recebidos / oficial.bytes));
    }
    await new Promise<void>((ok, falha) => arquivo.end((e?: Error | null) => (e ? falha(e) : ok())));
  } catch {
    limpar();
    return { ok: false, erro: o.sinal?.aborted ? 'Download cancelado.' : 'O download do Blender Benchmark falhou. Confira a internet e tente de novo.' };
  }
  if (sha256De(parcial) !== oficial.sha256Zip) {
    limpar();
    return { ok: false, erro: 'O arquivo baixado não bate com o oficial do Blender. Nada foi instalado.' };
  }
  fs.renameSync(parcial, zip);
  const extraiu = await (o.extrair ?? extrairZip)(zip, pasta);
  limpar();
  const exe = launcherPronto(pasta);
  if (!extraiu || !exe) {
    fs.rmSync(path.join(pasta, LAUNCHER.exe), { force: true });
    return { ok: false, erro: 'Não deu pra abrir o arquivo do Blender Benchmark. Nada foi instalado.' };
  }
  return { ok: true, exe };
}

/** Texto entre aspas simples do PowerShell (aspa simples dobrada). */
export const aspasPs = (s: string) => `'${s.replace(/'/g, "''")}'`;

/** Expand-Archive do PowerShell; os caminhos são os do próprio app (pasta de dados), entre aspas simples. */
export async function extrairZip(zip: string, destino: string): Promise<boolean> {
  const comando = `Expand-Archive -LiteralPath ${aspasPs(zip)} -DestinationPath ${aspasPs(destino)} -Force`;
  const fim = await executar(caminhoDoPowershell(), ['-NoProfile', '-NonInteractive', '-Command', comando], { timeoutMs: 60_000 });
  return fim.motivo === 'ok';
}
