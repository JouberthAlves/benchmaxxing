/**
 * Bateria Blender rodando pelo app (v0.12.0, adiantada no PC de trabalho em 2026-12-10). O app roda o
 * `benchmark-launcher-cli.exe` (Blender Benchmark 3.3.0) com argumentos montados só de constantes, sem
 * shell, uma cena por execução, com tempo limite e cancelamento (matando a árvore, porque o launcher
 * não mata o `blender.exe`). Nunca `--submit` nem `authenticate`. Sem `import` de 'electron', pra rodar
 * no Vitest: o `spawn`, o `fetch` e a conferência de arquivo entram por parâmetro. O launcher em si o app
 * baixa (`baixarLauncher`) só depois do "sim" da pessoa. Spec: `_spec/v0.12.0-blender.md`, seções 2, 10
 * e 13b.
 * v0.12.0 (integração, Parte 4 da seção do `_spec/spec.md`): os canais do desktop (`criarCanaisBlender`):
 * o status, o download, a lista de dispositivos e a bateria, uma execução por vez, com o progresso por
 * aviso e cada cena lida aqui (a tela nunca recebe o stdout cru); e as conferências do que chega do
 * renderer (`conferirNomeGpu`, `conferirPlanoBlender`).
 * v0.12.1 (o que a conferência do launcher de 2026-12-12 mostrou, seção do `_spec/spec.md`): o status lê
 * o `blender list` e o `scenes … list` (o "pronto pra rodar" de verdade); os downloads mandam os bytes
 * lidos da barra do stderr; cada cena avisa quando aquece e quando começa a renderizar; e o erro de placa
 * que o Blender não acha ganhou a falha própria.
 * v0.13.0: o launcher tem o SHA-256 fixo (`SHA256_LAUNCHER`): o recém-extraído só roda se bater (senão é
 * apagado), e o que já está na pasta é conferido uma vez por abertura do app antes de rodar; o download
 * só vale se o endereço final (depois dos redirecionamentos) for https em download.blender.org.
 */
import { spawn as spawnNode, type ChildProcess } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import {
  bytesDasCenas,
  bytesDoDownload,
  ERRO_SEM_RESULTADO,
  faltaPelasListas,
  LEITURA_DOWNLOAD_VAZIA,
  LEITURA_FASES_VAZIA,
  lerPedacoDownload,
  lerPedacoFases,
  lerSaidaBlender,
  type FaltaNasListas,
  type FaseCena,
} from '../src/domain/blender/saidaLauncher';
import {
  escolherDispositivoGpu,
  lerDispositivos,
  suporteGpuBlender,
  type DispositivoListado,
  type EscolhaGpu,
} from '../src/domain/blender/suporte';
import {
  CENAS_BLENDER,
  VERSAO_BLENDER,
  type AlvoBlender,
  type CenaBlender,
  type CenaMedida,
  type TipoDispositivoGpu,
} from '../src/domain/blender/tipos';
import type { ExecucaoBlender } from '../src/domain/rodada';
// Só tipos (somem no build): a forma das respostas é a mesma que a tela confere.
import type {
  CenaRodadaBlender,
  DispositivosBlender,
  FimBaixarBlender,
  FimBlender,
  ProgressoBaixarBlender,
  StatusBlender,
} from '../src/platform/plataforma';
import { FOLGA_MATAR_MS, matarArvore, matarArvoreAgora } from './benchs';
import { CANAIS } from './canais';
import type { Registrar } from './log';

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

/** v0.12.1: `blender list`: uma linha por versão, `nome<TAB>bytes do download` (0 = já baixada). */
export function argsListaBlender(): string[] {
  return ['blender', 'list'];
}

/** v0.12.1: `scenes --blender-version 4.5.0 list`: uma linha por cena, `nome<TAB>bytes` (0 = já baixada). */
export function argsListaCenas(): string[] {
  return ['scenes', '--blender-version', VERSAO_BLENDER, 'list'];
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
  /**
   * v0.12.1: cada pedaço do stderr, em texto, assim que chega (a barra dos downloads e as fases da cena).
   * O pedaço pode acabar no meio de uma linha ou de uma barra; um aviso que lança é ignorado.
   */
  aoStderr?: (pedaco: string) => void;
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
    // v0.12.1: o texto do stderr vai pra quem pediu assim que chega; o decodificador segura o caractere
    // UTF-8 partido entre dois pedaços.
    const decodificador = o.aoStderr ? new StringDecoder('utf8') : null;
    const avisarStderr = (texto: string) => {
      if (texto === '') return;
      try {
        o.aoStderr?.(texto);
      } catch {
        // Quem lê o progresso não pode derrubar a execução.
      }
    };
    filho.stderr?.on('data', (dado: unknown) => {
      const pedaco = paraBuffer(dado);
      const junto = Buffer.concat([fimDoErro, pedaco]);
      fimDoErro = junto.length > LIMITE_STDERR ? junto.subarray(junto.length - LIMITE_STDERR) : junto;
      if (decodificador) avisarStderr(decodificador.write(pedaco));
    });
    let terminou = false;
    let folga: ReturnType<typeof setTimeout> | undefined;
    const terminar = (codigo: number | null, erro = false) => {
      if (terminou) return;
      terminou = true;
      if (decodificador) avisarStderr(decodificador.end());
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
  | 'placa-nao-encontrada'
  | 'tempo'
  | 'cancelado'
  | 'desconhecida';

/**
 * O que deu errado numa execução, pelas mensagens do launcher no stderr; null quando deu certo.
 * Código 0 com o resultado no stdout vale como certo antes das mensagens: o progresso de uma cena boa
 * pode falar de "metadata" ou "timeout", e isso não pode virar "sem internet" (que para a bateria).
 * v0.12.1: `alvo` é o da cena (só a bateria sabe). Na conferência de 2026-12-12, uma placa que o Blender
 * não acha deu "Warming up <cena>" e logo "Did not receive Benchmark JSON Data" (código 1), sem
 * "Benchmarking": na placa de vídeo, isso é a placa não encontrada. Morrer depois de começar a medir, ou
 * no processador, continua sendo a cena que falhou.
 */
export function classificarFalha(s: SaidaLauncher, alvo?: AlvoBlender): FalhaBlender | null {
  if (s.motivo === 'cancelado') return 'cancelado';
  if (s.motivo === 'tempo') return 'tempo';
  if (s.motivo === 'ok' && s.stdout.includes('[')) return null;
  const erro = s.stderr;
  if (/launcher.*not supported/i.test(erro)) return 'launcher-desatualizado';
  if (/seems to be broken|clear_cache/i.test(erro)) return 'arquivos-faltando';
  if (/version.*not found/i.test(erro)) return 'versao-indisponivel';
  if (/did not receive benchmark json data/i.test(erro)) {
    const morreuAquecendo = /warming up/i.test(erro) && !/benchmarking/i.test(erro);
    return alvo === 'gpu' && morreuAquecendo ? 'placa-nao-encontrada' : 'cena-falhou';
  }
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
  'placa-nao-encontrada':
    'O Blender não encontrou a placa de vídeo escolhida. Confira se o driver da placa está atualizado e rode de novo.',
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

/** v0.12.1: teto do `blender list` e do `scenes … list` (cada um busca os metadados no servidor: ~1,3 s em casa). */
export const TEMPO_LIMITE_LISTA_MS = 30_000;

/** v0.12.1: espera mínima entre dois avisos de bytes de um download (no máximo 4 por segundo pra tela). */
export const INTERVALO_PROGRESSO_MS = 250;

/** v0.12.1: os bytes de uma etapa do download, lidos da barra do stderr do launcher. */
export interface BytesDoDownload {
  etapa: 'blender' | 'cenas';
  bytes: number;
  total: number;
}

export type OpcoesPreparo = Omit<OpcoesLauncher, 'timeoutMs' | 'aoStderr'> & {
  timeoutMs?: number;
  /**
   * v0.12.0 (canais): avisa antes de cada download, pro progresso do `blender:baixar`. Um aviso que lança
   * é ignorado.
   */
  aoEtapa?: (etapa: 'blender' | 'cenas') => void;
  /**
   * v0.12.1: os bytes da etapa, lidos da barra do stderr (no Blender, os da barra; nas cenas, a etapa
   * inteira quando o `scenes … list` disse o tamanho de cada uma), no máximo um aviso a cada
   * `INTERVALO_PROGRESSO_MS`. Sem barra que ande (o item já estava no PC), nenhum aviso. Um aviso que
   * lança é ignorado.
   */
  aoBytes?: (p: BytesDoDownload) => void;
  /** v0.12.1: o relógio do intervalo entre os avisos de bytes (padrão: `Date.now`). */
  agora?: () => number;
};

/** Download: vale o código 0 (não há JSON no stdout); o resto é classificado pelas mensagens. */
function falhaDoDownload(s: SaidaLauncher): FalhaBlender | null {
  return s.motivo === 'ok' ? null : (classificarFalha(s) ?? 'desconhecida');
}

/**
 * v0.12.1: lê o stderr de um download aos pedaços (`lerPedacoDownload`) e avisa os bytes da etapa, sem
 * repetir o mesmo número e com um intervalo mínimo entre dois avisos; o número que o intervalo segurou
 * sai no `terminar`.
 */
function acompanharDownload(
  etapa: 'blender' | 'cenas',
  tamanhos: Readonly<Record<string, number>> | null,
  aoBytes: (p: BytesDoDownload) => void,
  agora: () => number,
): { aoStderr: (pedaco: string) => void; terminar: () => void } {
  const itens: readonly string[] = etapa === 'blender' ? [VERSAO_BLENDER] : CENAS_BLENDER;
  let leitura = LEITURA_DOWNLOAD_VAZIA;
  let enviado: { bytes: number; total: number } | null = null;
  let segurado: { bytes: number; total: number } | null = null;
  let quando = -Infinity;
  const enviar = (p: { bytes: number; total: number }) => {
    enviado = p;
    segurado = null;
    quando = agora();
    try {
      aoBytes({ etapa, ...p });
    } catch {
      // A tela pode ter fechado: o download segue.
    }
  };
  return {
    aoStderr(pedaco) {
      leitura = lerPedacoDownload(leitura, pedaco);
      const p = bytesDoDownload(leitura, itens, tamanhos);
      if (!p) return;
      if (enviado && p.bytes === enviado.bytes && p.total === enviado.total) {
        segurado = null;
        return;
      }
      if (agora() - quando < INTERVALO_PROGRESSO_MS) segurado = p;
      else enviar(p);
    },
    terminar() {
      if (segurado) enviar(segurado);
    },
  };
}

/**
 * Baixa o Blender 4.5.0 e as 3 cenas (~900 MB), cada um com `TEMPO_LIMITE_DOWNLOAD_MS`; para no
 * primeiro erro. Só chamar depois de a pessoa confirmar o download.
 * v0.12.1: os bytes de cada etapa saem da barra do stderr (`aoBytes`). Antes das cenas, o `scenes …
 * list` diz quanto falta de cada uma, pra barra medir a etapa inteira; a lista que falha só tira essa
 * medida (vale a barra da vez), e a cancelada para tudo.
 */
export async function prepararBlender(
  exe: string,
  o: OpcoesPreparo = {},
): Promise<{ ok: true } | { ok: false; falha: FalhaBlender }> {
  const { aoEtapa, aoBytes, agora = Date.now, ...opcoes } = o;
  const timeoutMs = opcoes.timeoutMs ?? TEMPO_LIMITE_DOWNLOAD_MS;
  const etapas: readonly { etapa: 'blender' | 'cenas'; args: string[] }[] = [
    { etapa: 'blender', args: argsBaixarBlender() },
    { etapa: 'cenas', args: argsBaixarCenas() },
  ];
  for (const { etapa, args } of etapas) {
    try {
      aoEtapa?.(etapa);
    } catch {
      // A tela pode ter fechado: o download segue.
    }
    let tamanhos: Readonly<Record<string, number>> | null = null;
    if (etapa === 'cenas' && aoBytes) {
      const lista = await executarLauncher(exe, argsListaCenas(), {
        ...opcoes,
        timeoutMs: Math.min(timeoutMs, TEMPO_LIMITE_LISTA_MS),
      });
      if (lista.motivo === 'cancelado') return { ok: false, falha: 'cancelado' };
      tamanhos = lista.motivo === 'ok' ? bytesDasCenas(lista.stdout) : null;
    }
    const barra = aoBytes ? acompanharDownload(etapa, tamanhos, aoBytes, agora) : null;
    const saida = await executarLauncher(exe, args, { ...opcoes, timeoutMs, ...(barra ? { aoStderr: barra.aoStderr } : {}) });
    barra?.terminar();
    const falha = falhaDoDownload(saida);
    if (falha) return { ok: false, falha };
  }
  return { ok: true };
}

/* ------------------------------------------------------------------ */
/* Download do launcher (decisão 2 da seção 13b)                       */
/* ------------------------------------------------------------------ */

/** O zip oficial do launcher 3.3.0 pra Windows. */
export const URL_LAUNCHER =
  'https://download.blender.org/release/BlenderBenchmark2.0/launcher/benchmark-launcher-cli-3.3.0-windows.zip';

/** v0.13.0: o único host aceito no endereço final do download (depois dos redirecionamentos), por https. */
export const HOST_LAUNCHER = 'download.blender.org';

/**
 * v0.13.0: o SHA-256 do `benchmark-launcher-cli.exe` 3.3.0 pra Windows (20.523.560 bytes, assinado pela
 * Blender Foundation), calculado lendo a cópia que o app baixou, sem rodar. A conferência do próprio
 * launcher com o servidor não basta: um exe trocado simplesmente pula a dele. Launcher novo = app novo.
 */
export const SHA256_LAUNCHER = '9d01636a9f9cf2386289bc4ab0cf1be9cd88b65097f0664066d519a197aee236';

/** v0.13.0: o endereço final da resposta é o do launcher (https, `HOST_LAUNCHER`, sem credencial nem porta)? */
export function ehEnderecoDoLauncher(url: unknown): boolean {
  if (typeof url !== 'string') return false;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  return (
    u.protocol === 'https:' &&
    u.hostname.toLowerCase() === HOST_LAUNCHER &&
    u.username === '' &&
    u.password === '' &&
    u.port === ''
  );
}

/** v0.13.0: o exe é o oficial (`oficial`), outro (`diferente`) ou não deu pra ler (`ilegivel`: preso, sumiu). */
export type ConferenciaLauncher = 'oficial' | 'diferente' | 'ilegivel';

/** v0.13.0: o SHA-256 do arquivo (lido aos pedaços; nada roda) comparado com o `esperado`. */
export async function conferirLauncher(exe: string, esperado: string = SHA256_LAUNCHER): Promise<ConferenciaLauncher> {
  const hash = createHash('sha256');
  try {
    for await (const pedaco of fs.createReadStream(exe)) hash.update(pedaco as Buffer);
  } catch {
    return 'ilegivel';
  }
  return hash.digest('hex') === esperado.toLowerCase() ? 'oficial' : 'diferente';
}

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
  | 'launcher-nao-abriu'
  // v0.13.0
  | 'origem'
  | 'integridade';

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
  origem: 'O download não veio do site da Blender e foi parado. Tente de novo; se repetir, atualize o Benchmaxxing.',
  integridade:
    'O arquivo baixado não é o launcher oficial do Blender e foi apagado. Tente de novo; se repetir, atualize o Benchmaxxing.',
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
  /** v0.13.0: confere o exe extraído antes de rodar (padrão: `conferirLauncher`, pelo `SHA256_LAUNCHER`). */
  conferir?: (exe: string) => Promise<ConferenciaLauncher>;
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
    // v0.13.0: o exe só roda (nem o `--version`) se o SHA-256 bater; senão o `falhar` apaga o que o zip trouxe.
    const conferencia = await (o.conferir ?? conferirLauncher)(exe);
    if (conferencia !== 'oficial') return await falhar(conferencia === 'diferente' ? 'integridade' : 'launcher-nao-abriu');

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
 * v0.13.0: o endereço final (o `fetch` segue redirecionamento pra qualquer http ou https) tem de ser o
 * `HOST_LAUNCHER` por https; senão nada é lido nem gravado.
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
    if (!ehEnderecoDoLauncher(resposta.url)) {
      resposta.body?.cancel().catch(() => {});
      return 'origem';
    }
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

/**
 * Aviso de progresso: `indice` de 1 a `total` (3 cenas por alvo do plano). v0.12.0: `terminou` = a saída
 * da cena valeu (a mesma leitura do `fimDaBateria`), com a `medida` lida aqui (a tela cheia mostra as
 * amostras por minuto antes do fim; nunca vai o stdout); `falhou` = o launcher falhou ou a saída não serviu.
 */
export interface ProgressoBlender {
  alvo: AlvoBlender;
  cena: CenaBlender;
  indice: number;
  total: number;
  estado: 'comecou' | 'terminou' | 'falhou';
  /**
   * v0.12.1: só num `comecou` a mais, pelas linhas do stderr da cena: "Warming up <cena>" → `aquecendo`,
   * "Benchmarking <cena>" → `renderizando` (cada uma uma vez por cena). O `comecou` de antes de abrir o
   * launcher continua sem a fase.
   */
  fase?: FaseCena;
  medida?: CenaMedida;
}

export type OpcoesBateria = Omit<OpcoesLauncher, 'timeoutMs' | 'aoStderr'> & {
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
 * para tudo; falha geral (launcher, internet, arquivos, versão) para tudo; cena que falhou (v0.12.1: até
 * a placa não encontrada) ou passou do tempo segue pra próxima. Com outra bateria em andamento, não roda
 * nada (`falhaGeral: 'desconhecida'`).
 * Um `aoProgresso` que lança (tela fechada) é ignorado: as cenas medidas não se perdem.
 * Plano com nome de placa inválido lança erro (antes de rodar qualquer coisa).
 */
export async function rodarBateriaBlender(
  exe: string,
  plano: PlanoBlender,
  o: OpcoesBateria = {},
): Promise<ResultadoBateriaBlender> {
  if (bateriaRodando) return { cenas: [], cancelado: false, falhaGeral: 'desconhecida' };
  // O tipo de cada cena é o que a saída tem de dizer (o `lerSaidaBlender` confere).
  const fila: { alvo: AlvoBlender; cena: CenaBlender; tipo: 'CPU' | TipoDispositivoGpu; args: string[] }[] = [];
  if (plano.cpu) for (const cena of CENAS_BLENDER) fila.push({ alvo: 'cpu', cena, tipo: 'CPU', args: argsBenchmark(cena, 'CPU') });
  if (plano.gpu) {
    const { tipo, nome } = plano.gpu;
    for (const cena of CENAS_BLENDER) fila.push({ alvo: 'gpu', cena, tipo, args: argsBenchmark(cena, tipo, nome) });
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
      // v0.12.1: as fases da cena pelo stderr, cada uma uma vez; o aquecimento visto depois do render
      // (não acontece) não faz a tela voltar.
      let fases = LEITURA_FASES_VAZIA;
      const aoStderr = (pedaco: string) => {
        const antes = fases;
        fases = lerPedacoFases(antes, pedaco, item.cena);
        const aqueceu = fases.aquecendo && !antes.aquecendo && !antes.renderizando;
        if (aqueceu) avisar({ ...aviso, estado: 'comecou', fase: 'aquecendo' });
        if (fases.renderizando && !antes.renderizando) avisar({ ...aviso, estado: 'comecou', fase: 'renderizando' });
      };
      const saida = await executarLauncher(exe, item.args, { ...opcoes, timeoutMs: timeoutMs ?? TEMPO_LIMITE_CENA_MS, aoStderr });
      const falha = classificarFalha(saida, item.alvo);
      cenas.push({ alvo: item.alvo, cena: item.cena, saida, falha });
      // v0.12.0: a cena lida aqui, como no `fimDaBateria`: valeu → `terminou` com a medida (só ela sai
      // daqui, nunca o stdout); o launcher falhou ou a saída não serviu → `falhou` (a cena não conta).
      const lida = falha === null ? lerSaidaBlender(saida.stdout, { cena: item.cena, tipoDispositivo: item.tipo }) : null;
      avisar(lida?.ok ? { ...aviso, estado: 'terminou', medida: lida.cena } : { ...aviso, estado: 'falhou' });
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

/* ------------------------------------------------------------------ */
/* Os canais do desktop (v0.12.0, Parte 4 da integração)               */
/* ------------------------------------------------------------------ */

/** Teto do `devices` (busca os metadados no servidor e abre o Blender pra listar; a medir no PC de casa). */
export const TEMPO_LIMITE_DISPOSITIVOS_MS = 2 * 60_000;

/** Quantos itens da lista do `devices` vão pra tela (um PC tem poucos dispositivos). */
export const MAX_DISPOSITIVOS = 32;

/**
 * v0.12.0: as frases que o processo principal manda pra tela quando o launcher nem chega a rodar
 * (ocupado, sem launcher, placa fora da lista) ou quando o próprio app falha no meio.
 */
export const ERRO_BLENDER_OCUPADO = 'O app já está usando o Blender (download ou bateria). Espere terminar ou cancele.';
export const ERRO_SEM_LAUNCHER = 'O launcher do Blender ainda não foi baixado. Baixe o Blender antes de rodar.';
export const ERRO_PLACA_FORA_DA_LISTA =
  'Esta placa de vídeo não está na lista do Blender. Confira as placas de novo antes de rodar.';
export const ERRO_BLENDER_INESPERADO = 'O Blender parou por um erro do app. Tente de novo; se repetir, reinicie o app.';

const TIPOS_GPU: readonly TipoDispositivoGpu[] = ['OPTIX', 'HIP', 'ONEAPI'];

function ehObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * O nome da placa de vídeo do perfil que chega do renderer (`blender:dispositivos`). Só serve pra achar
 * a placa na lista do `devices` (nunca vai pro launcher): texto, aparado, não vazio, até 200
 * caracteres, sem caractere de controle. O resto → null.
 */
export function conferirNomeGpu(dado: unknown): string | null {
  if (typeof dado !== 'string') return null;
  const nome = dado.trim();
  if (nome === '' || contarCaracteres(nome) > MAX_NOME_DISPOSITIVO || temControle(nome)) return null;
  return nome;
}

/**
 * O plano que chega do renderer (`blender:rodar`): `cpu` booleano e `gpu` null ou `{ tipo, nome }`, com
 * pelo menos um alvo. O tipo é OptiX, HIP ou oneAPI (nunca CUDA nem METAL) e o nome passa pelas regras
 * do `argsBenchmark` (não vazio, até 200 caracteres, sem controle, sem cara de opção, sem submit nem
 * authenticate). Sai um objeto novo, só com esses campos; o resto → null.
 */
export function conferirPlanoBlender(dado: unknown): PlanoBlender | null {
  if (!ehObjeto(dado) || typeof dado.cpu !== 'boolean') return null;
  let gpu: PlanoBlender['gpu'] = null;
  if (dado.gpu !== null && dado.gpu !== undefined) {
    if (!ehObjeto(dado.gpu)) return null;
    const { tipo, nome } = dado.gpu;
    if (!TIPOS_GPU.includes(tipo as TipoDispositivoGpu) || typeof nome !== 'string') return null;
    try {
      argsBenchmark(CENAS_BLENDER[0], tipo as TipoDispositivoGpu, nome);
    } catch {
      return null;
    }
    gpu = { tipo: tipo as TipoDispositivoGpu, nome };
  }
  if (!dado.cpu && gpu === null) return null;
  return { cpu: dado.cpu, gpu };
}

/**
 * A placa do perfil na lista do `devices`. O backend sai do nome (`suporteGpuBlender` sem a peça da base:
 * o canal só recebe o nome); placa que o Blender 4.5 não usa (RX 500, vídeo integrado, desconhecida) →
 * não listada, com o motivo.
 */
export function escolhaDaPlaca(lista: readonly DispositivoListado[], nomeGpu: string): EscolhaGpu {
  const suporte = suporteGpuBlender(null, nomeGpu, {});
  if (!suporte.suportada) return { ok: false, motivo: 'nao-listada', texto: suporte.motivo };
  return escolherDispositivoGpu(lista, suporte.tipo, nomeGpu);
}

/**
 * A resposta do `blender:rodar` a partir do que o `rodarBateriaBlender` devolveu. Cada cena é lida aqui,
 * no processo principal, pelo `lerSaidaBlender` (a tela nunca recebe o stdout cru): valeu → a medida;
 * falha do launcher → a falha e a frase do `textoDaFalha`; saída que não serve → a frase do leitor.
 * `execucoes`: do primeiro início ao último fim de cada alvo que rodou (ISO), pras marcas do HWiNFO.
 */
export function fimDaBateria(r: ResultadoBateriaBlender, plano: PlanoBlender): FimBlender {
  const cenas = r.cenas.map((c): CenaRodadaBlender => {
    const { alvo, cena } = c;
    if (c.falha !== null) return { alvo, cena, ok: false, falha: c.falha, erro: textoDaFalha(c.falha) };
    const tipoDispositivo = alvo === 'cpu' ? 'CPU' : plano.gpu?.tipo;
    if (tipoDispositivo === undefined) return { alvo, cena, ok: false, falha: null, erro: ERRO_SEM_RESULTADO };
    const lida = lerSaidaBlender(c.saida.stdout, { cena, tipoDispositivo });
    return lida.ok ? { alvo, cena, ok: true, medida: lida.cena } : { alvo, cena, ok: false, falha: null, erro: lida.erro };
  });
  const execucoes: ExecucaoBlender[] = [];
  for (const alvo of ['cpu', 'gpu'] as const) {
    const doAlvo = r.cenas.filter((c) => c.alvo === alvo);
    const inicio = doAlvo.reduce((menor, c) => Math.min(menor, c.saida.inicio.getTime()), Infinity);
    const fim = doAlvo.reduce((maior, c) => Math.max(maior, c.saida.fim.getTime()), -Infinity);
    // Sem cena (o alvo não rodou) ou com hora que não dá pra ler: o alvo fica sem marca.
    if (!Number.isFinite(inicio) || !Number.isFinite(fim)) continue;
    execucoes.push({ alvo, inicio: new Date(inicio).toISOString(), fim: new Date(fim).toISOString() });
  }
  return {
    cenas,
    cancelado: r.cancelado,
    falhaGeral: r.falhaGeral,
    erroGeral: r.falhaGeral ? textoDaFalha(r.falhaGeral) : null,
    execucoes,
  };
}

/** O que a conta do espaço livre usa do `fs.statfs` (injetável nos testes). */
export type LerStatfs = (caminho: string) => Promise<{ bavail: number; bsize: number }>;

/**
 * Espaço livre no disco de uma pasta, em bytes (`bavail × bsize` do `fs.statfs`). A pasta que não dá pra
 * ler cede a vez à raiz do disco; null quando nenhuma das duas deu.
 */
export async function espacoLivreNoDisco(
  pasta: string,
  statfs: LerStatfs = (caminho) => fs.promises.statfs(caminho),
): Promise<number | null> {
  const raiz = path.win32.parse(pasta).root;
  for (const alvo of raiz !== '' && raiz !== pasta ? [pasta, raiz] : [pasta]) {
    let lido: { bavail: number; bsize: number };
    try {
      lido = await statfs(alvo);
    } catch {
      continue;
    }
    const livre = lido.bavail * lido.bsize;
    return Number.isSafeInteger(livre) && livre >= 0 ? livre : null;
  }
  return null;
}

export interface OpcoesCanaisBlender {
  /** A pasta de dados do app (`app.getPath('userData')`): o launcher fica em `<userData>\blender`. */
  userData: string;
  /** O log do processo principal (só o que aconteceu: sem caminho nem nome de peça). */
  registrar?: Registrar;
  /** O `spawn` do launcher e do `tar.exe` (nos testes, um falso). */
  spawn?: typeof spawnNode;
  /** Mata a árvore no cancelamento (padrão: `matarArvore`). */
  matar?: (filho: ChildProcess) => void;
  /** Mata a árvore esperando o `taskkill`, pro app fechando (padrão: `matarArvoreAgora`). */
  matarAgora?: (pid: number) => void;
  folgaMs?: number;
  /** O `fetch` do zip do launcher (nos testes, um falso: nenhum teste baixa nada). */
  fetch?: typeof fetch;
  /** Confere se o launcher está na pasta (padrão: o disco). */
  existe?: (caminho: string) => boolean;
  raizDoSistema?: string;
  /** Espaço livre no disco de uma pasta (padrão: `espacoLivreNoDisco`). */
  espacoLivre?: (pasta: string) => Promise<number | null>;
  /** Teto de cada cena (padrão: `TEMPO_LIMITE_CENA_MS`). */
  timeoutCenaMs?: number;
  /** v0.13.0: confere o exe do launcher antes de rodar (padrão: `conferirLauncher`, pelo `SHA256_LAUNCHER`). */
  conferirLauncher?: (exe: string) => Promise<ConferenciaLauncher>;
}

/** O que os canais `benchmaxxing:blender:*` do processo principal chamam. */
export interface CanaisBlender {
  /** O launcher na pasta do app (e a versão que o `--version` diz), o espaço livre e se dá pra rodar. */
  status(): Promise<StatusBlender>;
  /** Baixa o launcher (se falta), o Blender 4.5.0 e as cenas. Só depois do "sim" da pessoa. */
  baixar(aoProgresso: (p: ProgressoBaixarBlender) => void): Promise<FimBaixarBlender>;
  /** A lista do `devices` e a placa do perfil escolhida nela (`nomeGpu` já conferido). */
  dispositivos(nomeGpu: string): Promise<DispositivosBlender>;
  /** Roda o plano (já conferido) e lê cada cena aqui. */
  rodar(plano: PlanoBlender, aoProgresso: (p: ProgressoBlender) => void): Promise<FimBlender>;
  /** Cancela o que estiver rodando (mata a árvore do launcher). */
  cancelar(): void;
  /** v1.5.0: a bateria do Blender está rodando agora (o FurMark pedido pelo Claude não começa junto)? */
  ocupado(): boolean;
  /** O app está fechando: mata a árvore de cada processo aberto, esperando, e cancela o resto. */
  encerrar(): void;
}

type TarefaBlender = 'status' | 'baixar' | 'dispositivos' | 'rodar';

interface ExecucaoEmAndamento {
  tarefa: TarefaBlender;
  controle: AbortController;
  /** Resolve quando a execução solta a trava. */
  fim: Promise<void>;
  soltar: () => void;
}

/**
 * Os canais do Blender no processo principal (sem `import` de 'electron': o main só confere o remetente
 * e repassa). Uma execução do launcher por vez: o status só abre o `--version` e (v0.12.1) as listas do
 * que já está baixado com a trava livre (e cede o lugar, cancelado, a quem chega pra baixar, listar ou
 * rodar); dois pedidos da lista pra mesma placa esperam o mesmo `devices`; o resto recusa com
 * `ERRO_BLENDER_OCUPADO` sem abrir nada. Guarda o pid de cada processo aberto pra matar a árvore ao
 * fechar o app (como o FurMark). A bateria só aceita uma placa da última lista do `devices`.
 */
export function criarCanaisBlender(o: OpcoesCanaisBlender): CanaisBlender {
  const registrar: Registrar = o.registrar ?? (() => {});
  const existe = o.existe ?? ehArquivo;
  const espacoLivre = o.espacoLivre ?? ((pasta: string) => espacoLivreNoDisco(pasta));
  const matarAgora = o.matarAgora ?? ((pid: number) => matarArvoreAgora(pid));
  const conferir = o.conferirLauncher ?? ((exe: string) => conferirLauncher(exe));

  /** A execução do launcher em andamento (uma por vez). */
  let atual: ExecucaoEmAndamento | null = null;
  /** Os processos abertos agora (o launcher, o `tar.exe`), pra matar a árvore ao fechar o app. */
  const pids = new Set<number>();
  /** A versão já conferida nesta abertura do app: todo comando do launcher fala com o servidor. */
  let versaoConferida: { exe: string; versao: string } | null = null;
  /** A lista do último `devices` que deu certo: a bateria só roda numa placa dela. */
  let listados: readonly DispositivoListado[] = [];
  /** v0.13.0: o exe cujo SHA-256 já bateu nesta abertura do app (o arquivo tem 20 MB: confere uma vez). */
  let launcherOficial: string | null = null;
  /** Dois pedidos de status ao mesmo tempo (a tela montando duas vezes) esperam o mesmo. */
  let statusEmAndamento: Promise<StatusBlender> | null = null;
  /** Dois pedidos da lista ao mesmo tempo, pra mesma placa, esperam o mesmo `devices`. */
  let dispositivosEmAndamento: { nomeGpu: string; resposta: Promise<DispositivosBlender> } | null = null;

  function ocupar(tarefa: TarefaBlender): ExecucaoEmAndamento {
    let soltar: () => void = () => {};
    const fim = new Promise<void>((resolver) => {
      soltar = () => resolver();
    });
    const e: ExecucaoEmAndamento = { tarefa, controle: new AbortController(), fim, soltar };
    atual = e;
    return e;
  }

  function liberar(e: ExecucaoEmAndamento): void {
    if (atual === e) atual = null;
    e.soltar();
  }

  /** A trava pra baixar, listar ou rodar: a conferência da versão cede o lugar; o resto → null. */
  async function pegarTrava(tarefa: Exclude<TarefaBlender, 'status'>): Promise<ExecucaoEmAndamento | null> {
    while (atual?.tarefa === 'status') {
      const conferencia = atual;
      conferencia.controle.abort();
      await conferencia.fim;
    }
    return atual ? null : ocupar(tarefa);
  }

  /** O processo abriu: o pid fica guardado até ele sair. */
  function guardarPid(filho: ChildProcess): void {
    const pid = filho.pid;
    if (pid === undefined) return;
    pids.add(pid);
    let saiu = false;
    const tirar = () => {
      if (saiu) return;
      saiu = true;
      pids.delete(pid);
    };
    filho.once('exit', tirar);
    filho.once('close', tirar);
    filho.once('error', tirar);
  }

  function opcoesDoProcesso(e: ExecucaoEmAndamento) {
    return { sinal: e.controle.signal, spawn: o.spawn, matar: o.matar, folgaMs: o.folgaMs, aoAbrir: guardarPid };
  }

  /**
   * v0.13.0: o launcher na pasta, só se o SHA-256 bater (conferido uma vez por abertura do app). Um exe
   * diferente (baixado antes da v0.13.0 de outro lugar, ou trocado) não roda e é apagado, mas só por quem
   * tem a trava (`dono`) ou com ela livre: nunca no meio de um download. Ilegível (preso pelo antivírus):
   * não roda agora e fica onde está. Null = sem launcher pra rodar.
   */
  async function acharLauncherOficial(dono: ExecucaoEmAndamento | null): Promise<string | null> {
    const exe = acharLauncher(o.userData, existe);
    if (!exe) {
      launcherOficial = null;
      return null;
    }
    if (launcherOficial === exe) return exe;
    const conferencia = await conferir(exe);
    if (conferencia === 'oficial') {
      launcherOficial = exe;
      return exe;
    }
    versaoConferida = null;
    if (conferencia === 'ilegivel') {
      registrar('blender: não deu pra conferir o launcher na pasta');
      return null;
    }
    if (atual === dono) {
      await apagarSemErro(exe);
      registrar('blender: o launcher na pasta não é o oficial (SHA-256); apagado');
    }
    return null;
  }

  /** O `--version` do launcher (a trava já é do status): a versão lida, guardada quando veio certa. */
  async function lerVersao(exe: string, e: ExecucaoEmAndamento): Promise<string | null> {
    const saida = await executarLauncher(exe, argsVersao(), { ...opcoesDoProcesso(e), timeoutMs: TEMPO_LIMITE_VERSAO_MS });
    const versao = lerVersaoLauncher(saida.stdout);
    if (versao !== null && saida.motivo === 'ok') versaoConferida = { exe, versao };
    return versao;
  }

  /**
   * v0.12.1: o que falta baixar do Blender 4.5.0 e das 3 cenas (nada faltando = pronto pra rodar). O
   * `blender list` e o `scenes … list` (a trava já é do status), cada um com `TEMPO_LIMITE_LISTA_MS`,
   * lidos pelo `faltaPelasListas`. Uma lista que falha, passa do tempo ou é cancelada (quem chega pra
   * baixar, listar ou rodar cancela o status) → null; a segunda nem abre.
   */
  async function lerProntoParaRodar(exe: string, e: ExecucaoEmAndamento): Promise<FaltaNasListas | null> {
    const saidas: string[] = [];
    for (const args of [argsListaBlender(), argsListaCenas()]) {
      const saida = await executarLauncher(exe, args, { ...opcoesDoProcesso(e), timeoutMs: TEMPO_LIMITE_LISTA_MS });
      if (saida.motivo !== 'ok') {
        // Cancelada: alguém pegou a trava (nada a registrar).
        const falha = saida.motivo === 'cancelado' ? null : (classificarFalha(saida) ?? 'desconhecida');
        if (falha) registrar(`blender: a lista do que já está baixado falhou (${falha})`);
        return null;
      }
      saidas.push(saida.stdout);
    }
    const [blender = '', cenas = ''] = saidas;
    return faltaPelasListas(blender, cenas);
  }

  /**
   * O que o status pergunta ao launcher, só com a trava livre: a versão (uma vez por abertura do app:
   * todo comando do launcher fala com o servidor) e, v0.12.1, se o Blender e as cenas já estão baixados
   * (a cada status), com o que falta. Sem a versão (sem internet, launcher bloqueado), as listas nem abrem.
   * Outra execução em andamento (download, lista de dispositivos, bateria): nada abre, e a resposta sai
   * sem o que falta (e sem a versão, se ela ainda não foi conferida).
   */
  async function perguntarAoLauncher(exe: string): Promise<{ versao: string | null; falta: FaltaNasListas | null }> {
    const guardada = versaoConferida?.exe === exe ? versaoConferida.versao : null;
    if (atual) return { versao: guardada, falta: null };
    const e = ocupar('status');
    try {
      const versao = guardada ?? (await lerVersao(exe, e));
      const falta = versao === null ? null : await lerProntoParaRodar(exe, e);
      return { versao, falta };
    } finally {
      liberar(e);
    }
  }

  async function lerStatus(): Promise<StatusBlender> {
    // v0.13.0: com outra execução em andamento (um download extraindo, por exemplo), o exe não é lido
    // agora: vale o que já foi conferido, e o resto espera o próximo status.
    const achado = acharLauncher(o.userData, existe);
    const exe = atual && achado !== launcherOficial ? achado : await acharLauncherOficial(null);
    if (!exe) versaoConferida = null;
    let espacoLivreBytes: number | null;
    try {
      espacoLivreBytes = await espacoLivre(o.userData);
    } catch {
      espacoLivreBytes = null;
    }
    // v0.12.1: o "pronto" sai das listas do launcher (true/false), com o que falta (o Blender, as cenas:
    // um download que parou no meio oferece só o resto); null quando não deu pra ler ou com o launcher
    // ocupado, e a tela oferece o download (com o tamanho e o tempo antes, e só depois do "sim").
    const lido = exe ? await perguntarAoLauncher(exe) : { versao: null, falta: null };
    const f = lido.falta;
    return {
      launcher: exe !== null,
      versaoLauncher: lido.versao,
      prontoParaRodar: f === null ? null : !f.blender && !f.cenas,
      falta: f,
      espacoLivreBytes,
    };
  }

  function status(): Promise<StatusBlender> {
    statusEmAndamento ??= lerStatus().finally(() => {
      statusEmAndamento = null;
    });
    return statusEmAndamento;
  }

  async function baixar(aoProgresso: (p: ProgressoBaixarBlender) => void): Promise<FimBaixarBlender> {
    const e = await pegarTrava('baixar');
    if (!e) return { ok: false, erro: ERRO_BLENDER_OCUPADO };
    const avisar = (p: ProgressoBaixarBlender) => {
      try {
        aoProgresso(p);
      } catch {
        // A tela pode ter fechado: o download segue.
      }
    };
    try {
      let exe = await acharLauncherOficial(e);
      if (!exe) {
        avisar({ etapa: 'launcher' });
        const r = await baixarLauncher(o.userData, {
          ...opcoesDoProcesso(e),
          fetch: o.fetch,
          raizDoSistema: o.raizDoSistema,
          existe,
          conferir,
          aoProgresso: (p) => avisar({ etapa: 'launcher', bytes: p.baixados, ...(p.total === null ? {} : { total: p.total }) }),
        });
        if (!r.ok) {
          registrar(`blender: o launcher não baixou (${r.falha})`);
          return r.falha === 'cancelado' ? { ok: false, cancelado: true } : { ok: false, erro: textoDaFalhaLauncher(r.falha) };
        }
        exe = r.exe;
        // O `baixarLauncher` já conferiu o SHA-256 e o `--version`: o status não confere de novo.
        launcherOficial = exe;
        versaoConferida = { exe, versao: VERSAO_LAUNCHER_TESTADA };
        registrar('blender: launcher baixado');
      }
      // v0.12.1: os bytes do Blender e das cenas vêm da barra do stderr (a barra sem medida fica pra quando
      // o launcher não disser).
      const preparo = await prepararBlender(exe, {
        ...opcoesDoProcesso(e),
        aoEtapa: (etapa) => avisar({ etapa }),
        aoBytes: (p) => avisar(p),
      });
      if (!preparo.ok) {
        registrar(`blender: o Blender e as cenas não baixaram (${preparo.falha})`);
        return preparo.falha === 'cancelado' ? { ok: false, cancelado: true } : { ok: false, erro: textoDaFalha(preparo.falha) };
      }
      registrar(`blender: Blender ${VERSAO_BLENDER} e cenas baixados`);
      return { ok: true };
    } catch (erro) {
      registrar('blender: o download parou por um erro', erro);
      return { ok: false, erro: ERRO_BLENDER_INESPERADO };
    } finally {
      liberar(e);
    }
  }

  async function listarDispositivos(nomeGpu: string): Promise<DispositivosBlender> {
    const e = await pegarTrava('dispositivos');
    if (!e) return { ok: false, erro: ERRO_BLENDER_OCUPADO };
    try {
      const exe = await acharLauncherOficial(e);
      if (!exe) return { ok: false, erro: ERRO_SEM_LAUNCHER };
      const saida = await executarLauncher(exe, argsDispositivos(), {
        ...opcoesDoProcesso(e),
        timeoutMs: TEMPO_LIMITE_DISPOSITIVOS_MS,
      });
      if (saida.motivo !== 'ok') {
        const falha = classificarFalha(saida) ?? 'desconhecida';
        registrar(`blender: a lista de dispositivos falhou (${falha})`);
        return { ok: false, erro: textoDaFalha(falha) };
      }
      const lista = lerDispositivos(saida.stdout).slice(0, MAX_DISPOSITIVOS);
      listados = lista;
      const escolha = escolhaDaPlaca(lista, nomeGpu);
      registrar(
        `blender: ${lista.length} ${lista.length === 1 ? 'dispositivo listado' : 'dispositivos listados'} (placa: ${escolha.ok ? 'achada' : escolha.motivo})`,
      );
      return { ok: true, lista, escolha };
    } catch (erro) {
      registrar('blender: a lista de dispositivos parou por um erro', erro);
      return { ok: false, erro: ERRO_BLENDER_INESPERADO };
    } finally {
      liberar(e);
    }
  }

  /**
   * v0.12.0: dois pedidos da lista ao mesmo tempo (a tela montando duas vezes) esperam o mesmo `devices`,
   * como o status: o segundo não volta "ocupado". A trava solta no `finally` do `listarDispositivos`, antes
   * da resposta chegar à tela: com a lista na mão, a bateria já pega a trava.
   */
  function dispositivos(nomeGpu: string): Promise<DispositivosBlender> {
    if (dispositivosEmAndamento?.nomeGpu === nomeGpu) return dispositivosEmAndamento.resposta;
    const resposta = listarDispositivos(nomeGpu).finally(() => {
      if (dispositivosEmAndamento?.resposta === resposta) dispositivosEmAndamento = null;
    });
    dispositivosEmAndamento = { nomeGpu, resposta };
    return resposta;
  }

  async function rodar(plano: PlanoBlender, aoProgresso: (p: ProgressoBlender) => void): Promise<FimBlender> {
    const e = await pegarTrava('rodar');
    if (!e) return fimSemRodar(ERRO_BLENDER_OCUPADO);
    try {
      const exe = await acharLauncherOficial(e);
      if (!exe) return fimSemRodar(ERRO_SEM_LAUNCHER, 'arquivos-faltando');
      const gpu = plano.gpu;
      // A placa tem de ser uma da última lista do `devices` (o nome exato que o launcher imprimiu).
      if (gpu && !listados.some((d) => d.tipo === gpu.tipo && (d.nomeLauncher === gpu.nome || d.nome === gpu.nome))) {
        registrar('blender: bateria recusada (placa fora da lista do devices)');
        return fimSemRodar(ERRO_PLACA_FORA_DA_LISTA);
      }
      const alvos = [plano.cpu ? 'processador' : null, gpu ? `placa de vídeo em ${gpu.tipo}` : null].filter((a) => a !== null);
      registrar(`blender: bateria começou (${alvos.join(' e ')})`);
      const r = await rodarBateriaBlender(exe, plano, {
        ...opcoesDoProcesso(e),
        ...(o.timeoutCenaMs === undefined ? {} : { timeoutMs: o.timeoutCenaMs }),
        aoProgresso,
      });
      const fim = fimDaBateria(r, plano);
      const valeram = fim.cenas.filter((c) => c.ok).length;
      registrar(
        `blender: bateria terminou (${valeram} de ${fim.cenas.length} cenas${fim.cancelado ? ', cancelada' : ''}${fim.falhaGeral ? `, ${fim.falhaGeral}` : ''})`,
      );
      return fim;
    } catch (erro) {
      registrar('blender: a bateria parou por um erro', erro);
      return fimSemRodar(ERRO_BLENDER_INESPERADO);
    } finally {
      liberar(e);
    }
  }

  function cancelar(): void {
    if (!atual) return;
    registrar(`blender: cancelado (${atual.tarefa})`);
    atual.controle.abort();
  }

  function encerrar(): void {
    // O taskkill espera aqui: um assíncrono morreria junto com o app antes de percorrer a árvore (o
    // blender.exe que o launcher abre não morre sozinho).
    for (const pid of [...pids]) matarAgora(pid);
    atual?.controle.abort();
  }

  function ocupado(): boolean {
    return atual?.tarefa === 'rodar';
  }

  return { status, baixar, dispositivos, rodar, cancelar, ocupado, encerrar };
}

/** A resposta do `blender:rodar` que nem chegou a rodar (ocupado, sem launcher, placa fora da lista). */
function fimSemRodar(erroGeral: string, falhaGeral: FalhaBlender = 'desconhecida'): FimBlender {
  return { cenas: [], cancelado: false, falhaGeral, erroGeral, execucoes: [] };
}

/** O que os canais usam do evento do `invoke`: quem pediu (o progresso vai só pra ele). */
export interface EventoDoCanal {
  sender: { isDestroyed(): boolean; send(canal: string, ...args: unknown[]): void };
}

/** O pedaço do `ipcMain` que os canais usam (o main passa o de verdade; os testes, um falso). */
export interface IpcDosCanais<E extends EventoDoCanal> {
  handle(canal: string, ouvinte: (evento: E, ...args: unknown[]) => unknown): void;
}

/** O progresso vai só pra janela que pediu, e só enquanto ela existe. */
function enviarProgresso(evento: EventoDoCanal, progresso: ProgressoBaixarBlender | ProgressoBlender): void {
  try {
    if (!evento.sender.isDestroyed()) evento.sender.send(CANAIS.blenderProgresso, progresso);
  } catch {
    // A janela fechou no meio do envio: o launcher segue (e o app fechando mata a árvore dele).
  }
}

/**
 * Os 5 canais `benchmaxxing:blender:*` no `ipcMain` (o main passa o dele e a `conferirRemetente`: só a
 * janela principal, na página do app). Cada canal confere o remetente antes de tudo. O nome da placa e
 * o plano que chegam são conferidos aqui: inválido é recusado (lança, como nos outros canais) sem
 * rodar nada. O progresso vai pelo evento `benchmaxxing:blender:progresso` pra quem pediu.
 */
export function registrarCanaisBlender<E extends EventoDoCanal>(
  ipc: IpcDosCanais<E>,
  conferirRemetente: (evento: E, canal: string) => void,
  blender: CanaisBlender,
  registrar: Registrar = () => {},
): void {
  ipc.handle(CANAIS.blenderStatus, (evento) => {
    conferirRemetente(evento, 'blender:status');
    return blender.status();
  });

  // A tela só pede depois do "sim" da pessoa (com o tamanho e o tempo estimado na frente).
  ipc.handle(CANAIS.blenderBaixar, (evento) => {
    conferirRemetente(evento, 'blender:baixar');
    return blender.baixar((p) => enviarProgresso(evento, p));
  });

  ipc.handle(CANAIS.blenderDispositivos, (evento, dado) => {
    conferirRemetente(evento, 'blender:dispositivos');
    const nomeGpu = conferirNomeGpu(dado);
    if (nomeGpu === null) {
      registrar('ipc: blender:dispositivos recusado (nome da placa inválido)');
      throw new Error('Nome da placa de vídeo inválido.');
    }
    return blender.dispositivos(nomeGpu);
  });

  ipc.handle(CANAIS.blenderRodar, (evento, dado) => {
    conferirRemetente(evento, 'blender:rodar');
    const plano = conferirPlanoBlender(dado);
    if (!plano) {
      registrar('ipc: blender:rodar recusado (plano inválido)');
      throw new Error('Plano do Blender inválido.');
    }
    return blender.rodar(plano, (p) => enviarProgresso(evento, p));
  });

  ipc.handle(CANAIS.blenderCancelar, (evento) => {
    conferirRemetente(evento, 'blender:cancelar');
    blender.cancelar();
  });
}
