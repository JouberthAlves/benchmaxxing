/**
 * Bateria Blender rodando pelo app (v0.12.0, adiantada no PC de trabalho em 2026-12-10). O app roda o
 * `benchmark-launcher-cli.exe` (Blender Benchmark 3.3.0) com argumentos montados só de constantes, sem
 * shell, uma cena por execução, com tempo limite e cancelamento (matando a árvore, porque o launcher
 * não mata o `blender.exe`). Nunca `--submit` nem `authenticate`. Sem `import` de 'electron', pra rodar
 * no Vitest: o `spawn`, o `fetch` e a conferência de arquivo entram por parâmetro. O launcher em si o app
 * baixa (`baixarLauncher`) só depois do "sim" da pessoa. Spec: `_spec/v0.12.0-blender.md`, seções 2, 10
 * e 13b.
 */
import { spawn as spawnNode, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  CENAS_BLENDER,
  VERSAO_BLENDER,
  type AlvoBlender,
  type CenaBlender,
  type TipoDispositivoGpu,
} from '../src/domain/blender/tipos';
import { FOLGA_MATAR_MS, matarArvore } from './benchs';

/** O executável de linha de comando do zip oficial do launcher pra Windows. */
export const NOME_LAUNCHER = 'benchmark-launcher-cli.exe';

/** A versão do launcher com que os argumentos e as mensagens foram montados (a conferir no PC de casa). */
export const VERSAO_LAUNCHER_TESTADA = '3.3.0';

/** Teto de uma cena: aquecimento, render de até 30 s e as duas aberturas do Blender (a medir de verdade). */
export const TEMPO_LIMITE_CENA_MS = 10 * 60_000;

/** Teto de cada download (Blender ~400 MB, cenas ~500 MB) em internet lenta. */
export const TEMPO_LIMITE_DOWNLOAD_MS = 2 * 60 * 60_000;

/** Quanto do stdout guardar (o JSON do launcher tem poucos KB): passou disso, a execução falhou. */
export const LIMITE_STDOUT_PADRAO = 4 * 1024 * 1024;

/** Quanto do fim do stderr guardar (a barra de progresso não tem quebra de linha e cresce sem parar). */
export const LIMITE_STDERR = 64 * 1024;

/** Tamanho máximo do nome da placa de vídeo passado em `--device-name`. */
export const MAX_NOME_DISPOSITIVO = 200;

/** Os `--device-type` que a bateria usa (nunca CUDA nem METAL). */
const TIPOS_BATERIA: readonly string[] = ['CPU', 'OPTIX', 'HIP', 'ONEAPI'];

/* ------------------------------------------------------------------ */
/* Onde fica o launcher                                                */
/* ------------------------------------------------------------------ */

/** O único lugar onde o app procura o launcher: `<userData>\blender\benchmark-launcher-cli.exe`. */
export function caminhoLauncher(userData: string): string {
  return path.win32.join(userData, 'blender', NOME_LAUNCHER);
}

/** O launcher na pasta fixa do app, ou null se ele não está lá. */
export function acharLauncher(userData: string, existe: (caminho: string) => boolean = ehArquivo): string | null {
  const caminho = caminhoLauncher(userData);
  return existe(caminho) ? caminho : null;
}

function ehArquivo(caminho: string): boolean {
  try {
    return fs.statSync(caminho).isFile();
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Argumentos (só de constantes)                                       */
/* ------------------------------------------------------------------ */

/** Nenhum argumento pode enviar resultado nem pedir login no Open Data. */
function temArgumentoProibido(args: readonly string[]): boolean {
  return args.some((a) => /submit|authenticate/i.test(a));
}

/** Caractere de controle (C0, DEL ou C1): nunca vai num argumento. */
function temControle(texto: string): boolean {
  for (const c of texto) {
    const codigo = c.codePointAt(0) ?? 0;
    if (codigo < 0x20 || (codigo >= 0x7f && codigo <= 0x9f)) return true;
  }
  return false;
}

/**
 * Caracteres de verdade (pontos de código, não unidades UTF-16: um emoji conta 1), como o `temControle`
 * percorre. Para de contar logo depois do máximo, pra um texto enorme não custar nada.
 */
function contarCaracteres(texto: string): number {
  let n = 0;
  let i = 0;
  while (i < texto.length && n <= MAX_NOME_DISPOSITIVO) {
    i += (texto.codePointAt(i) ?? 0) > 0xffff ? 2 : 1;
    n++;
  }
  return n;
}

/** `--version` → `benchmark-launcher-cli version 3.3.0`. */
export function argsVersao(): string[] {
  return ['--version'];
}

/** `blender download 4.5.0` (~400 MB). */
export function argsBaixarBlender(): string[] {
  return ['blender', 'download', VERSAO_BLENDER];
}

/** `scenes --blender-version 4.5.0 download monster junkshop classroom` (~500 MB). */
export function argsBaixarCenas(): string[] {
  return ['scenes', '--blender-version', VERSAO_BLENDER, 'download', ...CENAS_BLENDER];
}

/** `devices --blender-version 4.5.0`: uma linha por dispositivo, `nome<TAB>tipo`. */
export function argsDispositivos(): string[] {
  return ['devices', '--blender-version', VERSAO_BLENDER];
}

/**
 * `benchmark <cena> --blender-version 4.5.0 --device-type <tipo> [--device-name <nome>] --json --verbosity 1`.
 * CPU nunca leva nome; GPU exige o nome exato da lista do `devices` (não vazio, até 200 caracteres,
 * sem caractere de controle). Cena, tipo ou nome fora disso lança erro (é erro de quem chama).
 */
export function argsBenchmark(cena: CenaBlender, tipo: 'CPU' | TipoDispositivoGpu, nomeDispositivo?: string): string[] {
  if (!(CENAS_BLENDER as readonly string[]).includes(cena)) throw new Error(`Cena do Blender desconhecida: ${String(cena)}`);
  if (!TIPOS_BATERIA.includes(tipo)) throw new Error(`Tipo de dispositivo fora da bateria: ${String(tipo)}`);
  const args = ['benchmark', cena, '--blender-version', VERSAO_BLENDER, '--device-type', tipo];
  if (tipo === 'CPU') {
    if (nomeDispositivo !== undefined) throw new Error('O render na CPU não leva nome de dispositivo.');
  } else {
    if (typeof nomeDispositivo !== 'string' || nomeDispositivo.trim() === '') {
      throw new Error('O render na placa de vídeo precisa do nome do dispositivo.');
    }
    if (contarCaracteres(nomeDispositivo) > MAX_NOME_DISPOSITIVO) throw new Error('Nome de dispositivo comprido demais.');
    if (temControle(nomeDispositivo)) throw new Error('Nome de dispositivo com caractere de controle.');
    if (nomeDispositivo.startsWith('-')) throw new Error('Nome de dispositivo começando com "-".');
    args.push('--device-name', nomeDispositivo);
  }
  args.push('--json', '--verbosity', '1');
  if (temArgumentoProibido(args)) throw new Error('Argumento proibido no launcher do Blender.');
  return args;
}

/* ------------------------------------------------------------------ */
/* Execução                                                            */
/* ------------------------------------------------------------------ */

/** O fim de uma execução do launcher, com o stdout (até o limite) e o fim do stderr. */
export interface SaidaLauncher {
  codigo: number | null;
  /** `ok` só com código 0 e o stdout inteiro guardado. */
  motivo: 'ok' | 'tempo' | 'cancelado' | 'falhou';
  stdout: string;
  stderr: string;
  /** Hora do `spawn`. */
  inicio: Date;
  /** Hora do fechamento (ou da desistência depois de mandar matar). */
  fim: Date;
}

export interface OpcoesLauncher {
  timeoutMs: number;
  sinal?: AbortSignal;
  spawn?: typeof spawnNode;
  /** Mata o processo e os filhos (padrão: `matarArvore` do `benchs.ts`). */
  matar?: (filho: ChildProcess) => void;
  /** Espera depois de mandar matar (padrão: `FOLGA_MATAR_MS`). */
  folgaMs?: number;
  /** O processo abriu (o main guarda o pid pra matar a árvore ao fechar o app). */
  aoAbrir?: (filho: ChildProcess) => void;
  env?: NodeJS.ProcessEnv;
  /** Bytes do stdout a guardar (padrão: `LIMITE_STDOUT_PADRAO`). */
  limiteStdout?: number;
}

function paraBuffer(dado: unknown): Buffer {
  return Buffer.isBuffer(dado) ? dado : Buffer.from(String(dado));
}

/**
 * Roda o launcher com argumentos fixos, sem shell, com tempo limite e cancelamento. Guarda o stdout até
 * o limite (passou: `falhou`) e só o fim do stderr. Argumento com submit/authenticate: `falhou` sem
 * abrir o processo. Nunca lança.
 */
export function executarLauncher(exe: string, args: readonly string[], o: OpcoesLauncher): Promise<SaidaLauncher> {
  return executarProcesso(exe, args, o, temArgumentoProibido(args));
}

/**
 * O miolo do `executarLauncher`, também usado pro `tar.exe` do `baixarLauncher`, que roda dentro da
 * pasta do launcher (`cwd` próprio) e cujos argumentos não passam pela conferência de
 * submit/authenticate (essa é só pros argumentos do launcher). `cwd` padrão: a pasta do exe.
 */
function executarProcesso(
  exe: string,
  args: readonly string[],
  o: OpcoesLauncher,
  recusar: boolean,
  cwd: string = path.dirname(exe),
): Promise<SaidaLauncher> {
  const criar = o.spawn ?? spawnNode;
  const matar = o.matar ?? ((f: ChildProcess) => matarArvore(f));
  const limite = o.limiteStdout ?? LIMITE_STDOUT_PADRAO;
  return new Promise((resolver) => {
    const pedacos: Buffer[] = [];
    let guardado = 0;
    let estourou = false;
    let fimDoErro = Buffer.alloc(0);
    let inicio = new Date();
    const montar = (codigo: number | null, motivo: SaidaLauncher['motivo']): SaidaLauncher => ({
      codigo,
      motivo,
      stdout: Buffer.concat(pedacos).toString('utf8'),
      stderr: fimDoErro.toString('utf8'),
      inicio,
      fim: new Date(),
    });
    if (recusar) {
      resolver(montar(null, 'falhou'));
      return;
    }
    if (o.sinal?.aborted) {
      resolver(montar(null, 'cancelado'));
      return;
    }
    let motivo: 'tempo' | 'cancelado' | null = null;
    let filho: ChildProcess;
    try {
      inicio = new Date();
      filho = criar(exe, [...args], {
        cwd,
        windowsHide: true,
        shell: false,
        stdio: ['ignore', 'pipe', 'pipe'],
        ...(o.env ? { env: o.env } : {}),
      });
    } catch {
      resolver(montar(null, 'falhou'));
      return;
    }
    try {
      o.aoAbrir?.(filho);
    } catch {
      // Quem chama não pode derrubar a execução: o processo já abriu e precisa ser acompanhado até fechar.
    }
    // Os dois canais são sempre esvaziados (um pipe cheio travaria o launcher).
    filho.stdout?.on('data', (dado: unknown) => {
      if (estourou) return;
      const pedaco = paraBuffer(dado);
      if (guardado + pedaco.length > limite) {
        pedacos.push(pedaco.subarray(0, limite - guardado));
        guardado = limite;
        estourou = true;
        return;
      }
      pedacos.push(pedaco);
      guardado += pedaco.length;
    });
    filho.stderr?.on('data', (dado: unknown) => {
      const junto = Buffer.concat([fimDoErro, paraBuffer(dado)]);
      fimDoErro = junto.length > LIMITE_STDERR ? junto.subarray(junto.length - LIMITE_STDERR) : junto;
    });
    let terminou = false;
    let folga: ReturnType<typeof setTimeout> | undefined;
    const terminar = (codigo: number | null, erro = false) => {
      if (terminou) return;
      terminou = true;
      clearTimeout(relogio);
      clearTimeout(folga);
      o.sinal?.removeEventListener('abort', aoAbortar);
      resolver(montar(codigo, motivo ?? (erro || estourou || codigo !== 0 ? 'falhou' : 'ok')));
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
    // O sinal pode ter sido abortado depois da conferência lá de cima (no `aoAbrir`, por exemplo), e um
    // ouvinte posto num sinal já abortado nunca dispara.
    if (o.sinal?.aborted) aoAbortar();
    else o.sinal?.addEventListener('abort', aoAbortar, { once: true });
  });
}

/* ------------------------------------------------------------------ */
/* Falhas                                                              */
/* ------------------------------------------------------------------ */

export type FalhaBlender =
  | 'launcher-desatualizado'
  | 'sem-internet'
  | 'arquivos-faltando'
  | 'versao-indisponivel'
  | 'cena-falhou'
  | 'tempo'
  | 'cancelado'
  | 'desconhecida';

/**
 * O que deu errado numa execução, pelas mensagens do launcher no stderr; null quando deu certo.
 * Código 0 com o resultado no stdout vale como certo antes das mensagens: o progresso de uma cena boa
 * pode falar de "metadata" ou "timeout", e isso não pode virar "sem internet" (que para a bateria).
 */
export function classificarFalha(s: SaidaLauncher): FalhaBlender | null {
  if (s.motivo === 'cancelado') return 'cancelado';
  if (s.motivo === 'tempo') return 'tempo';
  if (s.motivo === 'ok' && s.stdout.includes('[')) return null;
  const erro = s.stderr;
  if (/launcher.*not supported/i.test(erro)) return 'launcher-desatualizado';
  if (/seems to be broken|clear_cache/i.test(erro)) return 'arquivos-faltando';
  if (/version.*not found/i.test(erro)) return 'versao-indisponivel';
  if (/did not receive benchmark json data/i.test(erro)) return 'cena-falhou';
  if (/communicat|metadata|no such host|dial tcp|connection refused|timeout/i.test(erro)) return 'sem-internet';
  return 'desconhecida';
}

const TEXTOS_FALHA: Readonly<Record<FalhaBlender, string>> = {
  'launcher-desatualizado': 'A Blender lançou um launcher novo e este parou de funcionar. Atualize o Benchmaxxing.',
  'sem-internet':
    'O launcher do Blender não conseguiu falar com o servidor do Open Data. Confira a internet e tente de novo.',
  'arquivos-faltando': 'Faltam arquivos do Blender ou das cenas. Prepare o Blender de novo e tente outra vez.',
  'versao-indisponivel': `O servidor do Open Data não oferece mais o Blender ${VERSAO_BLENDER}. Atualize o Benchmaxxing.`,
  'cena-falhou': 'O Blender fechou antes de terminar a cena. Costuma ser falta de memória de vídeo ou driver antigo.',
  tempo: 'O Blender passou do tempo limite e foi parado. Feche os outros programas e tente de novo.',
  cancelado: 'Você cancelou o Blender. Rode de novo quando quiser.',
  desconhecida: 'O launcher do Blender falhou sem dizer o motivo. Tente de novo; se repetir, reinicie o PC.',
};

/** Frase curta em português dizendo o que deu errado e o que fazer. */
export function textoDaFalha(f: FalhaBlender): string {
  return TEXTOS_FALHA[f];
}

/** A versão no `--version` (`benchmark-launcher-cli version 3.3.0` → `3.3.0`), ou null. */
export function lerVersaoLauncher(stdout: string): string | null {
  return /version\s+(\d+\.\d+\.\d+)/.exec(stdout)?.[1] ?? null;
}

/* ------------------------------------------------------------------ */
/* Preparo (downloads)                                                 */
/* ------------------------------------------------------------------ */

export type OpcoesPreparo = Omit<OpcoesLauncher, 'timeoutMs'> & { timeoutMs?: number };

/** Download: vale o código 0 (não há JSON no stdout); o resto é classificado pelas mensagens. */
function falhaDoDownload(s: SaidaLauncher): FalhaBlender | null {
  return s.motivo === 'ok' ? null : (classificarFalha(s) ?? 'desconhecida');
}

/**
 * Baixa o Blender 4.5.0 e as 3 cenas (~900 MB), cada um com `TEMPO_LIMITE_DOWNLOAD_MS`; para no
 * primeiro erro. Só chamar depois de a pessoa confirmar o download.
 */
export async function prepararBlender(
  exe: string,
  o: OpcoesPreparo = {},
): Promise<{ ok: true } | { ok: false; falha: FalhaBlender }> {
  for (const args of [argsBaixarBlender(), argsBaixarCenas()]) {
    const saida = await executarLauncher(exe, args, { ...o, timeoutMs: o.timeoutMs ?? TEMPO_LIMITE_DOWNLOAD_MS });
    const falha = falhaDoDownload(saida);
    if (falha) return { ok: false, falha };
  }
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Download do launcher (decisão 2 da seção 13b)                       */
/* ------------------------------------------------------------------ */

/**
 * O zip oficial do launcher 3.3.0 pra Windows (endereço e tamanho a conferir no PC de casa). A
 * integridade fica com o próprio launcher: ele confere o próprio SHA-256 com o servidor e se recusa a
 * rodar se não bater.
 */
export const URL_LAUNCHER =
  'https://download.blender.org/release/BlenderBenchmark2.0/launcher/benchmark-launcher-cli-3.3.0-windows.zip';

/** O nome do zip enquanto ele está na pasta do app (apagado depois de extrair). */
export const NOME_ZIP_LAUNCHER = 'launcher.zip';

/** Teto do download do zip (~7,8 MB; generoso pra internet lenta). */
export const TEMPO_LIMITE_LAUNCHER_MS = 10 * 60_000;

/** Teto de extrair o zip e de rodar o `--version` (que busca os metadados no servidor). */
export const TEMPO_LIMITE_EXTRAIR_MS = 2 * 60_000;
export const TEMPO_LIMITE_VERSAO_MS = 2 * 60_000;

/** Maior zip aceito: bem acima dos ~7,8 MB; passou disso, não é o launcher (e não enche a memória). */
export const LIMITE_ZIP_LAUNCHER = 64 * 1024 * 1024;

/** A pasta fixa do launcher no app: `<userData>\blender`. */
export function pastaLauncher(userData: string): string {
  return path.win32.join(userData, 'blender');
}

/** Onde o zip fica enquanto baixa: `<userData>\blender\launcher.zip`. */
export function caminhoZipLauncher(userData: string): string {
  return path.win32.join(pastaLauncher(userData), NOME_ZIP_LAUNCHER);
}

/** Pasta do Windows só se for caminho local absoluto (nunca de rede); senão `C:\Windows`. */
function raizDoWindows(valor: string | undefined): string {
  return valor && path.win32.isAbsolute(valor) && !/^[\\/]{2}/.test(valor) ? valor : 'C:\\Windows';
}

/**
 * `%SystemRoot%\System32\tar.exe -xf launcher.zip`, rodado dentro da pasta `destino` (`cwd`): o tar do
 * próprio Windows, pelo caminho absoluto. Nenhum caminho vai nos argumentos: o `tar.exe` (bsdtar) os
 * recebe convertidos pra página de código ANSI, e um perfil do Windows com letras fora dela (japonês,
 * grego) faria a extração falhar sempre.
 */
export function comandoExtrair(
  destino: string,
  raizDoSistema: string | undefined = process.env.SystemRoot,
): { exe: string; args: string[]; cwd: string } {
  return {
    exe: path.win32.join(raizDoWindows(raizDoSistema), 'System32', 'tar.exe'),
    args: ['-xf', NOME_ZIP_LAUNCHER],
    cwd: destino,
  };
}

export type FalhaLauncher =
  | 'em-andamento'
  | 'sem-internet'
  | 'http'
  | 'grande-demais'
  | 'tempo'
  | 'cancelado'
  | 'disco'
  | 'extrair'
  | 'sem-exe'
  | 'versao-diferente'
  | 'launcher-desatualizado'
  | 'launcher-nao-abriu';

const TEXTOS_FALHA_LAUNCHER: Readonly<Record<FalhaLauncher, string>> = {
  'em-andamento': 'O launcher do Blender já está sendo baixado. Espere terminar.',
  'sem-internet': 'Não deu pra baixar o launcher do Blender. Confira a internet e tente de novo.',
  http: 'O site da Blender não entregou o launcher. Tente de novo mais tarde; se repetir, atualize o Benchmaxxing.',
  'grande-demais': 'O arquivo baixado é grande demais pra ser o launcher e foi descartado. Atualize o Benchmaxxing.',
  tempo: 'O download do launcher passou do tempo limite e foi parado. Confira a internet e tente de novo.',
  cancelado: 'Você cancelou o download do launcher. Baixe de novo quando quiser.',
  disco: 'Não deu pra gravar o launcher na pasta do app. Confira o espaço livre no disco e tente de novo.',
  extrair: 'Não deu pra abrir o zip do launcher. Tente baixar de novo.',
  'sem-exe': 'O zip baixado não tem o launcher do Blender. Atualize o Benchmaxxing.',
  'versao-diferente': `O launcher baixado não é a versão ${VERSAO_LAUNCHER_TESTADA}, a que o app conhece. Atualize o Benchmaxxing.`,
  'launcher-desatualizado': TEXTOS_FALHA['launcher-desatualizado'],
  'launcher-nao-abriu': 'O launcher baixado não abriu. Confira se o antivírus não o bloqueou e tente de novo.',
};

/** Frase curta em português dizendo o que deu errado no download do launcher e o que fazer. */
export function textoDaFalhaLauncher(f: FalhaLauncher): string {
  return TEXTOS_FALHA_LAUNCHER[f];
}

/** Bytes baixados até agora e o total (null quando o servidor não disse o tamanho). */
export interface ProgressoDownload {
  baixados: number;
  total: number | null;
}

export interface OpcoesBaixarLauncher {
  /** O `fetch` (padrão: o global). Nos testes, um falso: nenhum teste baixa nada de verdade. */
  fetch?: typeof fetch;
  /** Teto do download do zip (padrão: `TEMPO_LIMITE_LAUNCHER_MS`). */
  timeoutMs?: number;
  sinal?: AbortSignal;
  aoProgresso?: (p: ProgressoDownload) => void;
  /** O `spawn` do `tar.exe` e do `--version`. */
  spawn?: typeof spawnNode;
  matar?: (filho: ChildProcess) => void;
  folgaMs?: number;
  aoAbrir?: (filho: ChildProcess) => void;
  /** `%SystemRoot%` (padrão: o do processo). */
  raizDoSistema?: string;
  /** Confere se o exe saiu do zip (padrão: o disco). */
  existe?: (caminho: string) => boolean;
}

export type ResultadoBaixarLauncher = { ok: true; exe: string } | { ok: false; falha: FalhaLauncher };

/** Trava do módulo: um download do launcher por vez (os dois gravariam o mesmo zip). */
let baixandoLauncher = false;

/**
 * Baixa o zip do launcher, grava em `<userData>\blender\launcher.zip`, extrai com o `tar.exe` do
 * Windows (sem shell) pra `<userData>\blender\`, apaga o zip, confere que o exe saiu e que o
 * `--version` diz `VERSAO_LAUNCHER_TESTADA`. Falhou: apaga o que baixou (o zip, o exe e o que o zip
 * criou na pasta) e devolve o motivo. Só chamar depois do "sim" da pessoa. Nunca lança.
 */
export async function baixarLauncher(userData: string, o: OpcoesBaixarLauncher = {}): Promise<ResultadoBaixarLauncher> {
  if (baixandoLauncher) return { ok: false, falha: 'em-andamento' };
  if (o.sinal?.aborted) return { ok: false, falha: 'cancelado' };
  baixandoLauncher = true;
  const pasta = pastaLauncher(userData);
  const zip = caminhoZipLauncher(userData);
  const exe = caminhoLauncher(userData);
  const processo = { sinal: o.sinal, spawn: o.spawn, matar: o.matar, folgaMs: o.folgaMs, aoAbrir: o.aoAbrir };
  let antes = new Set<string>();
  let extraiu = false;
  const falhar = async (falha: FalhaLauncher): Promise<ResultadoBaixarLauncher> => {
    await desfazerDownload(pasta, zip, extraiu ? exe : null, extraiu ? antes : null);
    return { ok: false, falha };
  };
  try {
    try {
      await fs.promises.mkdir(pasta, { recursive: true });
      antes = new Set(await fs.promises.readdir(pasta));
    } catch {
      return await falhar('disco');
    }
    const falhaZip = await baixarZip(zip, o);
    if (falhaZip) return await falhar(falhaZip);

    extraiu = true;
    const tar = comandoExtrair(pasta, o.raizDoSistema);
    const extracao = await executarProcesso(tar.exe, tar.args, { ...processo, timeoutMs: TEMPO_LIMITE_EXTRAIR_MS }, false, tar.cwd);
    await apagarSemErro(zip);
    if (extracao.motivo === 'cancelado' || extracao.motivo === 'tempo') return await falhar(extracao.motivo);
    if (extracao.motivo !== 'ok') return await falhar('extrair');
    if (!(o.existe ?? ehArquivo)(exe)) return await falhar('sem-exe');

    const versao = await executarLauncher(exe, argsVersao(), { ...processo, timeoutMs: TEMPO_LIMITE_VERSAO_MS });
    const falhaVersao = falhaDaVersao(versao);
    if (falhaVersao) return await falhar(falhaVersao);
    return { ok: true, exe };
  } finally {
    baixandoLauncher = false;
  }
}

/** O `--version` do launcher recém-baixado: null quando é o 3.3.0 e abriu direito. */
function falhaDaVersao(s: SaidaLauncher): FalhaLauncher | null {
  if (s.motivo === 'cancelado' || s.motivo === 'tempo') return s.motivo;
  const lida = lerVersaoLauncher(s.stdout);
  if (s.motivo === 'ok' && lida === VERSAO_LAUNCHER_TESTADA) return null;
  if (lida !== null && lida !== VERSAO_LAUNCHER_TESTADA) return 'versao-diferente';
  const falha = classificarFalha(s);
  if (falha === 'launcher-desatualizado' || falha === 'sem-internet') return falha;
  return 'launcher-nao-abriu';
}

/** O `Content-Length` como número de bytes, ou null (ausente, inválido ou com compressão no caminho). */
function tamanhoAnunciado(resposta: Response): number | null {
  if (resposta.headers.get('content-encoding')) return null;
  const texto = resposta.headers.get('content-length');
  if (texto === null || !/^\d+$/.test(texto.trim())) return null;
  const n = Number(texto);
  return Number.isSafeInteger(n) ? n : null;
}

/**
 * Baixa o `URL_LAUNCHER` pra memória (no máximo `LIMITE_ZIP_LAUNCHER`) e grava no `destino`. Tempo
 * limite e cancelamento cortam o download mesmo que o `fetch` não respeite o sinal. Null = deu certo.
 */
async function baixarZip(destino: string, o: OpcoesBaixarLauncher): Promise<FalhaLauncher | null> {
  const buscar = o.fetch ?? fetch;
  const controle = new AbortController();
  let motivo: 'tempo' | 'cancelado' | null = null;
  let avisarParada: () => void = () => {};
  const parada = new Promise<'parou'>((resolver) => {
    avisarParada = () => resolver('parou');
  });
  const parar = (porque: 'tempo' | 'cancelado') => {
    if (motivo) return;
    motivo = porque;
    controle.abort();
    avisarParada();
  };
  /** Espera a operação ou a parada, o que vier antes; a operação que falhar depois não estoura. */
  const ouParada = <T>(operacao: Promise<T>): Promise<T | 'parou'> => {
    operacao.catch(() => {});
    return Promise.race([operacao, parada]);
  };
  const aoAbortar = () => parar('cancelado');
  const relogio = setTimeout(() => parar('tempo'), o.timeoutMs ?? TEMPO_LIMITE_LAUNCHER_MS);
  if (o.sinal?.aborted) aoAbortar();
  else o.sinal?.addEventListener('abort', aoAbortar, { once: true });
  let leitor: ReadableStreamDefaultReader<Uint8Array> | null = null;
  try {
    if (motivo) return motivo;
    let resposta: Response | 'parou';
    try {
      resposta = await ouParada(buscar(URL_LAUNCHER, { signal: controle.signal, redirect: 'follow' }));
    } catch {
      return motivo ?? 'sem-internet';
    }
    if (resposta === 'parou') return motivo ?? 'cancelado';
    if (!resposta.ok || !resposta.body) {
      resposta.body?.cancel().catch(() => {});
      return 'http';
    }
    const total = tamanhoAnunciado(resposta);
    if (total !== null && total > LIMITE_ZIP_LAUNCHER) {
      resposta.body.cancel().catch(() => {});
      return 'grande-demais';
    }
    leitor = resposta.body.getReader();
    const pedacos: Uint8Array[] = [];
    let baixados = 0;
    for (;;) {
      let lido: Awaited<ReturnType<ReadableStreamDefaultReader<Uint8Array>['read']>> | 'parou';
      try {
        lido = await ouParada(leitor.read());
      } catch {
        return motivo ?? 'sem-internet';
      }
      if (lido === 'parou') return motivo ?? 'cancelado';
      if (lido.done) break;
      baixados += lido.value.byteLength;
      if (baixados > LIMITE_ZIP_LAUNCHER) return 'grande-demais';
      pedacos.push(lido.value);
      try {
        o.aoProgresso?.({ baixados, total });
      } catch {
        // A tela pode ter fechado: o download segue.
      }
    }
    leitor = null;
    if (motivo) return motivo;
    if (baixados === 0) return 'http';
    // Veio diferente do que o servidor anunciou: o download foi cortado no meio.
    if (total !== null && baixados !== total) return 'sem-internet';
    try {
      await fs.promises.writeFile(destino, Buffer.concat(pedacos));
    } catch {
      return 'disco';
    }
    return null;
  } finally {
    clearTimeout(relogio);
    o.sinal?.removeEventListener('abort', aoAbortar);
    // Download largado no meio: solta a conexão sem esperar (e sem estourar se ela já caiu).
    leitor?.cancel().catch(() => {});
  }
}

async function apagarSemErro(caminho: string): Promise<void> {
  try {
    await fs.promises.rm(caminho, { force: true, recursive: true });
  } catch {
    // Arquivo preso (antivírus olhando, por exemplo): não há o que fazer além de tentar.
  }
}

/**
 * Apaga o que o download deixou: o zip sempre; depois de extrair, também o exe e o que apareceu na
 * pasta desde o começo (o que já estava lá antes fica).
 */
async function desfazerDownload(pasta: string, zip: string, exe: string | null, antes: ReadonlySet<string> | null): Promise<void> {
  await apagarSemErro(zip);
  if (exe) await apagarSemErro(exe);
  if (!antes) return;
  let agora: string[];
  try {
    agora = await fs.promises.readdir(pasta);
  } catch {
    return;
  }
  for (const nome of agora) {
    if (!antes.has(nome)) await apagarSemErro(path.win32.join(pasta, nome));
  }
}

/* ------------------------------------------------------------------ */
/* A bateria                                                           */
/* ------------------------------------------------------------------ */

/** Uma cena rodada: a saída do launcher e a falha (null quando terminou). */
export interface ExecucaoCena {
  alvo: AlvoBlender;
  cena: CenaBlender;
  saida: SaidaLauncher;
  falha: FalhaBlender | null;
}

/** Aviso de progresso: `indice` de 1 a `total` (3 cenas por alvo do plano). */
export interface ProgressoBlender {
  alvo: AlvoBlender;
  cena: CenaBlender;
  indice: number;
  total: number;
  estado: 'comecou' | 'terminou' | 'falhou';
}

export type OpcoesBateria = Omit<OpcoesLauncher, 'timeoutMs'> & {
  /** Teto de cada cena (padrão: `TEMPO_LIMITE_CENA_MS`). */
  timeoutMs?: number;
  aoProgresso?: (p: ProgressoBlender) => void;
};

export interface PlanoBlender {
  cpu: boolean;
  gpu: { tipo: TipoDispositivoGpu; nome: string } | null;
}

export interface ResultadoBateriaBlender {
  cenas: ExecucaoCena[];
  cancelado: boolean;
  falhaGeral: FalhaBlender | null;
}

/** Falhas que valem pra todas as cenas: não adianta seguir. */
const FALHAS_GERAIS: readonly FalhaBlender[] = ['launcher-desatualizado', 'sem-internet', 'arquivos-faltando', 'versao-indisponivel'];

/** Trava do módulo: uma bateria por vez. */
let bateriaRodando = false;

/**
 * Roda a bateria em sequência: as 3 cenas na CPU e depois as 3 na placa de vídeo do plano. Cancelado
 * para tudo; falha geral (launcher, internet, arquivos, versão) para tudo; cena que falhou ou passou do
 * tempo segue pra próxima. Com outra bateria em andamento, não roda nada (`falhaGeral: 'desconhecida'`).
 * Um `aoProgresso` que lança (tela fechada) é ignorado: as cenas medidas não se perdem.
 * Plano com nome de placa inválido lança erro (antes de rodar qualquer coisa).
 */
export async function rodarBateriaBlender(
  exe: string,
  plano: PlanoBlender,
  o: OpcoesBateria = {},
): Promise<ResultadoBateriaBlender> {
  if (bateriaRodando) return { cenas: [], cancelado: false, falhaGeral: 'desconhecida' };
  const fila: { alvo: AlvoBlender; cena: CenaBlender; args: string[] }[] = [];
  if (plano.cpu) for (const cena of CENAS_BLENDER) fila.push({ alvo: 'cpu', cena, args: argsBenchmark(cena, 'CPU') });
  if (plano.gpu) {
    for (const cena of CENAS_BLENDER) fila.push({ alvo: 'gpu', cena, args: argsBenchmark(cena, plano.gpu.tipo, plano.gpu.nome) });
  }
  const { aoProgresso, timeoutMs, ...opcoes } = o;
  const cenas: ExecucaoCena[] = [];
  const avisar = (p: ProgressoBlender) => {
    try {
      aoProgresso?.(p);
    } catch {
      // A tela pode ter fechado: as cenas já medidas não se perdem por isso.
    }
  };
  let cancelado = false;
  let falhaGeral: FalhaBlender | null = null;
  bateriaRodando = true;
  try {
    for (const [i, item] of fila.entries()) {
      if (o.sinal?.aborted) {
        cancelado = true;
        break;
      }
      const aviso = { alvo: item.alvo, cena: item.cena, indice: i + 1, total: fila.length };
      avisar({ ...aviso, estado: 'comecou' });
      const saida = await executarLauncher(exe, item.args, { ...opcoes, timeoutMs: timeoutMs ?? TEMPO_LIMITE_CENA_MS });
      const falha = classificarFalha(saida);
      cenas.push({ alvo: item.alvo, cena: item.cena, saida, falha });
      avisar({ ...aviso, estado: falha ? 'falhou' : 'terminou' });
      if (falha === 'cancelado') {
        cancelado = true;
        break;
      }
      if (falha && FALHAS_GERAIS.includes(falha)) {
        falhaGeral = falha;
        break;
      }
    }
  } finally {
    bateriaRodando = false;
  }
  return { cenas, cancelado, falhaGeral };
}
