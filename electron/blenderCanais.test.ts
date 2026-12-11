import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { lerSaidaBlender } from '../src/domain/blender/saidaLauncher';
import { TEXTO_NAO_LISTADA, TEXTO_PLACA_DESCONHECIDA, type DispositivoListado } from '../src/domain/blender/suporte';
import {
  TEXTO_IGPU_FORA_DA_BASE,
  TEXTO_POLARIS_SEM_SUPORTE,
  VERSAO_BLENDER,
  type AlvoBlender,
  type CenaBlender,
} from '../src/domain/blender/tipos';
import type { FimBlender, ProgressoBaixarBlender } from '../src/platform/plataforma';
import { matarArvoreAgora } from './benchs';
import { CANAIS } from './canais';
import {
  argsBaixarBlender,
  argsBaixarCenas,
  argsBenchmark,
  argsDispositivos,
  caminhoLauncher,
  conferirNomeGpu,
  conferirPlanoBlender,
  criarCanaisBlender,
  ERRO_BLENDER_OCUPADO,
  ERRO_PLACA_FORA_DA_LISTA,
  ERRO_SEM_LAUNCHER,
  escolhaDaPlaca,
  espacoLivreNoDisco,
  fimDaBateria,
  MAX_DISPOSITIVOS,
  NOME_LAUNCHER,
  NOME_ZIP_LAUNCHER,
  registrarCanaisBlender,
  TEMPO_LIMITE_DISPOSITIVOS_MS,
  TEMPO_LIMITE_VERSAO_MS,
  textoDaFalha,
  textoDaFalhaLauncher,
  URL_LAUNCHER,
  VERSAO_LAUNCHER_TESTADA,
  type EventoDoCanal,
  type ExecucaoCena,
  type FalhaBlender,
  type OpcoesCanaisBlender,
  type PlanoBlender,
  type ProgressoBlender,
} from './blender';

// O `matarArvore` e o `matarArvoreAgora` de verdade abrem o taskkill: aqui são falsos, pra nenhum teste
// matar processo de verdade (e pra conferir que são os padrões).
vi.mock('./benchs', async (importOriginal) => {
  const real = await importOriginal<typeof import('./benchs')>();
  return { ...real, matarArvore: vi.fn(), matarArvoreAgora: vi.fn() };
});

/*
 * Os canais do desktop (v0.12.0, Parte 4). Tudo aqui é sintético: o launcher, o `tar.exe` e o `fetch`
 * são falsos e respondem como a seção 2 do `_spec/v0.12.0-blender.md` diz (nada roda nem baixa de
 * verdade, e nenhum teste fala com site da Blender).
 */

// Rede proibida: um `fetch` de verdade que escapasse de um teste falha na hora.
beforeAll(() => {
  vi.stubGlobal('fetch', () => Promise.reject(new Error('sem rede nos testes')));
});
afterAll(() => {
  vi.unstubAllGlobals();
});

type Falso = EventEmitter & { pid: number; kill: () => boolean; stdout: EventEmitter; stderr: EventEmitter };

function processoFalso(pid: number): Falso {
  const filho = new EventEmitter() as Falso;
  filho.pid = pid;
  filho.kill = () => true;
  filho.stdout = new EventEmitter();
  filho.stderr = new EventEmitter();
  return filho;
}

interface Chamada {
  exe: string;
  args: string[];
  opcoes: Record<string, unknown>;
  filho: Falso;
}

type Resposta = { stdout?: string; stderr?: string; codigo: number | null } | null;

const USER_DATA = 'C:\\Users\\Ana\\AppData\\Roaming\\Benchmaxxing';
const CPU = 'AMD Ryzen 7 5700X 8-Core Processor';
const PLACA = 'AMD Radeon RX 9060 XT';
/** Como o launcher imprime a placa que liga o monitor (seção 2 da spec). */
const PLACA_LAUNCHER = `${PLACA} (Display)`;
/** O `devices` falso: o processador e a placa, uma linha cada, `nome<TAB>tipo` com CRLF. */
const DEVICES = `${CPU}\tCPU\r\n${PLACA_LAUNCHER}\tHIP\r\n`;

/** O array que o launcher imprime no stdout com `--json` (sintético, com os campos da seção 2). */
function jsonCena(cena: string, tipo: string, nome: string): string {
  const item = {
    timestamp: '2026-12-10T12:00:00',
    blender_version: { label: VERSAO_BLENDER },
    scene: { label: cena },
    device_info: { device_type: tipo, compute_devices: [{ type: tipo, name: nome }], num_cpu_threads: 16 },
    stats: { samples_per_minute: 112.43 },
  };
  return `${JSON.stringify([item], null, 2)}\n`;
}

/** O launcher falso: cada comando responde como a seção 2 da spec diz. */
function launcherFalso(args: string[]): Resposta {
  switch (args[0]) {
    case '--version':
      return { stdout: `benchmark-launcher-cli version ${VERSAO_LAUNCHER_TESTADA}\n`, codigo: 0 };
    case 'devices':
      return { stdout: DEVICES, codigo: 0 };
    case 'blender':
    case 'scenes':
      return { stderr: 'Downloading 100%', codigo: 0 };
    case 'benchmark': {
      const nome = args.includes('--device-name') ? (args[7] ?? '') : CPU;
      return { stdout: jsonCena(args[1] ?? '', args[5] ?? '', nome), stderr: 'Rendering...', codigo: 0 };
    }
    default:
      return { stderr: 'panic: comando desconhecido', codigo: 2 };
  }
}

/** O `tar` falso: confere o zip (relativo à pasta onde roda) e "extrai" o exe ali. */
function extrairFalso(args: string[], cwd: string): Resposta {
  fs.readFileSync(path.join(cwd, args[1] ?? ''));
  fs.writeFileSync(path.join(cwd, NOME_LAUNCHER), 'exe falso');
  return { codigo: 0 };
}

/**
 * Um `spawn` falso que guarda cada chamada e responde sozinho (no próximo tick); `null` deixa o processo
 * aberto (pra cancelar, tempo limite e trava). Padrão: o `tar.exe` extrai e o resto é o launcher falso.
 */
function spawnFalso(
  responder: (args: string[], n: number, exe: string) => Resposta = (args) => launcherFalso(args),
) {
  const chamadas: Chamada[] = [];
  const spawn = ((exe: string, args: string[], opcoes: Record<string, unknown>) => {
    const filho = processoFalso(1000 + chamadas.length);
    chamadas.push({ exe, args, opcoes, filho });
    const r = exe.toLowerCase().endsWith('tar.exe') ? extrairFalso(args, String(opcoes.cwd)) : responder(args, chamadas.length - 1, exe);
    if (r) {
      setTimeout(() => {
        if (r.stdout) filho.stdout.emit('data', Buffer.from(r.stdout));
        if (r.stderr) filho.stderr.emit('data', Buffer.from(r.stderr));
        filho.emit('close', r.codigo);
      }, 0);
    }
    return filho;
  }) as never;
  return { spawn, chamadas };
}

/** O cancelamento falso: o processo fecha na hora, como se o taskkill tivesse matado a árvore. */
function matarFalso() {
  return vi.fn((f: unknown) => {
    (f as Falso).emit('close', null);
  });
}

/** Os canais com tudo falso: launcher na pasta, espaço livre fixo, sem rede. */
function canaisDeTeste(mudar: Partial<OpcoesCanaisBlender> = {}, responder?: (args: string[], n: number) => Resposta) {
  const proc = spawnFalso(responder);
  const matar = matarFalso();
  const matarAgora = vi.fn();
  const log: string[] = [];
  const canais = criarCanaisBlender({
    userData: USER_DATA,
    registrar: (evento) => log.push(evento),
    spawn: proc.spawn,
    matar,
    matarAgora,
    existe: () => true,
    espacoLivre: async () => 50_000_000_000,
    ...mudar,
  });
  return { canais, proc, matar, matarAgora, log };
}

/* Download do launcher: o mesmo zip inventado dos testes do `baixarLauncher` (sintético). */
const ZIP_FALSO = [Uint8Array.from([0x50, 0x4b, 3, 4, 1, 2]), Uint8Array.from([5, 6, 7, 8])];

function corpo(pedacos: readonly Uint8Array[]): ReadableStream<Uint8Array> {
  let i = 0;
  return new ReadableStream<Uint8Array>({
    pull(c) {
      if (i < pedacos.length) c.enqueue(pedacos[i++]);
      else c.close();
    },
  });
}

function resposta(pedacos: readonly Uint8Array[] = ZIP_FALSO, init: ResponseInit = {}): Response {
  const tamanho = pedacos.reduce((s, p) => s + p.byteLength, 0);
  return new Response(corpo(pedacos), { status: 200, headers: { 'content-length': String(tamanho) }, ...init });
}

function fetchFalso(responder: () => Response) {
  const chamadas: string[] = [];
  const f = ((url: string | URL | Request) => {
    chamadas.push(String(url));
    return Promise.resolve().then(responder);
  }) as typeof fetch;
  return { fetch: f, chamadas };
}

/** Um userData temporário (com espaço e acento, como um de verdade), apagado no fim. */
async function comUserData(teste: (userData: string) => Promise<void>): Promise<void> {
  const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'Usuário bmx '));
  try {
    await teste(raiz);
  } finally {
    fs.rmSync(raiz, { recursive: true, force: true });
  }
}

const PLANO_COMPLETO: PlanoBlender = { cpu: true, gpu: { tipo: 'HIP', nome: PLACA_LAUNCHER } };
const SO_CPU: PlanoBlender = { cpu: true, gpu: null };
const nada = () => undefined;

describe('o que chega do renderer (v0.12.0)', () => {
  it('nome da placa do perfil: texto aparado, até 200 caracteres, sem controle', () => {
    expect(conferirNomeGpu('  Radeon RX 9060 XT 16 GB ')).toBe('Radeon RX 9060 XT 16 GB');
    expect(conferirNomeGpu('é'.repeat(200))).toBe('é'.repeat(200));
    // Conta caracteres de verdade (um emoji é 1), como o `argsBenchmark`.
    expect(conferirNomeGpu('🎮'.repeat(200))).toBe('🎮'.repeat(200));
    for (const errado of [undefined, null, 42, {}, ['RTX 5090'], '', '   ', 'x'.repeat(201), 'RTX\n5090', 'RTX\u0000', 'RTX\u009b5090']) {
      expect(conferirNomeGpu(errado), JSON.stringify(errado)).toBeNull();
    }
  });

  it('plano: cpu booleano e a placa em OptiX, HIP ou oneAPI com um nome que o argsBenchmark aceita', () => {
    expect(conferirPlanoBlender(SO_CPU)).toEqual(SO_CPU);
    expect(conferirPlanoBlender({ cpu: true })).toEqual(SO_CPU);
    expect(conferirPlanoBlender(PLANO_COMPLETO)).toEqual(PLANO_COMPLETO);
    const soPlaca = { cpu: false, gpu: { tipo: 'OPTIX', nome: 'NVIDIA GeForce RTX 5090' } };
    expect(conferirPlanoBlender(soPlaca)).toEqual(soPlaca);
    expect(conferirPlanoBlender({ cpu: false, gpu: { tipo: 'ONEAPI', nome: 'Intel(R) Arc(TM) A770 Graphics' } })).not.toBeNull();
    // Só os campos do plano saem: nada de caminho, exe ou argumento vindo da tela.
    expect(conferirPlanoBlender({ ...PLANO_COMPLETO, gpu: { ...PLANO_COMPLETO.gpu, exe: 'C:\\x.exe' }, args: ['--submit'] })).toEqual(
      PLANO_COMPLETO,
    );
  });

  it('plano recusado: forma errada, nada pra rodar, backend fora da bateria ou nome perigoso', () => {
    const placa = (gpu: unknown) => ({ cpu: true, gpu });
    for (const errado of [
      null,
      'cpu',
      [],
      { cpu: 'sim', gpu: null },
      { gpu: null },
      { cpu: false, gpu: null },
      placa('HIP'),
      placa({ tipo: 'CUDA', nome: 'NVIDIA GeForce RTX 5090' }),
      placa({ tipo: 'METAL', nome: 'Apple M4' }),
      placa({ tipo: 'hip', nome: PLACA }),
      placa({ tipo: 'CPU', nome: CPU }),
      placa({ tipo: 'HIP' }),
      placa({ tipo: 'HIP', nome: 42 }),
      placa({ tipo: 'HIP', nome: '' }),
      placa({ tipo: 'HIP', nome: '   ' }),
      placa({ tipo: 'HIP', nome: '--submit' }),
      placa({ tipo: 'HIP', nome: `${PLACA} --submit` }),
      placa({ tipo: 'HIP', nome: 'authenticate' }),
      placa({ tipo: 'HIP', nome: 'RX\n9060' }),
      placa({ tipo: 'HIP', nome: 'x'.repeat(201) }),
    ]) {
      expect(conferirPlanoBlender(errado), JSON.stringify(errado)).toBeNull();
    }
  });

  it('a placa do perfil na lista: o backend sai do nome; sem suporte no 4.5 → não listada, com o motivo', () => {
    const lista: DispositivoListado[] = [
      { nome: CPU, tipo: 'CPU', nomeLauncher: CPU },
      { nome: PLACA, tipo: 'HIP', nomeLauncher: PLACA_LAUNCHER },
    ];
    expect(escolhaDaPlaca(lista, 'Radeon RX 9060 XT 16 GB')).toEqual({ ok: true, dispositivo: lista[1] });
    // NVIDIA pelo nome → OptiX; a lista não tem: não listada (ou driver antigo, com a placa só em CUDA).
    expect(escolhaDaPlaca(lista, 'GeForce RTX 5090')).toEqual({ ok: false, motivo: 'nao-listada', texto: TEXTO_NAO_LISTADA });
    expect(
      escolhaDaPlaca([{ nome: 'NVIDIA GeForce RTX 3060', tipo: 'CUDA', nomeLauncher: 'NVIDIA GeForce RTX 3060' }], 'GeForce RTX 3060 12 GB'),
    ).toMatchObject({ ok: false, motivo: 'driver-antigo' });
    expect(escolhaDaPlaca(lista, 'Radeon RX 580')).toEqual({ ok: false, motivo: 'nao-listada', texto: TEXTO_POLARIS_SEM_SUPORTE });
    expect(escolhaDaPlaca(lista, 'AMD Radeon(TM) Graphics')).toEqual({ ok: false, motivo: 'nao-listada', texto: TEXTO_IGPU_FORA_DA_BASE });
    expect(escolhaDaPlaca(lista, 'Placa Misteriosa 9000')).toEqual({ ok: false, motivo: 'nao-listada', texto: TEXTO_PLACA_DESCONHECIDA });
  });
});

describe('fimDaBateria (v0.12.0)', () => {
  const T0 = Date.UTC(2026, 11, 10, 15, 0, 0);

  function cena(alvo: AlvoBlender, nome: CenaBlender, stdout: string, falha: FalhaBlender | null, de: number, ate: number): ExecucaoCena {
    return {
      alvo,
      cena: nome,
      falha,
      saida: {
        codigo: falha ? 1 : 0,
        motivo: falha ? 'falhou' : 'ok',
        stdout,
        stderr: falha ? 'Did not receive Benchmark JSON Data' : 'Rendering...',
        inicio: new Date(T0 + de * 1000),
        fim: new Date(T0 + ate * 1000),
      },
    };
  }

  it('lê cada cena no processo principal: a medida, a falha do launcher ou a frase do leitor', () => {
    const monsterCpu = jsonCena('monster', 'CPU', CPU);
    const fim = fimDaBateria(
      {
        cenas: [
          cena('cpu', 'monster', monsterCpu, null, 0, 60),
          cena('cpu', 'junkshop', '', 'cena-falhou', 60, 90),
          cena('cpu', 'classroom', jsonCena('classroom', 'CPU', CPU), null, 90, 150),
          cena('gpu', 'monster', jsonCena('monster', 'HIP', PLACA_LAUNCHER), null, 160, 200),
          // Terminou, mas rodou no processador: a saída não serve.
          cena('gpu', 'junkshop', jsonCena('junkshop', 'CPU', CPU), null, 200, 240),
          // A saída é de outra cena.
          cena('gpu', 'classroom', jsonCena('monster', 'HIP', PLACA_LAUNCHER), null, 240, 280),
        ],
        cancelado: false,
        falhaGeral: null,
      },
      PLANO_COMPLETO,
    );
    const lida = lerSaidaBlender(monsterCpu, { cena: 'monster', tipoDispositivo: 'CPU' });
    if (!lida.ok) throw new Error('a fixture sintética devia ser lida');
    expect(fim.cenas[0]).toEqual({ alvo: 'cpu', cena: 'monster', ok: true, medida: lida.cena });
    expect(fim.cenas[1]).toEqual({ alvo: 'cpu', cena: 'junkshop', ok: false, falha: 'cena-falhou', erro: textoDaFalha('cena-falhou') });
    expect(fim.cenas[2]).toMatchObject({ alvo: 'cpu', cena: 'classroom', ok: true });
    // O nome da placa sai sem " (Display)", como o leitor normaliza.
    expect(fim.cenas[3]).toEqual({
      alvo: 'gpu',
      cena: 'monster',
      ok: true,
      medida: {
        cena: 'monster',
        amostrasPorMinuto: 112.43,
        versaoBlender: VERSAO_BLENDER,
        tipoDispositivo: 'HIP',
        dispositivo: PLACA,
        threadsCpu: 16,
        momento: '2026-12-10T12:00:00',
      },
    });
    expect(fim.cenas[4]).toEqual({ alvo: 'gpu', cena: 'junkshop', ok: false, falha: null, erro: 'O teste rodou em CPU, e não em HIP.' });
    expect(fim.cenas[5]).toEqual({ alvo: 'gpu', cena: 'classroom', ok: false, falha: null, erro: 'O resultado não é da cena classroom.' });
    // As marcas de cada alvo: do primeiro início ao último fim, em ISO.
    expect(fim.execucoes).toEqual([
      { alvo: 'cpu', inicio: '2026-12-10T15:00:00.000Z', fim: '2026-12-10T15:02:30.000Z' },
      { alvo: 'gpu', inicio: '2026-12-10T15:02:40.000Z', fim: '2026-12-10T15:04:40.000Z' },
    ]);
    expect(fim).toMatchObject({ cancelado: false, falhaGeral: null, erroGeral: null });
    // Nada do stdout nem do stderr cru vai pra tela.
    expect(JSON.stringify(fim)).not.toMatch(/samples_per_minute|Rendering|Did not receive/);
  });

  it('falha geral e cancelado chegam com a frase; alvo que não rodou fica sem marca', () => {
    expect(fimDaBateria({ cenas: [], cancelado: false, falhaGeral: null }, SO_CPU)).toEqual({
      cenas: [],
      cancelado: false,
      falhaGeral: null,
      erroGeral: null,
      execucoes: [],
    });
    const geral = fimDaBateria(
      { cenas: [cena('cpu', 'monster', '', 'sem-internet', 0, 20)], cancelado: false, falhaGeral: 'sem-internet' },
      PLANO_COMPLETO,
    );
    expect(geral).toEqual({
      cenas: [{ alvo: 'cpu', cena: 'monster', ok: false, falha: 'sem-internet', erro: textoDaFalha('sem-internet') }],
      cancelado: false,
      falhaGeral: 'sem-internet',
      erroGeral: textoDaFalha('sem-internet'),
      execucoes: [{ alvo: 'cpu', inicio: '2026-12-10T15:00:00.000Z', fim: '2026-12-10T15:00:20.000Z' }],
    });
    const cancelado = fimDaBateria(
      {
        cenas: [cena('cpu', 'monster', jsonCena('monster', 'CPU', CPU), null, 0, 60), cena('cpu', 'junkshop', '', 'cancelado', 60, 70)],
        cancelado: true,
        falhaGeral: null,
      },
      SO_CPU,
    );
    expect(cancelado.cancelado).toBe(true);
    expect(cancelado.cenas[1]).toEqual({ alvo: 'cpu', cena: 'junkshop', ok: false, falha: 'cancelado', erro: textoDaFalha('cancelado') });
    // Uma cena da placa sem a placa no plano (não acontece): não vira medida.
    const semPlaca = fimDaBateria(
      { cenas: [cena('gpu', 'monster', jsonCena('monster', 'HIP', PLACA), null, 0, 10)], cancelado: false, falhaGeral: null },
      SO_CPU,
    );
    expect(semPlaca.cenas[0]).toMatchObject({ ok: false, falha: null });
  });
});

describe('espacoLivreNoDisco (v0.12.0)', () => {
  it('bavail × bsize da pasta; sem a pasta, a raiz do disco; sem as duas ou com número estranho, null', async () => {
    const lidos: string[] = [];
    const statfs = async (c: string) => {
      lidos.push(c);
      return { bavail: 1000, bsize: 4096 };
    };
    expect(await espacoLivreNoDisco(USER_DATA, statfs)).toBe(4_096_000);
    expect(lidos).toEqual([USER_DATA]);

    lidos.length = 0;
    const soRaiz = async (c: string) => {
      lidos.push(c);
      if (c !== 'D:\\') throw new Error('ENOENT');
      return { bavail: 2, bsize: 512 };
    };
    expect(await espacoLivreNoDisco('D:\\dados\\Benchmaxxing', soRaiz)).toBe(1024);
    expect(lidos).toEqual(['D:\\dados\\Benchmaxxing', 'D:\\']);

    const falha = async (): Promise<never> => {
      throw new Error('EIO');
    };
    expect(await espacoLivreNoDisco('E:\\x', falha)).toBeNull();
    expect(await espacoLivreNoDisco('E:\\x', async () => ({ bavail: Number.NaN, bsize: 4096 }))).toBeNull();
    expect(await espacoLivreNoDisco('E:\\x', async () => ({ bavail: -1, bsize: 4096 }))).toBeNull();
  });

  it('sem o statfs pedido, lê o disco de verdade', async () => {
    const livre = await espacoLivreNoDisco(os.tmpdir());
    expect(Number.isSafeInteger(livre)).toBe(true);
    expect(livre).toBeGreaterThanOrEqual(0);
  });
});

describe('criarCanaisBlender: status (v0.12.0)', () => {
  it('sem o launcher: nada abre; o espaço livre vem; "pronto" fica null até a conferência', async () => {
    const { canais, proc } = canaisDeTeste({ existe: () => false, espacoLivre: async () => 123 });
    expect(await canais.status()).toEqual({ launcher: false, versaoLauncher: null, prontoParaRodar: null, espacoLivreBytes: 123 });
    expect(proc.chamadas).toHaveLength(0);
  });

  it('com o launcher: o --version roda uma vez por abertura do app, no exe da pasta fixa, sem shell', async () => {
    const vistos: string[] = [];
    const { canais, proc } = canaisDeTeste({
      existe: (c) => {
        vistos.push(c);
        return true;
      },
    });
    const exe = caminhoLauncher(USER_DATA);
    const pronto = { launcher: true, versaoLauncher: VERSAO_LAUNCHER_TESTADA, prontoParaRodar: null, espacoLivreBytes: 50_000_000_000 };
    expect(await canais.status()).toEqual(pronto);
    expect(await canais.status()).toEqual(pronto);
    expect(proc.chamadas.map((c) => [c.exe, c.args])).toEqual([[exe, ['--version']]]);
    expect(proc.chamadas[0]?.opcoes).toMatchObject({ shell: false, windowsHide: true });
    expect(new Set(vistos)).toEqual(new Set([exe]));
  });

  it('pedidos ao mesmo tempo esperam o mesmo --version; versão que não veio não fica guardada', async () => {
    const { canais, proc } = canaisDeTeste({}, (args) =>
      args[0] === '--version' ? { stdout: 'erro', stderr: 'dial tcp: no such host', codigo: 1 } : launcherFalso(args),
    );
    const [a, b] = await Promise.all([canais.status(), canais.status()]);
    expect(a).toEqual(b);
    expect(a).toMatchObject({ launcher: true, versaoLauncher: null });
    expect(proc.chamadas).toHaveLength(1);
    await canais.status();
    expect(proc.chamadas).toHaveLength(2);
  });

  it('o espaço livre que falha vira null, e o status segue', async () => {
    const { canais } = canaisDeTeste({
      espacoLivre: async () => {
        throw new Error('EIO');
      },
    });
    expect(await canais.status()).toMatchObject({ launcher: true, versaoLauncher: VERSAO_LAUNCHER_TESTADA, espacoLivreBytes: null });
  });

  it('tempos limite: o do --version no status e o do devices na lista', async () => {
    expect(TEMPO_LIMITE_DISPOSITIVOS_MS).toBe(120_000);
    const { canais } = canaisDeTeste();
    const doStatus: number[] = [];
    const daLista: number[] = [];
    let tempos = doStatus;
    const real = globalThis.setTimeout;
    globalThis.setTimeout = ((fn: () => void, ms?: number) => {
      tempos.push(ms ?? 0);
      return real(fn, ms);
    }) as typeof setTimeout;
    try {
      await canais.status();
      tempos = daLista;
      await canais.dispositivos(PLACA);
    } finally {
      globalThis.setTimeout = real;
    }
    expect(doStatus).toContain(TEMPO_LIMITE_VERSAO_MS);
    expect(daLista).toContain(TEMPO_LIMITE_DISPOSITIVOS_MS);
  });
});

describe('criarCanaisBlender: download (v0.12.0)', () => {
  it('com o launcher: baixa o Blender e depois as cenas, avisando a etapa', async () => {
    const { canais, proc } = canaisDeTeste();
    const avisos: ProgressoBaixarBlender[] = [];
    expect(await canais.baixar((p) => avisos.push(p))).toEqual({ ok: true });
    expect(proc.chamadas.map((c) => c.args)).toEqual([argsBaixarBlender(), argsBaixarCenas()]);
    expect(avisos).toEqual([{ etapa: 'blender' }, { etapa: 'cenas' }]);
  });

  it('sem o launcher: baixa o zip, extrai, confere a versão e segue; o status depois não abre o launcher', async () => {
    await comUserData(async (userData) => {
      const rede = fetchFalso(() => resposta());
      const proc = spawnFalso();
      const canais = criarCanaisBlender({
        userData,
        spawn: proc.spawn,
        fetch: rede.fetch,
        raizDoSistema: 'D:\\Win',
        matar: matarFalso(),
        matarAgora: vi.fn(),
        espacoLivre: async () => 1,
      });
      const avisos: ProgressoBaixarBlender[] = [];
      expect(await canais.baixar((p) => avisos.push(p))).toEqual({ ok: true });
      expect(rede.chamadas).toEqual([URL_LAUNCHER]);
      expect(avisos).toEqual([
        { etapa: 'launcher' },
        { etapa: 'launcher', bytes: 6, total: 10 },
        { etapa: 'launcher', bytes: 10, total: 10 },
        { etapa: 'blender' },
        { etapa: 'cenas' },
      ]);
      const exe = caminhoLauncher(userData);
      expect(proc.chamadas.map((c) => [c.exe, c.args])).toEqual([
        ['D:\\Win\\System32\\tar.exe', ['-xf', NOME_ZIP_LAUNCHER]],
        [exe, ['--version']],
        [exe, argsBaixarBlender()],
        [exe, argsBaixarCenas()],
      ]);
      // O download já conferiu a versão: o status não abre o launcher de novo.
      expect(await canais.status()).toEqual({
        launcher: true,
        versaoLauncher: VERSAO_LAUNCHER_TESTADA,
        prontoParaRodar: null,
        espacoLivreBytes: 1,
      });
      expect(proc.chamadas).toHaveLength(4);
    });
  });

  it('as falhas viram a frase pra tela: a do launcher e a do Blender', async () => {
    await comUserData(async (userData) => {
      const proc = spawnFalso();
      const canais = criarCanaisBlender({
        userData,
        spawn: proc.spawn,
        fetch: fetchFalso(() => resposta([], { status: 404 })).fetch,
        matar: matarFalso(),
        matarAgora: vi.fn(),
      });
      expect(await canais.baixar(nada)).toEqual({ ok: false, erro: textoDaFalhaLauncher('http') });
      expect(proc.chamadas).toHaveLength(0);
    });
    const semInternet = canaisDeTeste({}, (args) =>
      args[0] === 'blender' ? { stderr: 'dial tcp: no such host', codigo: 1 } : launcherFalso(args),
    );
    expect(await semInternet.canais.baixar(nada)).toEqual({ ok: false, erro: textoDaFalha('sem-internet') });
    expect(semInternet.proc.chamadas).toHaveLength(1);
    expect(semInternet.log.at(-1)).toBe('blender: o Blender e as cenas não baixaram (sem-internet)');
  });

  it('cancelado no meio: sem frase, matando a árvore do launcher', async () => {
    const { canais, proc, matar } = canaisDeTeste({}, (args) => (args[0] === 'scenes' ? null : launcherFalso(args)));
    const fim = canais.baixar(nada);
    await vi.waitFor(() => expect(proc.chamadas).toHaveLength(2));
    canais.cancelar();
    expect(await fim).toEqual({ ok: false, cancelado: true });
    expect(matar).toHaveBeenCalledTimes(1);
    expect(matar.mock.calls[0]?.[0]).toBe(proc.chamadas[1]?.filho);
  });

  it('a tela que lança no progresso não derruba o download', async () => {
    const { canais } = canaisDeTeste();
    expect(
      await canais.baixar(() => {
        throw new Error('tela fechou');
      }),
    ).toEqual({ ok: true });
  });
});

describe('criarCanaisBlender: uma execução por vez (v0.12.0)', () => {
  it('com o download rodando, o resto recusa sem abrir nada; a trava solta no fim', async () => {
    const { canais, proc } = canaisDeTeste({}, (args) => (args[0] === 'blender' ? null : launcherFalso(args)));
    const download = canais.baixar(nada);
    await vi.waitFor(() => expect(proc.chamadas).toHaveLength(1));
    expect(await canais.baixar(nada)).toEqual({ ok: false, erro: ERRO_BLENDER_OCUPADO });
    expect(await canais.dispositivos(PLACA)).toEqual({ ok: false, erro: ERRO_BLENDER_OCUPADO });
    expect(await canais.rodar(SO_CPU, nada)).toEqual({
      cenas: [],
      cancelado: false,
      falhaGeral: 'desconhecida',
      erroGeral: ERRO_BLENDER_OCUPADO,
      execucoes: [],
    });
    // O status responde sem abrir o launcher (a versão fica pra depois).
    expect(await canais.status()).toMatchObject({ launcher: true, versaoLauncher: null });
    expect(proc.chamadas).toHaveLength(1);

    // O download do Blender termina, as cenas baixam e a trava solta.
    proc.chamadas[0]?.filho.emit('close', 0);
    expect(await download).toEqual({ ok: true });
    expect((await canais.rodar(SO_CPU, nada)).cenas.map((c) => c.ok)).toEqual([true, true, true]);
  });

  it('o status cede o lugar: quem chega pra rodar cancela o --version e espera ele fechar', async () => {
    const { canais, proc, matar } = canaisDeTeste({}, (args) => (args[0] === '--version' ? null : launcherFalso(args)));
    const status = canais.status();
    await vi.waitFor(() => expect(proc.chamadas).toHaveLength(1));
    const fim = await canais.rodar(SO_CPU, nada);
    expect(matar).toHaveBeenCalledTimes(1);
    expect(matar.mock.calls[0]?.[0]).toBe(proc.chamadas[0]?.filho);
    expect(await status).toMatchObject({ launcher: true, versaoLauncher: null });
    expect(fim.cenas.map((c) => c.ok)).toEqual([true, true, true]);
    expect(proc.chamadas.map((c) => c.args[0])).toEqual(['--version', 'benchmark', 'benchmark', 'benchmark']);
  });
});

describe('criarCanaisBlender: dispositivos (v0.12.0)', () => {
  it('sem o launcher: a frase, sem abrir nada (e a bateria também)', async () => {
    const { canais, proc } = canaisDeTeste({ existe: () => false });
    expect(await canais.dispositivos(PLACA)).toEqual({ ok: false, erro: ERRO_SEM_LAUNCHER });
    expect(await canais.rodar(SO_CPU, nada)).toEqual({
      cenas: [],
      cancelado: false,
      falhaGeral: 'arquivos-faltando',
      erroGeral: ERRO_SEM_LAUNCHER,
      execucoes: [],
    });
    expect(proc.chamadas).toHaveLength(0);
  });

  it('a lista do devices e a placa do perfil escolhida pelo nome', async () => {
    const { canais, proc } = canaisDeTeste();
    const placa = { nome: PLACA, tipo: 'HIP', nomeLauncher: PLACA_LAUNCHER };
    expect(await canais.dispositivos('Radeon RX 9060 XT 16 GB')).toEqual({
      ok: true,
      lista: [{ nome: CPU, tipo: 'CPU', nomeLauncher: CPU }, placa],
      escolha: { ok: true, dispositivo: placa },
    });
    expect(proc.chamadas.map((c) => c.args)).toEqual([argsDispositivos()]);
    // Placa que o Blender 4.5 não usa: a lista vem, e a escolha diz o motivo.
    expect(await canais.dispositivos('Radeon RX 580')).toMatchObject({
      ok: true,
      escolha: { ok: false, motivo: 'nao-listada', texto: TEXTO_POLARIS_SEM_SUPORTE },
    });
  });

  it('dois pedidos da lista ao mesmo tempo (a tela montando duas vezes) esperam o mesmo devices, sem "ocupado"', async () => {
    const { canais, proc } = canaisDeTeste();
    const [a, b] = await Promise.all([canais.dispositivos(PLACA), canais.dispositivos(PLACA)]);
    expect(a).toMatchObject({ ok: true, escolha: { ok: true } });
    expect(b).toEqual(a);
    expect(proc.chamadas.map((c) => c.args)).toEqual([argsDispositivos()]);
    // A trava solta antes da resposta: com a lista na mão, a bateria já roda.
    const fim = await canais.dispositivos(PLACA).then(() => canais.rodar(PLANO_COMPLETO, nada));
    expect(fim.erroGeral).toBeNull();
    expect(fim.cenas.map((c) => c.ok)).toEqual([true, true, true, true, true, true]);
    // Respondido, o pedido seguinte roda o devices de novo (a lista pode ter mudado).
    expect(proc.chamadas.filter((c) => c.args[0] === 'devices')).toHaveLength(2);
  });

  it('a falha do launcher vira a frase; a lista é cortada no teto', async () => {
    const semInternet = canaisDeTeste({}, () => ({ stderr: 'error communicating with server', codigo: 1 }));
    expect(await semInternet.canais.dispositivos(PLACA)).toEqual({ ok: false, erro: textoDaFalha('sem-internet') });
    const muitos = Array.from({ length: 40 }, (_, i) => `Placa ${i}\tHIP`).join('\n');
    const longa = canaisDeTeste({}, () => ({ stdout: muitos, codigo: 0 }));
    const r = await longa.canais.dispositivos(PLACA);
    expect(r.ok && r.lista).toHaveLength(MAX_DISPOSITIVOS);
  });
});

describe('criarCanaisBlender: bateria (v0.12.0)', () => {
  it('só aceita uma placa da última lista do devices, no mesmo backend', async () => {
    const { canais, proc } = canaisDeTeste();
    expect(await canais.rodar(PLANO_COMPLETO, nada)).toEqual({
      cenas: [],
      cancelado: false,
      falhaGeral: 'desconhecida',
      erroGeral: ERRO_PLACA_FORA_DA_LISTA,
      execucoes: [],
    });
    expect(proc.chamadas).toHaveLength(0);
    await canais.dispositivos(PLACA);
    expect((await canais.rodar({ cpu: false, gpu: { tipo: 'OPTIX', nome: PLACA_LAUNCHER } }, nada)).erroGeral).toBe(
      ERRO_PLACA_FORA_DA_LISTA,
    );
    expect(proc.chamadas).toHaveLength(1);
    // O nome da lista (com ou sem " (Display)") roda.
    expect((await canais.rodar(PLANO_COMPLETO, nada)).cenas.map((c) => c.ok)).toEqual([true, true, true, true, true, true]);
    expect((await canais.rodar({ cpu: false, gpu: { tipo: 'HIP', nome: PLACA } }, nada)).cenas).toHaveLength(3);
  });

  it('CPU → GPU, progresso repassado, cada cena lida aqui; a resposta não leva o stdout cru', async () => {
    const { canais, proc } = canaisDeTeste({}, (args) =>
      args[0] === 'benchmark' && args[1] === 'junkshop' && args[5] === 'CPU'
        ? { stderr: 'Did not receive Benchmark JSON Data', codigo: 1 }
        : launcherFalso(args),
    );
    await canais.dispositivos(PLACA);
    const avisos: ProgressoBlender[] = [];
    const fim = await canais.rodar(PLANO_COMPLETO, (p) => avisos.push(p));
    expect(proc.chamadas.slice(1).map((c) => c.args)).toEqual([
      argsBenchmark('monster', 'CPU'),
      argsBenchmark('junkshop', 'CPU'),
      argsBenchmark('classroom', 'CPU'),
      argsBenchmark('monster', 'HIP', PLACA_LAUNCHER),
      argsBenchmark('junkshop', 'HIP', PLACA_LAUNCHER),
      argsBenchmark('classroom', 'HIP', PLACA_LAUNCHER),
    ]);
    expect(avisos).toHaveLength(12);
    expect(avisos[3]).toEqual({ alvo: 'cpu', cena: 'junkshop', indice: 2, total: 6, estado: 'falhou' });
    // O fim de cada cena leva a cena lida aqui (a tela cheia mostra as amostras antes do fim).
    expect(avisos.at(-1)).toEqual({
      alvo: 'gpu',
      cena: 'classroom',
      indice: 6,
      total: 6,
      estado: 'terminou',
      medida: {
        cena: 'classroom',
        amostrasPorMinuto: 112.43,
        versaoBlender: VERSAO_BLENDER,
        tipoDispositivo: 'HIP',
        dispositivo: PLACA,
        threadsCpu: 16,
        momento: '2026-12-10T12:00:00',
      },
    });
    expect(avisos[1]?.medida).toMatchObject({ cena: 'monster', tipoDispositivo: 'CPU', dispositivo: CPU });
    expect(JSON.stringify(avisos)).not.toMatch(/samples_per_minute|Rendering|Did not receive/);
    expect(fim.cenas.map((c) => `${c.alvo}:${c.cena}:${c.ok ? 'ok' : c.falha}`)).toEqual([
      'cpu:monster:ok',
      'cpu:junkshop:cena-falhou',
      'cpu:classroom:ok',
      'gpu:monster:ok',
      'gpu:junkshop:ok',
      'gpu:classroom:ok',
    ]);
    expect(fim.cenas[1]).toEqual({ alvo: 'cpu', cena: 'junkshop', ok: false, falha: 'cena-falhou', erro: textoDaFalha('cena-falhou') });
    const placa = fim.cenas[3];
    expect(placa?.ok && placa.medida).toMatchObject({ tipoDispositivo: 'HIP', dispositivo: PLACA, amostrasPorMinuto: 112.43 });
    expect(fim.execucoes.map((e) => e.alvo)).toEqual(['cpu', 'gpu']);
    for (const e of fim.execucoes) expect(Date.parse(e.fim)).toBeGreaterThanOrEqual(Date.parse(e.inicio));
    expect(fim).toMatchObject({ cancelado: false, falhaGeral: null, erroGeral: null });
    expect(JSON.stringify(fim)).not.toMatch(/samples_per_minute|Rendering|Did not receive/);
  });

  it('cena presa passa do tempo e segue pra próxima, matando a árvore dela', async () => {
    const { canais, matar } = canaisDeTeste({ timeoutCenaMs: 10 }, (args) => (args[1] === 'junkshop' ? null : launcherFalso(args)));
    const fim = await canais.rodar(SO_CPU, nada);
    expect(fim.cenas.map((c) => (c.ok ? 'ok' : c.falha))).toEqual(['ok', 'tempo', 'ok']);
    expect(matar).toHaveBeenCalledTimes(1);
  });

  it('cancelado no meio: para tudo, matando a árvore', async () => {
    const { canais, proc, matar } = canaisDeTeste({}, (args) => (args[1] === 'junkshop' ? null : launcherFalso(args)));
    const fim = await canais.rodar(SO_CPU, (p) => {
      if (p.indice === 2 && p.estado === 'comecou') setTimeout(() => canais.cancelar(), 0);
    });
    expect(fim.cancelado).toBe(true);
    expect(fim.cenas.map((c) => (c.ok ? 'ok' : c.falha))).toEqual(['ok', 'cancelado']);
    expect(matar).toHaveBeenCalledTimes(1);
    expect(proc.chamadas).toHaveLength(2);
  });

  it('cancelar sem nada rodando não faz nada', () => {
    const { canais, matar, log } = canaisDeTeste();
    canais.cancelar();
    expect(matar).not.toHaveBeenCalled();
    expect(log).toEqual([]);
  });
});

describe('criarCanaisBlender: o app fechando (v0.12.0)', () => {
  it('mata a árvore de cada processo aberto, esperando, e cancela o resto; o que fechou sai da lista', async () => {
    const { canais, proc, matarAgora } = canaisDeTeste({}, (args) => (args[0] === 'benchmark' ? null : launcherFalso(args)));
    const fim = canais.rodar(SO_CPU, nada);
    await vi.waitFor(() => expect(proc.chamadas).toHaveLength(1));
    canais.encerrar();
    expect(matarAgora).toHaveBeenCalledTimes(1);
    expect(matarAgora).toHaveBeenCalledWith(proc.chamadas[0]?.filho.pid);
    expect((await fim).cancelado).toBe(true);
    canais.encerrar();
    expect(matarAgora).toHaveBeenCalledTimes(1);
  });

  it('sem `matarAgora` pedido, o padrão é o matarArvoreAgora do benchs', async () => {
    const proc = spawnFalso((args) => (args[0] === 'devices' ? null : launcherFalso(args)));
    const canais = criarCanaisBlender({ userData: USER_DATA, spawn: proc.spawn, matar: matarFalso(), existe: () => true });
    const fim = canais.dispositivos(PLACA);
    await vi.waitFor(() => expect(proc.chamadas).toHaveLength(1));
    canais.encerrar();
    expect(vi.mocked(matarArvoreAgora)).toHaveBeenCalledWith(proc.chamadas[0]?.filho.pid);
    expect(await fim).toEqual({ ok: false, erro: textoDaFalha('cancelado') });
  });
});

/** O evento falso de um `invoke`: de que janela veio e o que foi mandado de volta pra ela. */
interface EventoFalso extends EventoDoCanal {
  janela: 'principal' | 'outra';
  enviados: { canal: string; dado: unknown }[];
}

function eventoFalso(janela: EventoFalso['janela'] = 'principal', destruida: () => boolean = () => false): EventoFalso {
  const enviados: EventoFalso['enviados'] = [];
  return {
    janela,
    enviados,
    sender: {
      isDestroyed: destruida,
      send: (canal: string, dado: unknown) => {
        enviados.push({ canal, dado });
      },
    },
  };
}

/**
 * Os canais registrados num `ipcMain` falso, com uma `conferirRemetente` falsa como a do main: só a
 * janela principal passa (a outra lança, como a de verdade).
 */
function montarCanais(mudar: Partial<OpcoesCanaisBlender> = {}, responder?: (args: string[], n: number) => Resposta) {
  const base = canaisDeTeste(mudar, responder);
  const ouvintes = new Map<string, (evento: EventoFalso, ...args: unknown[]) => unknown>();
  const remetentes: string[] = [];
  registrarCanaisBlender<EventoFalso>(
    {
      handle: (canal, ouvinte) => {
        ouvintes.set(canal, ouvinte);
      },
    },
    (evento, canal) => {
      remetentes.push(canal);
      if (evento.janela !== 'principal') throw new Error('Pedido recusado.');
    },
    base.canais,
    (evento) => base.log.push(evento),
  );
  const chamar = (canal: string, evento: EventoFalso, ...args: unknown[]): unknown => {
    const ouvinte = ouvintes.get(canal);
    if (!ouvinte) throw new Error(`sem o canal ${canal}`);
    return ouvinte(evento, ...args);
  };
  return { ...base, ouvintes, remetentes, chamar };
}

describe('registrarCanaisBlender: os canais no ipcMain (v0.12.0)', () => {
  it('os 5 canais da spec, cada um conferindo o remetente antes de tudo: de fora, nada roda', () => {
    const { ouvintes, remetentes, chamar, proc, matar } = montarCanais();
    expect([...ouvintes.keys()]).toEqual([
      'benchmaxxing:blender:status',
      'benchmaxxing:blender:baixar',
      'benchmaxxing:blender:dispositivos',
      'benchmaxxing:blender:rodar',
      'benchmaxxing:blender:cancelar',
    ]);
    expect(CANAIS.blenderProgresso).toBe('benchmaxxing:blender:progresso');
    const fora = eventoFalso('outra');
    const pedidos: [string, unknown[]][] = [
      [CANAIS.blenderStatus, []],
      [CANAIS.blenderBaixar, []],
      [CANAIS.blenderDispositivos, [PLACA]],
      [CANAIS.blenderRodar, [SO_CPU]],
      [CANAIS.blenderCancelar, []],
    ];
    for (const [canal, args] of pedidos) expect(() => chamar(canal, fora, ...args), canal).toThrow('Pedido recusado.');
    expect(remetentes).toEqual(['blender:status', 'blender:baixar', 'blender:dispositivos', 'blender:rodar', 'blender:cancelar']);
    expect(proc.chamadas).toHaveLength(0);
    expect(matar).not.toHaveBeenCalled();
    expect(fora.enviados).toEqual([]);
  });

  it('o status pelo canal', async () => {
    const { chamar } = montarCanais({ existe: () => false, espacoLivre: async () => 7 });
    expect(await chamar(CANAIS.blenderStatus, eventoFalso())).toEqual({
      launcher: false,
      versaoLauncher: null,
      prontoParaRodar: null,
      espacoLivreBytes: 7,
    });
  });

  it('o progresso vai pra quem pediu, pelo evento de progresso, e só enquanto a janela existe', async () => {
    const { chamar } = montarCanais();
    const janela = eventoFalso();
    expect(await chamar(CANAIS.blenderBaixar, janela)).toEqual({ ok: true });
    expect(janela.enviados).toEqual([
      { canal: 'benchmaxxing:blender:progresso', dado: { etapa: 'blender' } },
      { canal: 'benchmaxxing:blender:progresso', dado: { etapa: 'cenas' } },
    ]);

    const rodou = eventoFalso();
    const fim = (await chamar(CANAIS.blenderRodar, rodou, SO_CPU)) as FimBlender;
    expect(fim.cenas.map((c) => c.ok)).toEqual([true, true, true]);
    expect(rodou.enviados.map((e) => e.canal)).toEqual(Array<string>(6).fill(CANAIS.blenderProgresso));
    expect(rodou.enviados[0]?.dado).toEqual({ alvo: 'cpu', cena: 'monster', indice: 1, total: 3, estado: 'comecou' });
    expect(rodou.enviados.at(-1)?.dado).toEqual({
      alvo: 'cpu',
      cena: 'classroom',
      indice: 3,
      total: 3,
      estado: 'terminou',
      medida: {
        cena: 'classroom',
        amostrasPorMinuto: 112.43,
        versaoBlender: VERSAO_BLENDER,
        tipoDispositivo: 'CPU',
        dispositivo: CPU,
        threadsCpu: 16,
        momento: '2026-12-10T12:00:00',
      },
    });

    // A janela fechou: nada é mandado, e a bateria termina do mesmo jeito.
    let fechada = false;
    const fechou = eventoFalso('principal', () => fechada);
    const promessa = chamar(CANAIS.blenderRodar, fechou, SO_CPU) as Promise<FimBlender>;
    fechada = true;
    expect((await promessa).cenas.map((c) => c.ok)).toEqual([true, true, true]);
    expect(fechou.enviados).toEqual([]);

    // Mandar que lança (janela destruída no meio do envio) não derruba nada.
    const quebrada: EventoFalso = {
      ...eventoFalso(),
      sender: {
        isDestroyed: () => false,
        send: () => {
          throw new Error('Object has been destroyed');
        },
      },
    };
    expect(((await chamar(CANAIS.blenderRodar, quebrada, SO_CPU)) as FimBlender).cenas).toHaveLength(3);
  });

  it('o nome da placa e o plano são conferidos: inválido é recusado sem rodar nada', async () => {
    const { chamar, proc, log } = montarCanais();
    const janela = eventoFalso();
    // O nome só serve pra achar a placa na lista (nunca vira caminho nem argumento): vale texto curto sem controle.
    for (const errado of [{ nome: PLACA }, 'RTX\n5090', 'x'.repeat(201), '', 42]) {
      expect(() => chamar(CANAIS.blenderDispositivos, janela, errado), String(errado)).toThrow('Nome da placa de vídeo inválido.');
    }
    for (const errado of [
      { cpu: true, gpu: { tipo: 'HIP', nome: '--submit' } },
      { cpu: true, gpu: { tipo: 'CUDA', nome: 'NVIDIA GeForce RTX 5090' } },
      { cpu: false, gpu: null },
      'C:\\Windows\\System32\\calc.exe',
      undefined,
    ]) {
      expect(() => chamar(CANAIS.blenderRodar, janela, errado), JSON.stringify(errado)).toThrow('Plano do Blender inválido.');
    }
    expect(proc.chamadas).toHaveLength(0);
    expect(log).toEqual([
      ...Array<string>(5).fill('ipc: blender:dispositivos recusado (nome da placa inválido)'),
      ...Array<string>(5).fill('ipc: blender:rodar recusado (plano inválido)'),
    ]);
    // O nome que vale chega aparado.
    expect(await chamar(CANAIS.blenderDispositivos, janela, '  Radeon RX 9060 XT 16 GB  ')).toMatchObject({
      ok: true,
      escolha: { ok: true },
    });
  });

  it('cancelar pelo canal mata a árvore do que está rodando', async () => {
    const { chamar, proc, matar } = montarCanais({}, (args) => (args[0] === 'benchmark' ? null : launcherFalso(args)));
    const janela = eventoFalso();
    const fim = chamar(CANAIS.blenderRodar, janela, SO_CPU) as Promise<FimBlender>;
    await vi.waitFor(() => expect(proc.chamadas).toHaveLength(1));
    expect(chamar(CANAIS.blenderCancelar, janela)).toBeUndefined();
    expect((await fim).cancelado).toBe(true);
    expect(matar).toHaveBeenCalledTimes(1);
  });
});

describe('criarCanaisBlender: o fluxo inteiro (v0.12.0)', () => {
  it('nenhum processo leva submit nem authenticate; o log não leva caminho nem nome de peça', async () => {
    await comUserData(async (userData) => {
      const proc = spawnFalso();
      const log: string[] = [];
      const canais = criarCanaisBlender({
        userData,
        registrar: (evento) => log.push(evento),
        spawn: proc.spawn,
        fetch: fetchFalso(() => resposta()).fetch,
        matar: matarFalso(),
        matarAgora: vi.fn(),
        espacoLivre: async () => 1,
      });
      expect(await canais.status()).toMatchObject({ launcher: false });
      expect(await canais.baixar(nada)).toEqual({ ok: true });
      expect(await canais.status()).toMatchObject({ launcher: true, versaoLauncher: VERSAO_LAUNCHER_TESTADA });
      expect(await canais.dispositivos('Radeon RX 9060 XT 16 GB')).toMatchObject({ ok: true, escolha: { ok: true } });
      const fim = await canais.rodar(PLANO_COMPLETO, nada);
      expect(fim.cenas.every((c) => c.ok)).toBe(true);
      // tar, --version, Blender, cenas, devices e as 6 cenas.
      expect(proc.chamadas).toHaveLength(11);
      for (const c of proc.chamadas) {
        expect(c.opcoes.shell).toBe(false);
        for (const a of c.args) expect(a).not.toMatch(/submit|authenticate/i);
      }
      expect(log.length).toBeGreaterThan(0);
      for (const linha of log) {
        expect(linha).not.toContain(userData);
        expect(linha).not.toMatch(/Radeon|Ryzen|RX 9060/);
      }
    });
  });
});
