import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { lerSaidaBlender } from '../src/domain/blender/saidaLauncher';
import { CENAS_BLENDER, VERSAO_BLENDER, type CenaBlender, type TipoDispositivo } from '../src/domain/blender/tipos';
import { FOLGA_MATAR_MS, matarArvore } from './benchs';
import {
  acharLauncher,
  argsBaixarBlender,
  argsBaixarCenas,
  argsBenchmark,
  argsDispositivos,
  argsVersao,
  baixarLauncher,
  caminhoLauncher,
  caminhoZipLauncher,
  classificarFalha,
  comandoExtrair,
  executarLauncher,
  LIMITE_STDERR,
  LIMITE_STDOUT_PADRAO,
  LIMITE_ZIP_LAUNCHER,
  lerVersaoLauncher,
  NOME_LAUNCHER,
  NOME_ZIP_LAUNCHER,
  pastaLauncher,
  prepararBlender,
  rodarBateriaBlender,
  TEMPO_LIMITE_CENA_MS,
  TEMPO_LIMITE_DOWNLOAD_MS,
  TEMPO_LIMITE_EXTRAIR_MS,
  TEMPO_LIMITE_LAUNCHER_MS,
  TEMPO_LIMITE_VERSAO_MS,
  textoDaFalha,
  textoDaFalhaLauncher,
  URL_LAUNCHER,
  VERSAO_LAUNCHER_TESTADA,
  type FalhaBlender,
  type FalhaLauncher,
  type ProgressoBlender,
  type ProgressoDownload,
  type SaidaLauncher,
} from './blender';

// O `matarArvore` de verdade abre o taskkill: aqui ele é falso, pra conferir que é o padrão do
// `executarLauncher` e pra nenhum teste sem `matar` matar processo de verdade.
vi.mock('./benchs', async (importOriginal) => {
  const real = await importOriginal<typeof import('./benchs')>();
  return { ...real, matarArvore: vi.fn() };
});

/*
 * Tudo aqui é sintético: as saídas e as mensagens do launcher foram montadas a partir da seção 2 da
 * spec (`_spec/v0.12.0-blender.md`), sem rodar o `benchmark-launcher-cli.exe` de verdade. Viram reais
 * na conferência no PC de casa (seção 13).
 */

type Falso = EventEmitter & { pid: number; kill: () => boolean; stdout: EventEmitter; stderr: EventEmitter };

/** Um processo falso: os eventos que o `executarLauncher` ouve, com stdout e stderr. */
function processoFalso(pid = 4321): Falso {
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

/**
 * Um `spawn` falso que guarda cada chamada e responde sozinho (no próximo tick) com o que `responder`
 * devolver: stdout, stderr e código; `null` deixa o processo aberto (pra tempo limite, cancelamento e trava).
 */
function spawnFalso(responder: (args: string[], n: number) => { stdout?: string; stderr?: string; codigo: number | null } | null) {
  const chamadas: Chamada[] = [];
  const spawn = ((exe: string, args: string[], opcoes: Record<string, unknown>) => {
    const filho = processoFalso(1000 + chamadas.length);
    chamadas.push({ exe, args, opcoes, filho });
    const r = responder(args, chamadas.length - 1);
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

const CPU_FALSA = 'AMD Ryzen 7 5700X 8-Core Processor';

/** O array que o launcher imprime no stdout, com os campos da seção 2 da spec (sintético). */
function jsonCena(cena: string, tipo: string, nome: string): string {
  const item = {
    timestamp: '2026-12-10T12:00:00',
    blender_version: { label: VERSAO_BLENDER },
    scene: { label: cena },
    device_info: {
      device_type: tipo,
      compute_devices: [{ type: tipo, name: nome }],
      num_cpu_threads: 16,
    },
    stats: { samples_per_minute: 112.43 },
  };
  return `${JSON.stringify([item], null, 2)}\n`;
}

const JSON_CENA = jsonCena('monster', 'CPU', CPU_FALSA);

function saida(parcial: Partial<SaidaLauncher>): SaidaLauncher {
  return { codigo: 0, motivo: 'ok', stdout: JSON_CENA, stderr: '', inicio: new Date(0), fim: new Date(1), ...parcial };
}

describe('constantes e caminho do launcher', () => {
  it('nome, versão testada e tempos limite da spec', () => {
    expect(NOME_LAUNCHER).toBe('benchmark-launcher-cli.exe');
    expect(VERSAO_LAUNCHER_TESTADA).toBe('3.3.0');
    expect(TEMPO_LIMITE_CENA_MS).toBe(600_000);
    expect(TEMPO_LIMITE_DOWNLOAD_MS).toBe(7_200_000);
    expect(LIMITE_STDOUT_PADRAO).toBe(4 * 1024 * 1024);
    expect(LIMITE_STDERR).toBe(64 * 1024);
  });

  it('caminho fixo: <userData>\\blender\\benchmark-launcher-cli.exe', () => {
    expect(caminhoLauncher('C:\\Users\\Ana\\AppData\\Roaming\\Benchmaxxing')).toBe(
      'C:\\Users\\Ana\\AppData\\Roaming\\Benchmaxxing\\blender\\benchmark-launcher-cli.exe',
    );
  });

  it('acharLauncher só olha o caminho fixo', () => {
    const vistos: string[] = [];
    const tudo = (c: string) => {
      vistos.push(c);
      return true;
    };
    expect(acharLauncher('D:\\dados', tudo)).toBe('D:\\dados\\blender\\benchmark-launcher-cli.exe');
    expect(vistos).toEqual(['D:\\dados\\blender\\benchmark-launcher-cli.exe']);
    expect(acharLauncher('D:\\dados', () => false)).toBeNull();
  });

  it('acharLauncher sem a função de conferir olha o disco: arquivo vale, pasta com o nome do exe não', () => {
    // Pasta com espaço e acento, como um userData de verdade no Windows.
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'Usuário bmx '));
    try {
      expect(acharLauncher(path.join(raiz, 'pasta-que-nao-existe'))).toBeNull();
      expect(acharLauncher(raiz)).toBeNull();
      fs.mkdirSync(path.join(raiz, 'blender', NOME_LAUNCHER), { recursive: true });
      expect(acharLauncher(raiz)).toBeNull();
      fs.rmSync(path.join(raiz, 'blender', NOME_LAUNCHER), { recursive: true });
      fs.writeFileSync(path.join(raiz, 'blender', NOME_LAUNCHER), '');
      expect(acharLauncher(raiz)).toBe(caminhoLauncher(raiz));
    } finally {
      fs.rmSync(raiz, { recursive: true, force: true });
    }
  });
});

describe('argumentos', () => {
  it('comandos de versão, download e dispositivos, exatos', () => {
    expect(argsVersao()).toEqual(['--version']);
    expect(argsBaixarBlender()).toEqual(['blender', 'download', '4.5.0']);
    expect(argsBaixarCenas()).toEqual(['scenes', '--blender-version', '4.5.0', 'download', 'monster', 'junkshop', 'classroom']);
    expect(argsDispositivos()).toEqual(['devices', '--blender-version', '4.5.0']);
  });

  it('benchmark na CPU: sem --device-name', () => {
    expect(argsBenchmark('monster', 'CPU')).toEqual([
      'benchmark',
      'monster',
      '--blender-version',
      '4.5.0',
      '--device-type',
      'CPU',
      '--json',
      '--verbosity',
      '1',
    ]);
  });

  it('benchmark na GPU: com o nome exato num argumento só (sem aspas nem shell)', () => {
    expect(argsBenchmark('junkshop', 'HIP', 'AMD Radeon RX 9060 XT')).toEqual([
      'benchmark',
      'junkshop',
      '--blender-version',
      '4.5.0',
      '--device-type',
      'HIP',
      '--device-name',
      'AMD Radeon RX 9060 XT',
      '--json',
      '--verbosity',
      '1',
    ]);
    expect(argsBenchmark('classroom', 'OPTIX', 'NVIDIA GeForce RTX 5090')).toContain('OPTIX');
    expect(argsBenchmark('classroom', 'ONEAPI', 'Intel(R) Arc(TM) A770 Graphics')).toContain('ONEAPI');
  });

  it('nenhum comando tem submit nem authenticate', () => {
    const todos = [
      argsVersao(),
      argsBaixarBlender(),
      argsBaixarCenas(),
      argsDispositivos(),
      argsBenchmark('monster', 'CPU'),
      argsBenchmark('monster', 'OPTIX', 'NVIDIA GeForce RTX 3060'),
    ];
    for (const args of todos) {
      for (const a of args) expect(a).not.toMatch(/submit|authenticate/i);
    }
  });

  it('CPU com nome lança erro (até nome vazio)', () => {
    expect(() => argsBenchmark('monster', 'CPU', 'AMD Ryzen 7 5700X')).toThrow();
    expect(() => argsBenchmark('monster', 'CPU', '')).toThrow();
  });

  it('GPU sem nome, vazio, comprido, com caractere de controle ou com cara de opção lança erro', () => {
    expect(() => argsBenchmark('monster', 'OPTIX')).toThrow();
    expect(() => argsBenchmark('monster', 'OPTIX', '')).toThrow();
    expect(() => argsBenchmark('monster', 'OPTIX', '   ')).toThrow();
    expect(() => argsBenchmark('monster', 'OPTIX', 'a'.repeat(201))).toThrow();
    expect(argsBenchmark('monster', 'OPTIX', 'a'.repeat(200))).toContain('a'.repeat(200));
    // O limite é em caracteres, não em unidades UTF-16: 200 emojis passam, 201 não.
    expect(argsBenchmark('monster', 'OPTIX', '😀'.repeat(200))).toContain('😀'.repeat(200));
    expect(() => argsBenchmark('monster', 'OPTIX', '😀'.repeat(201))).toThrow();
    expect(argsBenchmark('monster', 'OPTIX', 'RTX 3060')).toContain('RTX 3060');
    expect(() => argsBenchmark('monster', 'OPTIX', 'RTX\n3060')).toThrow();
    expect(() => argsBenchmark('monster', 'OPTIX', 'RTX\t3060')).toThrow();
    expect(() => argsBenchmark('monster', 'OPTIX', 'RTX\u00003060')).toThrow();
    expect(() => argsBenchmark('monster', 'OPTIX', 'RTX\u007f3060')).toThrow();
    expect(() => argsBenchmark('monster', 'OPTIX', 'RTX\u00853060')).toThrow();
    expect(() => argsBenchmark('monster', 'OPTIX', 'RTX\u009f3060')).toThrow();
    expect(argsBenchmark('monster', 'OPTIX', 'RTX\u00a03060')).toContain('RTX\u00a03060');
    expect(() => argsBenchmark('monster', 'OPTIX', '-x')).toThrow();
    expect(() => argsBenchmark('monster', 'OPTIX', '--submit')).toThrow();
    expect(() => argsBenchmark('monster', 'OPTIX', 'placa submit')).toThrow();
  });

  it('cena ou tipo fora da lista lança erro (CUDA e METAL nunca)', () => {
    expect(() => argsBenchmark('bmw27' as never, 'CPU')).toThrow();
    expect(() => argsBenchmark('monster', 'CUDA' as never, 'NVIDIA GeForce GTX 1060 6GB')).toThrow();
    expect(() => argsBenchmark('monster', 'METAL' as never, 'Apple M2')).toThrow();
    expect(() => argsBenchmark('monster', 'cpu' as never)).toThrow();
  });
});

describe('executarLauncher', () => {
  it('spawn sem shell, escondido, stdin ignorado, na pasta do exe, com os argumentos exatos', async () => {
    const { spawn, chamadas } = spawnFalso(() => ({ stdout: JSON_CENA, codigo: 0 }));
    const exe = 'C:\\dados\\blender\\benchmark-launcher-cli.exe';
    const s = await executarLauncher(exe, argsDispositivos(), { timeoutMs: 5000, spawn });
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0]?.exe).toBe(exe);
    expect(chamadas[0]?.args).toEqual(['devices', '--blender-version', '4.5.0']);
    expect(chamadas[0]?.opcoes).toMatchObject({
      shell: false,
      windowsHide: true,
      stdio: ['ignore', 'pipe', 'pipe'],
      cwd: path.dirname(exe),
    });
    expect(chamadas[0]?.opcoes).not.toHaveProperty('env');
    expect(s).toMatchObject({ codigo: 0, motivo: 'ok', stdout: JSON_CENA, stderr: '' });
  });

  it('env opcional vai pro spawn', async () => {
    const { spawn, chamadas } = spawnFalso(() => ({ codigo: 0 }));
    await executarLauncher('x.exe', [], { timeoutMs: 5000, spawn, env: { LOCALAPPDATA: 'C:\\x' } });
    expect(chamadas[0]?.opcoes.env).toEqual({ LOCALAPPDATA: 'C:\\x' });
  });

  it('ok só com código 0; outro código ou erro ao abrir é falhou; spawn que lança não estoura', async () => {
    const um = spawnFalso(() => ({ stdout: JSON_CENA, codigo: 1 }));
    expect((await executarLauncher('x.exe', [], { timeoutMs: 5000, spawn: um.spawn })).motivo).toBe('falhou');
    const dois = spawnFalso(() => ({ codigo: 2 }));
    expect(await executarLauncher('x.exe', [], { timeoutMs: 5000, spawn: dois.spawn })).toMatchObject({ codigo: 2, motivo: 'falhou' });

    const filho = processoFalso();
    const fim = executarLauncher('x.exe', [], { timeoutMs: 5000, spawn: (() => filho) as never });
    filho.emit('error', new Error('ENOENT'));
    expect(await fim).toMatchObject({ codigo: null, motivo: 'falhou' });

    const lanca = await executarLauncher('x.exe', [], {
      timeoutMs: 5000,
      spawn: (() => {
        throw new Error('ENOENT');
      }) as never,
    });
    expect(lanca).toMatchObject({ codigo: null, motivo: 'falhou', stdout: '', stderr: '' });
  });

  it('junta o stdout em pedaços (texto antes e depois do JSON) e o stderr', async () => {
    const filho = processoFalso();
    const fim = executarLauncher('x.exe', [], { timeoutMs: 5000, spawn: (() => filho) as never });
    filho.stdout.emit('data', Buffer.from('Rendering...\n[\n  {"a":'));
    filho.stdout.emit('data', Buffer.from(' 1}\n]\nfim'));
    filho.stderr.emit('data', Buffer.from('Downloading 10%'));
    filho.stderr.emit('data', Buffer.from(' 20%'));
    filho.emit('close', 0);
    const s = await fim;
    expect(s.stdout).toBe('Rendering...\n[\n  {"a": 1}\n]\nfim');
    expect(s.stderr).toBe('Downloading 10% 20%');
  });

  it('não corta caractere UTF-8 partido entre dois pedaços', async () => {
    const filho = processoFalso();
    const fim = executarLauncher('x.exe', [], { timeoutMs: 5000, spawn: (() => filho) as never });
    const bytes = Buffer.from('Placa ç');
    filho.stdout.emit('data', bytes.subarray(0, bytes.length - 1));
    filho.stdout.emit('data', bytes.subarray(bytes.length - 1));
    filho.emit('close', 0);
    expect((await fim).stdout).toBe('Placa ç');
  });

  it('stdout grande: para de guardar no limite e marca falhou, mesmo com código 0', async () => {
    const filho = processoFalso();
    const fim = executarLauncher('x.exe', [], { timeoutMs: 5000, spawn: (() => filho) as never, limiteStdout: 10 });
    filho.stdout.emit('data', Buffer.from('123456'));
    filho.stdout.emit('data', Buffer.from('7890ABCD'));
    filho.stdout.emit('data', Buffer.from('EFGH'));
    filho.emit('close', 0);
    const s = await fim;
    expect(s.motivo).toBe('falhou');
    expect(s.codigo).toBe(0);
    expect(s.stdout).toBe('1234567890');

    // No limite exato ainda é ok.
    const outro = processoFalso();
    const exato = executarLauncher('x.exe', [], { timeoutMs: 5000, spawn: (() => outro) as never, limiteStdout: 10 });
    outro.stdout.emit('data', Buffer.from('1234567890'));
    outro.emit('close', 0);
    expect(await exato).toMatchObject({ motivo: 'ok', stdout: '1234567890' });
  });

  it('limite padrão do stdout: 4 MB', async () => {
    const filho = processoFalso();
    const fim = executarLauncher('x.exe', [], { timeoutMs: 5000, spawn: (() => filho) as never });
    filho.stdout.emit('data', Buffer.alloc(LIMITE_STDOUT_PADRAO, 'a'));
    filho.stdout.emit('data', Buffer.from('b'));
    filho.emit('close', 0);
    const s = await fim;
    expect(s.motivo).toBe('falhou');
    expect(s.stdout.length).toBe(LIMITE_STDOUT_PADRAO);
  });

  it('stderr: esvazia sempre e guarda só os últimos 64 KB (a barra de progresso não quebra linha)', async () => {
    const filho = processoFalso();
    const fim = executarLauncher('x.exe', [], { timeoutMs: 5000, spawn: (() => filho) as never });
    filho.stderr.emit('data', Buffer.from('INICIO'));
    filho.stderr.emit('data', Buffer.alloc(LIMITE_STDERR, '#'));
    filho.stderr.emit('data', Buffer.from('Did not receive Benchmark JSON Data'));
    filho.emit('close', 1);
    const s = await fim;
    expect(s.stderr.length).toBe(LIMITE_STDERR);
    expect(s.stderr.endsWith('Did not receive Benchmark JSON Data')).toBe(true);
    expect(s.stderr).not.toContain('INICIO');
  });

  it('tempo limite chama matar e devolve tempo', async () => {
    const filho = processoFalso();
    let mortos = 0;
    const s = await executarLauncher('x.exe', [], {
      timeoutMs: 10,
      spawn: (() => filho) as never,
      matar: (f) => {
        mortos++;
        expect(f).toBe(filho);
        filho.emit('close', null);
      },
    });
    expect(s.motivo).toBe('tempo');
    expect(mortos).toBe(1);
  });

  it('cancelamento chama matar e devolve cancelado (mesmo que o processo saia com 0 depois)', async () => {
    const filho = processoFalso();
    const controle = new AbortController();
    let mortos = 0;
    const fim = executarLauncher('x.exe', [], {
      timeoutMs: 5000,
      sinal: controle.signal,
      spawn: (() => filho) as never,
      matar: () => {
        mortos++;
        filho.emit('close', 0);
      },
    });
    controle.abort();
    expect((await fim).motivo).toBe('cancelado');
    expect(mortos).toBe(1);
  });

  it('já cancelado antes: nem abre o processo', async () => {
    const { spawn, chamadas } = spawnFalso(() => ({ codigo: 0 }));
    const controle = new AbortController();
    controle.abort();
    expect((await executarLauncher('x.exe', [], { timeoutMs: 5000, spawn, sinal: controle.signal })).motivo).toBe('cancelado');
    expect(chamadas).toHaveLength(0);
  });

  it('processo preso: termina pela folga depois de mandar matar', async () => {
    const preso = processoFalso();
    let mortos = 0;
    const s = await executarLauncher('x.exe', [], {
      timeoutMs: 10,
      folgaMs: 10,
      spawn: (() => preso) as never,
      matar: () => {
        mortos++;
      },
    });
    expect(s).toMatchObject({ codigo: null, motivo: 'tempo' });
    expect(mortos).toBe(1);
  });

  it('folga padrão depois de mandar matar: FOLGA_MATAR_MS', async () => {
    vi.useFakeTimers();
    try {
      const preso = processoFalso();
      let pronto = false;
      const p = executarLauncher('x.exe', [], { timeoutMs: 10, spawn: (() => preso) as never, matar: () => {} }).then((s) => {
        pronto = true;
        return s;
      });
      await vi.advanceTimersByTimeAsync(10 + FOLGA_MATAR_MS - 1);
      expect(pronto).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(await p).toMatchObject({ motivo: 'tempo', codigo: null });
    } finally {
      vi.useRealTimers();
    }
  });

  it('sem `matar`, o padrão é o matarArvore do benchs (o launcher não mata o blender.exe)', async () => {
    const filho = processoFalso();
    vi.mocked(matarArvore).mockClear();
    vi.mocked(matarArvore).mockImplementation((f) => {
      (f as unknown as Falso).emit('close', null);
    });
    const s = await executarLauncher('x.exe', [], { timeoutMs: 10, spawn: (() => filho) as never });
    expect(matarArvore).toHaveBeenCalledTimes(1);
    expect(vi.mocked(matarArvore).mock.calls[0]?.[0]).toBe(filho);
    expect(s.motivo).toBe('tempo');

    // No cancelamento também.
    vi.mocked(matarArvore).mockClear();
    const outro = processoFalso();
    const controle = new AbortController();
    const fim = executarLauncher('x.exe', [], { timeoutMs: 5000, sinal: controle.signal, spawn: (() => outro) as never });
    controle.abort();
    expect((await fim).motivo).toBe('cancelado');
    expect(vi.mocked(matarArvore).mock.calls[0]?.[0]).toBe(outro);
  });

  it('cancelado e depois o tempo: matar uma vez só e continua cancelado', async () => {
    const preso = processoFalso();
    const controle = new AbortController();
    let mortos = 0;
    const p = executarLauncher('x.exe', [], {
      timeoutMs: 20,
      folgaMs: 60,
      sinal: controle.signal,
      spawn: (() => preso) as never,
      matar: () => {
        mortos++;
      },
    });
    controle.abort();
    expect(await p).toMatchObject({ motivo: 'cancelado', codigo: null });
    expect(mortos).toBe(1);
  });

  it('cancelado dentro do aoAbrir (depois de o processo abrir): não se perde', async () => {
    const filho = processoFalso();
    const controle = new AbortController();
    let mortos = 0;
    const s = await executarLauncher('x.exe', [], {
      timeoutMs: 5000,
      sinal: controle.signal,
      spawn: (() => filho) as never,
      aoAbrir: () => controle.abort(),
      matar: () => {
        mortos++;
        filho.emit('close', null);
      },
    });
    expect(s.motivo).toBe('cancelado');
    expect(mortos).toBe(1);
  });

  it('aoAbrir que lança não derruba a execução: o processo segue acompanhado até fechar', async () => {
    const filho = processoFalso();
    const fim = executarLauncher('x.exe', [], {
      timeoutMs: 5000,
      spawn: (() => filho) as never,
      aoAbrir: () => {
        throw new Error('x');
      },
    });
    filho.stdout.emit('data', Buffer.from('[1]'));
    filho.emit('close', 0);
    expect(await fim).toMatchObject({ codigo: 0, motivo: 'ok', stdout: '[1]' });
  });

  it('aoAbrir recebe o processo; inicio e fim marcam o spawn e o fechamento', async () => {
    const filho = processoFalso(9001);
    let pid: number | undefined;
    const antes = Date.now();
    const fim = executarLauncher('x.exe', [], {
      timeoutMs: 5000,
      spawn: (() => filho) as never,
      aoAbrir: (f) => {
        pid = f.pid;
      },
    });
    expect(pid).toBe(9001);
    await new Promise((r) => setTimeout(r, 20));
    filho.emit('close', 0);
    const s = await fim;
    expect(s.inicio.getTime()).toBeGreaterThanOrEqual(antes);
    expect(s.fim.getTime() - s.inicio.getTime()).toBeGreaterThanOrEqual(15);
  });

  it('recusa argumento com submit ou authenticate sem abrir o processo', async () => {
    for (const ruim of [['benchmark', '--submit'], ['authenticate'], ['x', 'SUBMIT']]) {
      const { spawn, chamadas } = spawnFalso(() => ({ codigo: 0 }));
      expect((await executarLauncher('x.exe', ruim, { timeoutMs: 5000, spawn })).motivo).toBe('falhou');
      expect(chamadas).toHaveLength(0);
    }
  });
});

describe('classificarFalha', () => {
  it('deu certo: ok com JSON no stdout', () => {
    expect(classificarFalha(saida({}))).toBeNull();
  });

  it('ok sem [ no stdout, ou falhou sem mensagem conhecida: desconhecida', () => {
    expect(classificarFalha(saida({ stdout: 'nada' }))).toBe('desconhecida');
    expect(classificarFalha(saida({ motivo: 'falhou', codigo: 2, stderr: 'panic: runtime error' }))).toBe('desconhecida');
    expect(classificarFalha(saida({ motivo: 'falhou', codigo: 1 }))).toBe('desconhecida');
  });

  it('cada mensagem conhecida do stderr', () => {
    const casos: [string, FalhaBlender][] = [
      ['Error: current launcher not supported, please update', 'launcher-desatualizado'],
      ['blender 4.5.0 seems to be broken, run clear_cache', 'arquivos-faltando'],
      ['please run CLEAR_CACHE', 'arquivos-faltando'],
      ['blender version 4.5.0 not found', 'versao-indisponivel'],
      ['Did not receive Benchmark JSON Data', 'cena-falhou'],
      ['error communicating with the server', 'sem-internet'],
      ['could not fetch metadata', 'sem-internet'],
      ['dial tcp: lookup opendata: no such host', 'sem-internet'],
      ['no such host', 'sem-internet'],
      ['dial tcp 1.2.3.4:443', 'sem-internet'],
      ['connection refused', 'sem-internet'],
      ['Client.Timeout exceeded', 'sem-internet'],
    ];
    for (const [stderr, esperado] of casos) {
      expect(classificarFalha(saida({ motivo: 'falhou', codigo: 1, stdout: '', stderr })), stderr).toBe(esperado);
    }
  });

  it('código 0 com JSON vale como certo antes das mensagens (o progresso pode falar de metadata ou timeout)', () => {
    for (const stderr of ['Fetching metadata from server...', 'render timeout 30s', 'error communicating', 'Did not receive Benchmark JSON Data']) {
      expect(classificarFalha(saida({ stderr })), stderr).toBeNull();
    }
    // Sem JSON, a mesma mensagem conta.
    expect(classificarFalha(saida({ stdout: '', stderr: 'Fetching metadata from server...' }))).toBe('sem-internet');
  });

  it('ordem: cancelado e tempo antes das mensagens; depois launcher, arquivos, versão, cena, internet', () => {
    const tudo = 'launcher not supported; seems to be broken; version x not found; did not receive benchmark json data; timeout';
    expect(classificarFalha(saida({ motivo: 'cancelado', codigo: null, stderr: tudo }))).toBe('cancelado');
    expect(classificarFalha(saida({ motivo: 'tempo', codigo: null, stderr: tudo }))).toBe('tempo');
    expect(classificarFalha(saida({ motivo: 'falhou', stderr: tudo }))).toBe('launcher-desatualizado');
    expect(classificarFalha(saida({ motivo: 'falhou', stderr: 'seems to be broken; version x not found; timeout' }))).toBe(
      'arquivos-faltando',
    );
    expect(classificarFalha(saida({ motivo: 'falhou', stderr: 'version x not found; did not receive benchmark json data' }))).toBe(
      'versao-indisponivel',
    );
    expect(classificarFalha(saida({ motivo: 'falhou', stderr: 'did not receive benchmark json data; timeout' }))).toBe('cena-falhou');
  });

  it('só olha o stderr (mensagem no stdout não conta)', () => {
    expect(classificarFalha(saida({ motivo: 'falhou', stdout: 'launcher not supported' }))).toBe('desconhecida');
  });
});

describe('textoDaFalha e lerVersaoLauncher', () => {
  const todas: FalhaBlender[] = [
    'launcher-desatualizado',
    'sem-internet',
    'arquivos-faltando',
    'versao-indisponivel',
    'cena-falhou',
    'tempo',
    'cancelado',
    'desconhecida',
  ];

  it('textos exatos da spec', () => {
    expect(textoDaFalha('launcher-desatualizado')).toBe(
      'A Blender lançou um launcher novo e este parou de funcionar. Atualize o Benchmaxxing.',
    );
    expect(textoDaFalha('cena-falhou')).toBe(
      'O Blender fechou antes de terminar a cena. Costuma ser falta de memória de vídeo ou driver antigo.',
    );
  });

  it('textos de todas as falhas: frases terminadas em ponto, diferentes entre si', () => {
    const textos = todas.map(textoDaFalha);
    for (const t of textos) expect(t).toMatch(/^[A-ZÀ-Ú].+\.$/);
    expect(new Set(textos).size).toBe(todas.length);
    expect(textoDaFalha('sem-internet')).toMatch(/internet/);
    expect(textoDaFalha('versao-indisponivel')).toBe(
      `O servidor do Open Data não oferece mais o Blender ${VERSAO_BLENDER}. Atualize o Benchmaxxing.`,
    );
    expect(textoDaFalha('cancelado')).toMatch(/^Você/);
  });

  it('versão do --version', () => {
    expect(lerVersaoLauncher('benchmark-launcher-cli version 3.3.0\n')).toBe('3.3.0');
    expect(lerVersaoLauncher('benchmark-launcher-cli version 3.4.12')).toBe('3.4.12');
    expect(lerVersaoLauncher('benchmark-launcher-cli 3.3.0')).toBeNull();
    expect(lerVersaoLauncher('version 3.3')).toBeNull();
    expect(lerVersaoLauncher('')).toBeNull();
  });
});

describe('prepararBlender', () => {
  it('baixa o Blender e depois as cenas, com o tempo limite de download', async () => {
    const { spawn, chamadas } = spawnFalso(() => ({ stderr: 'Downloading 100%', codigo: 0 }));
    const tempos: number[] = [];
    const real = globalThis.setTimeout;
    // Confere o tempo limite pelo relógio pedido ao setTimeout.
    globalThis.setTimeout = ((f: () => void, ms?: number) => {
      tempos.push(ms ?? 0);
      return real(f, ms === TEMPO_LIMITE_DOWNLOAD_MS ? 1e9 : ms);
    }) as typeof setTimeout;
    try {
      expect(await prepararBlender('C:\\x\\benchmark-launcher-cli.exe', { spawn })).toEqual({ ok: true });
    } finally {
      globalThis.setTimeout = real;
    }
    expect(chamadas.map((c) => c.args)).toEqual([argsBaixarBlender(), argsBaixarCenas()]);
    expect(tempos.filter((t) => t === TEMPO_LIMITE_DOWNLOAD_MS)).toHaveLength(2);
  });

  it('para no primeiro erro, com a falha classificada', async () => {
    const { spawn, chamadas } = spawnFalso(() => ({ stderr: 'dial tcp: no such host', codigo: 1 }));
    expect(await prepararBlender('x.exe', { spawn })).toEqual({ ok: false, falha: 'sem-internet' });
    expect(chamadas).toHaveLength(1);
  });

  it('falha nas cenas depois do Blender baixado', async () => {
    const { spawn, chamadas } = spawnFalso((_a, n) => (n === 0 ? { codigo: 0 } : { codigo: 1, stderr: 'boom' }));
    expect(await prepararBlender('x.exe', { spawn })).toEqual({ ok: false, falha: 'desconhecida' });
    expect(chamadas).toHaveLength(2);
  });

  it('cancelado no download', async () => {
    const controle = new AbortController();
    const { spawn, chamadas } = spawnFalso(() => null);
    const fim = prepararBlender('x.exe', {
      spawn,
      sinal: controle.signal,
      matar: (f) => (f as unknown as Falso).emit('close', null),
    });
    controle.abort();
    expect(await fim).toEqual({ ok: false, falha: 'cancelado' });
    expect(chamadas).toHaveLength(1);
  });

  it('respeita o timeoutMs pedido e repassa aoAbrir a cada download', async () => {
    const preso = spawnFalso(() => null);
    expect(
      await prepararBlender('x.exe', {
        spawn: preso.spawn,
        timeoutMs: 10,
        matar: (f) => (f as unknown as Falso).emit('close', null),
      }),
    ).toEqual({ ok: false, falha: 'tempo' });

    const prep = spawnFalso(() => ({ codigo: 0 }));
    const abertos: unknown[] = [];
    await prepararBlender('x.exe', { spawn: prep.spawn, env: { A: '1' }, aoAbrir: (f) => abertos.push(f) });
    expect(prep.chamadas).toHaveLength(2);
    expect(abertos).toEqual(prep.chamadas.map((c) => c.filho));
    expect(prep.chamadas.map((c) => c.opcoes.env)).toEqual([{ A: '1' }, { A: '1' }]);
  });

  it('nenhum download tem submit nem authenticate', async () => {
    const { spawn, chamadas } = spawnFalso(() => ({ codigo: 0 }));
    await prepararBlender('x.exe', { spawn });
    for (const c of chamadas) for (const a of c.args) expect(a).not.toMatch(/submit|authenticate/i);
  });

  it('v0.12.0: avisa a etapa antes de cada download; o aviso que lança não derruba', async () => {
    const { spawn, chamadas } = spawnFalso(() => ({ codigo: 0 }));
    const etapas: string[] = [];
    const aoEtapa = (etapa: 'blender' | 'cenas') => {
      etapas.push(`${etapa}:${chamadas.length}`);
    };
    expect(await prepararBlender('x.exe', { spawn, aoEtapa })).toEqual({ ok: true });
    // Cada aviso chega antes de abrir o download da etapa, e o aviso não vai pro spawn.
    expect(etapas).toEqual(['blender:0', 'cenas:1']);
    expect(chamadas.map((c) => c.args)).toEqual([argsBaixarBlender(), argsBaixarCenas()]);
    for (const c of chamadas) expect(c.opcoes).not.toHaveProperty('aoEtapa');

    const tela = spawnFalso(() => ({ codigo: 0 }));
    const lanca = () => {
      throw new Error('tela fechou');
    };
    expect(await prepararBlender('x.exe', { spawn: tela.spawn, aoEtapa: lanca })).toEqual({ ok: true });
    expect(tela.chamadas).toHaveLength(2);

    // Parou no primeiro erro: a etapa das cenas nem é avisada.
    const falha = spawnFalso(() => ({ codigo: 1, stderr: 'dial tcp: no such host' }));
    const avisadas: string[] = [];
    expect(await prepararBlender('x.exe', { spawn: falha.spawn, aoEtapa: (e) => avisadas.push(e) })).toEqual({
      ok: false,
      falha: 'sem-internet',
    });
    expect(avisadas).toEqual(['blender']);
  });
});

describe('rodarBateriaBlender', () => {
  /** Cada cena devolve o JSON dela, no dispositivo pedido (sintético). */
  const okJson = (args: string[] = argsBenchmark('monster', 'CPU')) => ({
    stdout: jsonCena(args[1] ?? '', args[5] ?? '', args.includes('--device-name') ? (args[7] ?? '') : CPU_FALSA),
    codigo: 0,
  });
  const plano = { cpu: true, gpu: { tipo: 'HIP' as const, nome: 'AMD Radeon RX 9060 XT' } };

  it('ordem CPU → GPU, as 3 cenas cada, com os argumentos exatos', async () => {
    const { spawn, chamadas } = spawnFalso(okJson);
    const r = await rodarBateriaBlender('x.exe', plano, { spawn });
    expect(chamadas.map((c) => c.args)).toEqual([
      argsBenchmark('monster', 'CPU'),
      argsBenchmark('junkshop', 'CPU'),
      argsBenchmark('classroom', 'CPU'),
      argsBenchmark('monster', 'HIP', 'AMD Radeon RX 9060 XT'),
      argsBenchmark('junkshop', 'HIP', 'AMD Radeon RX 9060 XT'),
      argsBenchmark('classroom', 'HIP', 'AMD Radeon RX 9060 XT'),
    ]);
    expect(r.cancelado).toBe(false);
    expect(r.falhaGeral).toBeNull();
    expect(r.cenas.map((c) => `${c.alvo}:${c.cena}:${String(c.falha)}`)).toEqual([
      'cpu:monster:null',
      'cpu:junkshop:null',
      'cpu:classroom:null',
      'gpu:monster:null',
      'gpu:junkshop:null',
      'gpu:classroom:null',
    ]);
    expect(r.cenas[0]?.saida.stdout).toBe(JSON_CENA);
    // A saída de cada execução é aceita pelo leitor do resultado, na cena e no dispositivo certos.
    for (const c of r.cenas) {
      const tipo: TipoDispositivo = c.alvo === 'cpu' ? 'CPU' : 'HIP';
      const lida = lerSaidaBlender(c.saida.stdout, { cena: c.cena, tipoDispositivo: tipo });
      expect(lida.ok, `${c.alvo}:${c.cena}`).toBe(true);
    }
    expect(r.cenas.map((c) => c.cena)).toEqual([...CENAS_BLENDER, ...CENAS_BLENDER] satisfies CenaBlender[]);
    for (const c of chamadas) for (const a of c.args) expect(a).not.toMatch(/submit|authenticate/i);
  });

  it('só CPU, só GPU, ou nada', async () => {
    const soCpu = spawnFalso(okJson);
    await rodarBateriaBlender('x.exe', { cpu: true, gpu: null }, { spawn: soCpu.spawn });
    expect(soCpu.chamadas.map((c) => c.args[5])).toEqual(['CPU', 'CPU', 'CPU']);

    const soGpu = spawnFalso(okJson);
    await rodarBateriaBlender('x.exe', { cpu: false, gpu: { tipo: 'OPTIX', nome: 'NVIDIA GeForce RTX 5090' } }, { spawn: soGpu.spawn });
    expect(soGpu.chamadas.map((c) => c.args.slice(5, 8))).toEqual([
      ['OPTIX', '--device-name', 'NVIDIA GeForce RTX 5090'],
      ['OPTIX', '--device-name', 'NVIDIA GeForce RTX 5090'],
      ['OPTIX', '--device-name', 'NVIDIA GeForce RTX 5090'],
    ]);

    const nada = spawnFalso(okJson);
    expect(await rodarBateriaBlender('x.exe', { cpu: false, gpu: null }, { spawn: nada.spawn })).toEqual({
      cenas: [],
      cancelado: false,
      falhaGeral: null,
    });
    expect(nada.chamadas).toHaveLength(0);
  });

  /** A cena como o `lerSaidaBlender` lê do `jsonCena` (o que vai no aviso de fim: nunca o stdout). */
  const medidaFalsa = (cena: CenaBlender, tipoDispositivo: TipoDispositivo = 'CPU', dispositivo = CPU_FALSA) => ({
    cena,
    amostrasPorMinuto: 112.43,
    versaoBlender: VERSAO_BLENDER,
    tipoDispositivo,
    dispositivo,
    threadsCpu: 16,
    momento: '2026-12-10T12:00:00',
  });

  it('progresso: começou e terminou (com a cena medida) ou falhou de cada cena, com índice de 1 a total', async () => {
    const { spawn } = spawnFalso((a, n) => (n === 1 ? { codigo: 1, stderr: 'Did not receive Benchmark JSON Data' } : okJson(a)));
    const avisos: ProgressoBlender[] = [];
    await rodarBateriaBlender('x.exe', { cpu: true, gpu: null }, { spawn, aoProgresso: (p) => avisos.push(p) });
    expect(avisos).toEqual([
      { alvo: 'cpu', cena: 'monster', indice: 1, total: 3, estado: 'comecou' },
      { alvo: 'cpu', cena: 'monster', indice: 1, total: 3, estado: 'terminou', medida: medidaFalsa('monster') },
      { alvo: 'cpu', cena: 'junkshop', indice: 2, total: 3, estado: 'comecou' },
      { alvo: 'cpu', cena: 'junkshop', indice: 2, total: 3, estado: 'falhou' },
      { alvo: 'cpu', cena: 'classroom', indice: 3, total: 3, estado: 'comecou' },
      { alvo: 'cpu', cena: 'classroom', indice: 3, total: 3, estado: 'terminou', medida: medidaFalsa('classroom') },
    ]);
    // Só a cena lida vai no aviso: nada do stdout cru.
    expect(JSON.stringify(avisos)).not.toMatch(/samples_per_minute|blender_version/);
  });

  it('progresso: a saída que não serve (outra cena, outro dispositivo) é "falhou", sem medida, como no fim', async () => {
    const { spawn } = spawnFalso((a, n) => {
      // monster: o JSON de outra cena; junkshop: a cena certa, mas no processador (e não em HIP).
      if (n === 0) return { stdout: jsonCena('junkshop', 'HIP', 'AMD Radeon RX 9060 XT'), codigo: 0 };
      if (n === 1) return { stdout: jsonCena('junkshop', 'CPU', CPU_FALSA), codigo: 0 };
      return okJson(a);
    });
    const avisos: ProgressoBlender[] = [];
    const r = await rodarBateriaBlender(
      'x.exe',
      { cpu: false, gpu: { tipo: 'HIP', nome: 'AMD Radeon RX 9060 XT' } },
      { spawn, aoProgresso: (p) => avisos.push(p) },
    );
    expect(avisos.filter((p) => p.estado !== 'comecou')).toEqual([
      { alvo: 'gpu', cena: 'monster', indice: 1, total: 3, estado: 'falhou' },
      { alvo: 'gpu', cena: 'junkshop', indice: 2, total: 3, estado: 'falhou' },
      {
        alvo: 'gpu',
        cena: 'classroom',
        indice: 3,
        total: 3,
        estado: 'terminou',
        medida: medidaFalsa('classroom', 'HIP', 'AMD Radeon RX 9060 XT'),
      },
    ]);
    // O launcher não falhou: a bateria segue e o fim lê as cenas de novo (o `fimDaBateria` diz o porquê).
    expect(r.cenas.map((c) => c.falha)).toEqual([null, null, null]);
  });

  it('total conta os dois alvos', async () => {
    const { spawn } = spawnFalso(okJson);
    const avisos: ProgressoBlender[] = [];
    await rodarBateriaBlender('x.exe', plano, { spawn, aoProgresso: (p) => avisos.push(p) });
    expect(avisos.at(-1)).toEqual({
      alvo: 'gpu',
      cena: 'classroom',
      indice: 6,
      total: 6,
      estado: 'terminou',
      medida: medidaFalsa('classroom', 'HIP', 'AMD Radeon RX 9060 XT'),
    });
  });

  it('cena-falhou, tempo e desconhecida: segue pra próxima cena', async () => {
    const { spawn, chamadas } = spawnFalso((_a, n) => {
      if (n === 0) return { codigo: 1, stderr: 'Did not receive Benchmark JSON Data' };
      if (n === 2) return { codigo: 2, stderr: 'panic' };
      if (n === 3) return null; // fica preso: tempo limite
      return okJson();
    });
    const r = await rodarBateriaBlender('x.exe', plano, {
      spawn,
      timeoutMs: 20,
      matar: (f) => (f as unknown as Falso).emit('close', null),
    });
    expect(chamadas).toHaveLength(6);
    expect(r.cenas.map((c) => c.falha)).toEqual(['cena-falhou', null, 'desconhecida', 'tempo', null, null]);
    expect(r.falhaGeral).toBeNull();
    expect(r.cancelado).toBe(false);
  });

  it('tempo limite padrão de cada cena: TEMPO_LIMITE_CENA_MS', async () => {
    const { spawn } = spawnFalso(okJson);
    const tempos: number[] = [];
    const real = globalThis.setTimeout;
    globalThis.setTimeout = ((f: () => void, ms?: number) => {
      tempos.push(ms ?? 0);
      return real(f, ms === TEMPO_LIMITE_CENA_MS ? 1e9 : ms);
    }) as typeof setTimeout;
    try {
      await rodarBateriaBlender('x.exe', { cpu: true, gpu: null }, { spawn });
    } finally {
      globalThis.setTimeout = real;
    }
    expect(tempos.filter((t) => t === TEMPO_LIMITE_CENA_MS)).toHaveLength(3);
  });

  it('falha geral para tudo (cada uma das quatro)', async () => {
    const gerais: [string, FalhaBlender][] = [
      ['current launcher not supported', 'launcher-desatualizado'],
      ['error communicating with server', 'sem-internet'],
      ['scene seems to be broken', 'arquivos-faltando'],
      ['blender version 4.5.0 not found', 'versao-indisponivel'],
    ];
    for (const [stderr, falha] of gerais) {
      const { spawn, chamadas } = spawnFalso((_a, n) => (n === 1 ? { codigo: 1, stderr } : okJson()));
      const r = await rodarBateriaBlender('x.exe', plano, { spawn });
      expect(chamadas, falha).toHaveLength(2);
      expect(r.falhaGeral).toBe(falha);
      expect(r.cancelado).toBe(false);
      expect(r.cenas.map((c) => c.falha)).toEqual([null, falha]);
    }
  });

  it('cancelado no meio: para tudo', async () => {
    const controle = new AbortController();
    const { spawn, chamadas } = spawnFalso((_a, n) => (n === 1 ? null : okJson()));
    const avisos: ProgressoBlender[] = [];
    const fim = rodarBateriaBlender('x.exe', plano, {
      spawn,
      sinal: controle.signal,
      matar: (f) => (f as unknown as Falso).emit('close', null),
      aoProgresso: (p) => {
        avisos.push(p);
        if (p.indice === 2 && p.estado === 'comecou') setTimeout(() => controle.abort(), 5);
      },
    });
    const r = await fim;
    expect(chamadas).toHaveLength(2);
    expect(r.cancelado).toBe(true);
    expect(r.falhaGeral).toBeNull();
    expect(r.cenas.map((c) => c.falha)).toEqual([null, 'cancelado']);
    expect(avisos.at(-1)).toMatchObject({ indice: 2, estado: 'falhou' });
  });

  it('cancelado entre duas cenas: não abre a próxima', async () => {
    const controle = new AbortController();
    const { spawn, chamadas } = spawnFalso(okJson);
    const r = await rodarBateriaBlender('x.exe', plano, {
      spawn,
      sinal: controle.signal,
      aoProgresso: (p) => {
        if (p.indice === 1 && p.estado === 'terminou') controle.abort();
      },
    });
    expect(chamadas).toHaveLength(1);
    expect(r).toMatchObject({ cancelado: true, falhaGeral: null });
    expect(r.cenas).toHaveLength(1);
  });

  it('trava: com outra bateria em andamento, não roda nada; solta no fim', async () => {
    const primeira = spawnFalso(() => null);
    const fim1 = rodarBateriaBlender('x.exe', { cpu: true, gpu: null }, { spawn: primeira.spawn });
    await new Promise((r) => setTimeout(r, 0));
    expect(primeira.chamadas).toHaveLength(1);

    const segunda = spawnFalso(okJson);
    expect(await rodarBateriaBlender('x.exe', plano, { spawn: segunda.spawn })).toEqual({
      cenas: [],
      cancelado: false,
      falhaGeral: 'desconhecida',
    });
    expect(segunda.chamadas).toHaveLength(0);

    // A primeira termina (as 3 cenas saem com erro desconhecido) e a trava solta.
    for (let i = 0; i < 3; i++) {
      await new Promise((r) => setTimeout(r, 0));
      primeira.chamadas[i]?.filho.emit('close', 1);
    }
    const r1 = await fim1;
    expect(r1.cenas).toHaveLength(3);
    const terceira = spawnFalso(okJson);
    expect((await rodarBateriaBlender('x.exe', { cpu: true, gpu: null }, { spawn: terceira.spawn })).falhaGeral).toBeNull();
    expect(terceira.chamadas).toHaveLength(3);
  });

  it('plano com nome de placa inválido: lança antes de rodar e não prende a trava', async () => {
    const { spawn, chamadas } = spawnFalso(okJson);
    await expect(rodarBateriaBlender('x.exe', { cpu: true, gpu: { tipo: 'OPTIX', nome: '' } }, { spawn })).rejects.toThrow();
    expect(chamadas).toHaveLength(0);
    expect((await rodarBateriaBlender('x.exe', { cpu: true, gpu: null }, { spawn })).falhaGeral).toBeNull();
  });

  it('aoProgresso que lança (tela fechada) não joga fora as cenas medidas nem prende a trava', async () => {
    const { spawn, chamadas } = spawnFalso(okJson);
    const r = await rodarBateriaBlender('x.exe', { cpu: true, gpu: null }, {
      spawn,
      aoProgresso: () => {
        throw new Error('tela fechou');
      },
    });
    expect(chamadas).toHaveLength(3);
    expect(r.cenas.map((c) => c.falha)).toEqual([null, null, null]);
    expect(r).toMatchObject({ cancelado: false, falhaGeral: null });
    expect((await rodarBateriaBlender('x.exe', { cpu: true, gpu: null }, { spawn })).falhaGeral).toBeNull();
  });

  it('repassa aoAbrir, env e limiteStdout a cada cena', async () => {
    const { spawn, chamadas } = spawnFalso(okJson);
    const abertos: unknown[] = [];
    const r = await rodarBateriaBlender('x.exe', { cpu: true, gpu: null }, {
      spawn,
      env: { A: '1' },
      limiteStdout: 5,
      aoAbrir: (f) => abertos.push(f),
    });
    expect(chamadas).toHaveLength(3);
    expect(abertos).toEqual(chamadas.map((c) => c.filho));
    expect(chamadas.map((c) => c.opcoes.env)).toEqual([{ A: '1' }, { A: '1' }, { A: '1' }]);
    // O JSON passa de 5 bytes: cortado, cada execução falha.
    expect(r.cenas.map((c) => c.saida.motivo)).toEqual(['falhou', 'falhou', 'falhou']);
    expect(r.cenas.map((c) => c.saida.stdout.length)).toEqual([5, 5, 5]);
  });
});

/* ------------------------------------------------------------------ */
/* Download do launcher (decisão 2 da seção 13b)                       */
/* ------------------------------------------------------------------ */

/*
 * Nenhum teste baixa nada nem roda nada de verdade: o `fetch` é falso (uma `Response` montada aqui, com
 * bytes inventados no lugar do zip) e o `spawn` também (o `tar.exe` falso só escreve arquivos na pasta
 * temporária; o `--version` falso só imprime a linha).
 */

/** Bytes inventados no lugar do zip (sintético). */
const ZIP_FALSO = [Uint8Array.from([0x50, 0x4b, 3, 4, 1, 2]), Uint8Array.from([5, 6, 7, 8])];
const TAMANHO_ZIP_FALSO = 10;

/** Um corpo de resposta com os pedaços dados; `pendurar` deixa a leitura presa depois deles. */
function corpo(pedacos: readonly Uint8Array[], pendurar = false): ReadableStream<Uint8Array> {
  let i = 0;
  return new ReadableStream<Uint8Array>({
    pull(c) {
      if (i < pedacos.length) {
        c.enqueue(pedacos[i++]);
        return undefined;
      }
      if (pendurar) return new Promise<void>(() => {});
      c.close();
      return undefined;
    },
  });
}

function resposta(pedacos: readonly Uint8Array[] = ZIP_FALSO, init: ResponseInit = {}, pendurar = false): Response {
  const tamanho = pedacos.reduce((s, p) => s + p.byteLength, 0);
  return new Response(corpo(pedacos, pendurar), { status: 200, headers: { 'content-length': String(tamanho) }, ...init });
}

/** Um `fetch` falso que guarda cada chamada e devolve o que `responder` der. */
function fetchFalso(responder: (init: RequestInit | undefined) => Response | Promise<Response>) {
  const chamadas: { url: string; init: RequestInit | undefined }[] = [];
  const f = ((url: string | URL | Request, init?: RequestInit) => {
    chamadas.push({ url: String(url), init });
    return Promise.resolve().then(() => responder(init));
  }) as typeof fetch;
  return { fetch: f, chamadas };
}

type RespostaProcesso = { stdout?: string; stderr?: string; codigo: number | null } | null;

/** O `tar` falso padrão: confere o zip (relativo à pasta onde roda) e "extrai" o exe e um LEIAME ali. */
function extrairFalso(args: string[], cwd: string): RespostaProcesso {
  fs.readFileSync(path.join(cwd, args[1]));
  fs.writeFileSync(path.join(cwd, NOME_LAUNCHER), 'exe falso');
  fs.writeFileSync(path.join(cwd, 'LEIAME.txt'), 'falso');
  return { codigo: 0 };
}

/**
 * Um `spawn` falso pro download: o `tar.exe` (pelo nome do exe) e o launcher respondem cada um pelo
 * seu cenário. Guarda as chamadas e, pro tar, os bytes do zip no momento da extração.
 */
function spawnDownload(c: { tar?: (args: string[], cwd: string) => RespostaProcesso; versao?: RespostaProcesso } = {}) {
  const chamadas: Chamada[] = [];
  const zips: Buffer[] = [];
  const spawn = ((exe: string, args: string[], opcoes: Record<string, unknown>) => {
    const filho = processoFalso(2000 + chamadas.length);
    chamadas.push({ exe, args, opcoes, filho });
    let r: RespostaProcesso;
    if (exe.toLowerCase().endsWith('tar.exe')) {
      const cwd = String(opcoes.cwd);
      const zip = path.join(cwd, args[1]);
      if (fs.existsSync(zip)) zips.push(fs.readFileSync(zip));
      r = (c.tar ?? extrairFalso)(args, cwd);
    } else {
      r = c.versao === undefined ? { stdout: `benchmark-launcher-cli version ${VERSAO_LAUNCHER_TESTADA}\n`, codigo: 0 } : c.versao;
    }
    if (r) {
      setTimeout(() => {
        if (r.stdout) filho.stdout.emit('data', Buffer.from(r.stdout));
        if (r.stderr) filho.stderr.emit('data', Buffer.from(r.stderr));
        filho.emit('close', r.codigo);
      }, 0);
    }
    return filho;
  }) as never;
  return { spawn, chamadas, zips };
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

const conteudo = (userData: string) => fs.readdirSync(pastaLauncher(userData)).sort();
const RAIZ_WINDOWS = 'D:\\Win';
const TAR = 'D:\\Win\\System32\\tar.exe';

describe('baixarLauncher: constantes e caminhos', () => {
  it('URL do zip oficial do 3.3.0 pra Windows, por https', () => {
    expect(URL_LAUNCHER).toBe(
      'https://download.blender.org/release/BlenderBenchmark2.0/launcher/benchmark-launcher-cli-3.3.0-windows.zip',
    );
    expect(URL_LAUNCHER).toContain(VERSAO_LAUNCHER_TESTADA);
    expect(TEMPO_LIMITE_LAUNCHER_MS).toBe(600_000);
    expect(TEMPO_LIMITE_EXTRAIR_MS).toBe(120_000);
    expect(TEMPO_LIMITE_VERSAO_MS).toBe(120_000);
    expect(LIMITE_ZIP_LAUNCHER).toBe(64 * 1024 * 1024);
  });

  it('pasta, zip e tar: <userData>\\blender, launcher.zip e o tar.exe do System32 com caminho absoluto', () => {
    expect(pastaLauncher('C:\\u')).toBe('C:\\u\\blender');
    expect(NOME_ZIP_LAUNCHER).toBe('launcher.zip');
    expect(caminhoZipLauncher('C:\\u')).toBe('C:\\u\\blender\\launcher.zip');
    // O tar roda dentro da pasta, sem caminho nos argumentos (o bsdtar os converte pra ANSI).
    expect(comandoExtrair('C:\\u\\blender', 'C:\\Windows')).toEqual({
      exe: 'C:\\Windows\\System32\\tar.exe',
      args: ['-xf', 'launcher.zip'],
      cwd: 'C:\\u\\blender',
    });
    expect(comandoExtrair('C:\\日本 ユーザー\\blender', 'C:\\Windows').args).toEqual(['-xf', NOME_ZIP_LAUNCHER]);
    // %SystemRoot% ausente, relativo ou de rede: nunca vira o tar de outro lugar.
    for (const raiz of [undefined, '', 'Windows', '\\\\servidor\\Windows', '//servidor/Windows']) {
      expect(comandoExtrair('d', raiz).exe).toBe('C:\\Windows\\System32\\tar.exe');
    }
  });

  it('textos das falhas: frases terminadas em ponto, diferentes entre si; o de launcher desatualizado é o da bateria', () => {
    const todas: FalhaLauncher[] = [
      'em-andamento',
      'sem-internet',
      'http',
      'grande-demais',
      'tempo',
      'cancelado',
      'disco',
      'extrair',
      'sem-exe',
      'versao-diferente',
      'launcher-desatualizado',
      'launcher-nao-abriu',
    ];
    const textos = todas.map(textoDaFalhaLauncher);
    for (const t of textos) expect(t).toMatch(/^[A-ZÀ-Ú].*\.$/);
    expect(new Set(textos).size).toBe(todas.length);
    expect(textoDaFalhaLauncher('launcher-desatualizado')).toBe(textoDaFalha('launcher-desatualizado'));
    expect(textoDaFalhaLauncher('versao-diferente')).toContain('3.3.0');
  });
});

describe('baixarLauncher', () => {
  it('baixa, grava o zip, extrai com o tar do Windows sem shell, apaga o zip e confere o --version', async () => {
    await comUserData(async (userData) => {
      const rede = fetchFalso(() => resposta());
      const proc = spawnDownload();
      const progresso: ProgressoDownload[] = [];
      const abertos: unknown[] = [];
      const r = await baixarLauncher(userData, {
        fetch: rede.fetch,
        spawn: proc.spawn,
        raizDoSistema: RAIZ_WINDOWS,
        aoProgresso: (p) => progresso.push(p),
        aoAbrir: (f) => abertos.push(f),
      });
      expect(r).toEqual({ ok: true, exe: caminhoLauncher(userData) });
      // Um fetch só, no endereço fixo, com sinal (tempo limite e cancelamento) e seguindo redirecionamento.
      expect(rede.chamadas).toHaveLength(1);
      expect(rede.chamadas[0].url).toBe(URL_LAUNCHER);
      expect(rede.chamadas[0].init?.signal).toBeInstanceOf(AbortSignal);
      expect(rede.chamadas[0].init?.redirect).toBe('follow');
      // Progresso por bytes, somando, com o total do Content-Length.
      expect(progresso).toEqual([
        { baixados: 6, total: TAMANHO_ZIP_FALSO },
        { baixados: 10, total: TAMANHO_ZIP_FALSO },
      ]);
      // Primeiro o tar (com o zip inteiro já gravado), depois o --version no exe extraído.
      expect(proc.chamadas.map((c) => [c.exe, c.args])).toEqual([
        [TAR, ['-xf', NOME_ZIP_LAUNCHER]],
        [caminhoLauncher(userData), ['--version']],
      ]);
      // O tar roda dentro da pasta do launcher; o --version, na pasta do exe (a mesma).
      expect(proc.chamadas[0].opcoes.cwd).toBe(pastaLauncher(userData));
      expect(proc.chamadas[1].opcoes.cwd).toBe(path.dirname(caminhoLauncher(userData)));
      expect(proc.zips).toEqual([Buffer.from([0x50, 0x4b, 3, 4, 1, 2, 5, 6, 7, 8])]);
      for (const c of proc.chamadas) {
        expect(c.opcoes.shell).toBe(false);
        expect(c.opcoes.windowsHide).toBe(true);
      }
      expect(abertos).toEqual(proc.chamadas.map((c) => c.filho));
      // O zip foi apagado; o exe e o resto do zip ficam.
      expect(conteudo(userData)).toEqual(['LEIAME.txt', NOME_LAUNCHER]);
    });
  });

  it('tempos limite: o pedido pro download, os fixos pro tar e pro --version', async () => {
    await comUserData(async (userData) => {
      // Os tetos só são anotados: os relógios de verdade são desligados quando cada etapa termina.
      const real = globalThis.setTimeout;
      const tempos: number[] = [];
      globalThis.setTimeout = ((fn: () => void, ms?: number) => {
        tempos.push(ms ?? 0);
        return real(fn, ms);
      }) as typeof setTimeout;
      let r;
      try {
        r = await baixarLauncher(userData, { fetch: fetchFalso(() => resposta()).fetch, spawn: spawnDownload().spawn });
      } finally {
        globalThis.setTimeout = real;
      }
      expect(r).toEqual({ ok: true, exe: caminhoLauncher(userData) });
      expect(tempos.filter((t) => t === TEMPO_LIMITE_LAUNCHER_MS)).toHaveLength(1);
      expect(tempos.filter((t) => t === TEMPO_LIMITE_EXTRAIR_MS)).toHaveLength(2); // tar e --version (iguais)

      tempos.length = 0;
      globalThis.setTimeout = ((fn: () => void, ms?: number) => {
        tempos.push(ms ?? 0);
        return real(fn, ms);
      }) as typeof setTimeout;
      try {
        await baixarLauncher(userData, { fetch: fetchFalso(() => resposta()).fetch, spawn: spawnDownload().spawn, timeoutMs: 1234 });
      } finally {
        globalThis.setTimeout = real;
      }
      expect(tempos).toContain(1234);
      expect(tempos).not.toContain(TEMPO_LIMITE_LAUNCHER_MS);
    });
  });

  it('resposta HTTP de erro: http, sem tar, sem sobrar nada', async () => {
    await comUserData(async (userData) => {
      const proc = spawnDownload();
      const r = await baixarLauncher(userData, {
        fetch: fetchFalso(() => resposta([Uint8Array.from([1])], { status: 404 })).fetch,
        spawn: proc.spawn,
      });
      expect(r).toEqual({ ok: false, falha: 'http' });
      expect(proc.chamadas).toHaveLength(0);
      expect(conteudo(userData)).toEqual([]);
    });
  });

  it('resposta vazia: http', async () => {
    await comUserData(async (userData) => {
      const r = await baixarLauncher(userData, { fetch: fetchFalso(() => resposta([])).fetch, spawn: spawnDownload().spawn });
      expect(r).toEqual({ ok: false, falha: 'http' });
      expect(conteudo(userData)).toEqual([]);
    });
  });

  it('sem internet (o fetch falha) ou download cortado no meio: sem-internet, sem sobrar o zip', async () => {
    await comUserData(async (userData) => {
      const caiu = await baixarLauncher(userData, {
        fetch: fetchFalso(() => Promise.reject(new TypeError('fetch failed'))).fetch,
        spawn: spawnDownload().spawn,
      });
      expect(caiu).toEqual({ ok: false, falha: 'sem-internet' });

      // O servidor anunciou 1.000 bytes e mandou 10.
      const cortado = await baixarLauncher(userData, {
        fetch: fetchFalso(() => resposta(ZIP_FALSO, { headers: { 'content-length': '1000' } })).fetch,
        spawn: spawnDownload().spawn,
      });
      expect(cortado).toEqual({ ok: false, falha: 'sem-internet' });

      // A conexão caiu durante a leitura.
      let lidos = 0;
      const quebrado = new ReadableStream<Uint8Array>({
        pull(c) {
          if (lidos++ === 0) c.enqueue(Uint8Array.from([1, 2]));
          else c.error(new TypeError('terminated'));
        },
      });
      const caiuNoMeio = await baixarLauncher(userData, {
        fetch: fetchFalso(() => new Response(quebrado, { status: 200 })).fetch,
        spawn: spawnDownload().spawn,
      });
      expect(caiuNoMeio).toEqual({ ok: false, falha: 'sem-internet' });
      expect(conteudo(userData)).toEqual([]);
    });
  });

  it('sem Content-Length: progresso com total null, e baixa do mesmo jeito', async () => {
    await comUserData(async (userData) => {
      const progresso: ProgressoDownload[] = [];
      const r = await baixarLauncher(userData, {
        fetch: fetchFalso(() => new Response(corpo(ZIP_FALSO), { status: 200 })).fetch,
        spawn: spawnDownload().spawn,
        aoProgresso: (p) => progresso.push(p),
      });
      expect(r.ok).toBe(true);
      expect(progresso).toEqual([
        { baixados: 6, total: null },
        { baixados: 10, total: null },
      ]);
    });
  });

  it('arquivo anunciado maior que o limite: grande-demais, sem ler o corpo', async () => {
    await comUserData(async (userData) => {
      const progresso: ProgressoDownload[] = [];
      const r = await baixarLauncher(userData, {
        fetch: fetchFalso(() => resposta(ZIP_FALSO, { headers: { 'content-length': String(LIMITE_ZIP_LAUNCHER + 1) } })).fetch,
        spawn: spawnDownload().spawn,
        aoProgresso: (p) => progresso.push(p),
      });
      expect(r).toEqual({ ok: false, falha: 'grande-demais' });
      expect(progresso).toEqual([]);
      expect(conteudo(userData)).toEqual([]);
    });
  });

  it('corpo maior que o limite sem Content-Length: grande-demais, para de ler e não grava nada', async () => {
    await comUserData(async (userData) => {
      // Sempre o mesmo pedaço de 1 MB, e o corpo acaba em 80 MB: se a regra sumir, o teste falha em vez
      // de encher a memória.
      const mega = new Uint8Array(1024 * 1024);
      let enviados = 0;
      const enorme = new ReadableStream<Uint8Array>({
        pull(c) {
          if (enviados >= 80) {
            c.close();
            return;
          }
          enviados++;
          c.enqueue(mega);
        },
      });
      const proc = spawnDownload();
      const r = await baixarLauncher(userData, {
        fetch: fetchFalso(() => new Response(enorme, { status: 200 })).fetch,
        spawn: proc.spawn,
      });
      expect(r).toEqual({ ok: false, falha: 'grande-demais' });
      expect(enviados).toBeGreaterThan(64);
      expect(enviados).toBeLessThan(70);
      expect(proc.chamadas).toHaveLength(0);
      expect(conteudo(userData)).toEqual([]);
    });
  });

  it('Content-Length com compressão no caminho ou inválido: ignorado (total null), e baixa do mesmo jeito', async () => {
    // Com gzip, a contagem de bytes não bate com o cabeçalho; sem essa regra, viraria sem-internet falso.
    for (const headers of [{ 'content-length': '3', 'content-encoding': 'gzip' }, { 'content-length': 'abc' }]) {
      await comUserData(async (userData) => {
        const progresso: ProgressoDownload[] = [];
        const r = await baixarLauncher(userData, {
          fetch: fetchFalso(() => new Response(corpo(ZIP_FALSO), { status: 200, headers })).fetch,
          spawn: spawnDownload().spawn,
          aoProgresso: (p) => progresso.push(p),
        });
        expect(r).toEqual({ ok: true, exe: caminhoLauncher(userData) });
        expect(progresso.at(-1)).toEqual({ baixados: TAMANHO_ZIP_FALSO, total: null });
      });
    }
  });

  it('tempo limite: para o download mesmo que o fetch nunca responda, e aborta o sinal dele', async () => {
    await comUserData(async (userData) => {
      const rede = fetchFalso(() => new Promise<Response>(() => {}));
      const r = await baixarLauncher(userData, { fetch: rede.fetch, spawn: spawnDownload().spawn, timeoutMs: 20 });
      expect(r).toEqual({ ok: false, falha: 'tempo' });
      expect(rede.chamadas[0].init?.signal?.aborted).toBe(true);
      expect(conteudo(userData)).toEqual([]);
    });
  });

  it('tempo limite com o corpo preso no meio: tempo', async () => {
    await comUserData(async (userData) => {
      const r = await baixarLauncher(userData, {
        fetch: fetchFalso(() => resposta([ZIP_FALSO[0]], {}, true)).fetch,
        spawn: spawnDownload().spawn,
        timeoutMs: 20,
      });
      expect(r).toEqual({ ok: false, falha: 'tempo' });
      expect(conteudo(userData)).toEqual([]);
    });
  });

  it('cancelado no meio do download: cancelado, sem sobrar o zip', async () => {
    await comUserData(async (userData) => {
      const controle = new AbortController();
      const proc = spawnDownload();
      const r = await baixarLauncher(userData, {
        fetch: fetchFalso(() => resposta([ZIP_FALSO[0]], {}, true)).fetch,
        spawn: proc.spawn,
        sinal: controle.signal,
        aoProgresso: () => controle.abort(),
      });
      expect(r).toEqual({ ok: false, falha: 'cancelado' });
      expect(proc.chamadas).toHaveLength(0);
      expect(conteudo(userData)).toEqual([]);
    });
  });

  it('já cancelado antes: nem chama o fetch nem cria a pasta', async () => {
    await comUserData(async (userData) => {
      const controle = new AbortController();
      controle.abort();
      const rede = fetchFalso(() => resposta());
      const r = await baixarLauncher(userData, { fetch: rede.fetch, spawn: spawnDownload().spawn, sinal: controle.signal });
      expect(r).toEqual({ ok: false, falha: 'cancelado' });
      expect(rede.chamadas).toHaveLength(0);
      expect(fs.existsSync(pastaLauncher(userData))).toBe(false);
    });
  });

  it('cancelado durante o tar: mata o tar, cancelado, e apaga o que o zip criou', async () => {
    await comUserData(async (userData) => {
      const controle = new AbortController();
      const matar = vi.fn((f: unknown) => (f as Falso).emit('close', null));
      const proc = spawnDownload({
        tar: (_args, cwd) => {
          fs.writeFileSync(path.join(cwd, NOME_LAUNCHER), 'metade');
          setTimeout(() => controle.abort(), 0);
          return null;
        },
      });
      const r = await baixarLauncher(userData, {
        fetch: fetchFalso(() => resposta()).fetch,
        spawn: proc.spawn,
        sinal: controle.signal,
        matar,
      });
      expect(r).toEqual({ ok: false, falha: 'cancelado' });
      expect(matar).toHaveBeenCalledTimes(1);
      expect(proc.chamadas).toHaveLength(1);
      expect(conteudo(userData)).toEqual([]);
    });
  });

  it('tar falhou: extrair; apaga o zip, o exe e o que o zip criou, e deixa o que já estava na pasta', async () => {
    await comUserData(async (userData) => {
      fs.mkdirSync(pastaLauncher(userData), { recursive: true });
      fs.writeFileSync(path.join(pastaLauncher(userData), 'ja-estava.txt'), 'antigo');
      const proc = spawnDownload({
        tar: (_args, cwd) => {
          fs.writeFileSync(path.join(cwd, NOME_LAUNCHER), 'metade');
          fs.mkdirSync(path.join(cwd, 'sub'));
          fs.writeFileSync(path.join(cwd, 'sub', 'x.dll'), 'x');
          return { codigo: 1, stderr: 'tar.exe: Error opening archive' };
        },
      });
      const r = await baixarLauncher(userData, { fetch: fetchFalso(() => resposta()).fetch, spawn: proc.spawn });
      expect(r).toEqual({ ok: false, falha: 'extrair' });
      expect(proc.chamadas).toHaveLength(1);
      expect(conteudo(userData)).toEqual(['ja-estava.txt']);
    });
  });

  it('zip sem o exe: sem-exe, sem rodar o --version, sem sobrar nada do zip', async () => {
    await comUserData(async (userData) => {
      const proc = spawnDownload({
        tar: (_args, cwd) => {
          fs.writeFileSync(path.join(cwd, 'outra-coisa.exe'), 'x');
          return { codigo: 0 };
        },
      });
      const r = await baixarLauncher(userData, { fetch: fetchFalso(() => resposta()).fetch, spawn: proc.spawn });
      expect(r).toEqual({ ok: false, falha: 'sem-exe' });
      expect(proc.chamadas).toHaveLength(1);
      expect(conteudo(userData)).toEqual([]);
    });
  });

  it('a conferência do exe usa o `existe` pedido, no caminho fixo', async () => {
    await comUserData(async (userData) => {
      const vistos: string[] = [];
      const r = await baixarLauncher(userData, {
        fetch: fetchFalso(() => resposta()).fetch,
        spawn: spawnDownload().spawn,
        existe: (c) => {
          vistos.push(c);
          return false;
        },
      });
      expect(r).toEqual({ ok: false, falha: 'sem-exe' });
      expect(vistos).toEqual([caminhoLauncher(userData)]);
    });
  });

  it('--version de outra versão: versao-diferente, e o exe baixado é apagado', async () => {
    await comUserData(async (userData) => {
      const proc = spawnDownload({ versao: { stdout: 'benchmark-launcher-cli version 3.4.0\n', codigo: 0 } });
      const r = await baixarLauncher(userData, { fetch: fetchFalso(() => resposta()).fetch, spawn: proc.spawn });
      expect(r).toEqual({ ok: false, falha: 'versao-diferente' });
      expect(conteudo(userData)).toEqual([]);
    });
  });

  it('--version que falha: launcher desatualizado, sem internet, ou não abriu', async () => {
    const casos: [RespostaProcesso, FalhaLauncher][] = [
      [{ stderr: 'current launcher not supported', codigo: 1 }, 'launcher-desatualizado'],
      [{ stderr: 'dial tcp: no such host', codigo: 1 }, 'sem-internet'],
      [{ stderr: 'boom', codigo: 1 }, 'launcher-nao-abriu'],
      [{ stdout: 'nada', codigo: 0 }, 'launcher-nao-abriu'],
      // A versão certa, mas saindo com erro: não abriu direito.
      [{ stdout: `benchmark-launcher-cli version ${VERSAO_LAUNCHER_TESTADA}\n`, codigo: 1 }, 'launcher-nao-abriu'],
    ];
    for (const [versao, falha] of casos) {
      await comUserData(async (userData) => {
        const r = await baixarLauncher(userData, { fetch: fetchFalso(() => resposta()).fetch, spawn: spawnDownload({ versao }).spawn });
        expect(r).toEqual({ ok: false, falha });
        expect(conteudo(userData)).toEqual([]);
      });
    }
  });

  it('--version preso: tempo, matando o launcher', async () => {
    await comUserData(async (userData) => {
      const matar = vi.fn((f: unknown) => (f as Falso).emit('close', null));
      const proc = spawnDownload({ versao: null });
      // Encurta só o teto do --version: o relógio de 2 min criado depois de o launcher abrir (o do tar,
      // de mesmo tamanho, já foi desligado).
      let versaoAberta = false;
      const spawn = ((exe: string, args: string[], opcoes: Record<string, unknown>) => {
        if (exe === caminhoLauncher(userData)) versaoAberta = true;
        return (proc.spawn as unknown as (e: string, a: string[], o: Record<string, unknown>) => unknown)(exe, args, opcoes);
      }) as never;
      const real = globalThis.setTimeout;
      globalThis.setTimeout = ((fn: () => void, ms?: number) =>
        real(fn, versaoAberta && ms === TEMPO_LIMITE_VERSAO_MS ? 5 : ms)) as typeof setTimeout;
      let r;
      try {
        r = await baixarLauncher(userData, { fetch: fetchFalso(() => resposta()).fetch, spawn, matar });
      } finally {
        globalThis.setTimeout = real;
      }
      expect(r).toEqual({ ok: false, falha: 'tempo' });
      expect(matar).toHaveBeenCalledTimes(1);
      expect(matar).toHaveBeenCalledWith(proc.chamadas[1].filho);
      expect(conteudo(userData)).toEqual([]);
    });
  });

  it('sem conseguir criar a pasta: disco, sem baixar', async () => {
    await comUserData(async (userData) => {
      // Um arquivo com o nome da pasta impede o mkdir.
      fs.writeFileSync(pastaLauncher(userData), 'atrapalha');
      const rede = fetchFalso(() => resposta());
      const r = await baixarLauncher(userData, { fetch: rede.fetch, spawn: spawnDownload().spawn });
      expect(r).toEqual({ ok: false, falha: 'disco' });
      expect(rede.chamadas).toHaveLength(0);
      expect(fs.readFileSync(pastaLauncher(userData), 'utf8')).toBe('atrapalha');
    });
  });

  it('sem conseguir gravar o zip: disco, sem rodar o tar e sem sobrar nada', async () => {
    await comUserData(async (userData) => {
      // Uma pasta com o nome do zip impede o writeFile.
      fs.mkdirSync(caminhoZipLauncher(userData), { recursive: true });
      const proc = spawnDownload();
      const r = await baixarLauncher(userData, { fetch: fetchFalso(() => resposta()).fetch, spawn: proc.spawn });
      expect(r).toEqual({ ok: false, falha: 'disco' });
      expect(proc.chamadas).toHaveLength(0);
      expect(conteudo(userData)).toEqual([]);
    });
  });

  it('tar preso: tempo (não extrair), matando o tar e sem sobrar nada', async () => {
    await comUserData(async (userData) => {
      const matar = vi.fn((f: unknown) => (f as Falso).emit('close', null));
      const proc = spawnDownload({ tar: () => null });
      // Encurta só o teto do tar (o --version, de mesmo tamanho, nem chega a rodar).
      const real = globalThis.setTimeout;
      globalThis.setTimeout = ((fn: () => void, ms?: number) =>
        real(fn, ms === TEMPO_LIMITE_EXTRAIR_MS ? 5 : ms)) as typeof setTimeout;
      let r;
      try {
        r = await baixarLauncher(userData, { fetch: fetchFalso(() => resposta()).fetch, spawn: proc.spawn, matar });
      } finally {
        globalThis.setTimeout = real;
      }
      expect(r).toEqual({ ok: false, falha: 'tempo' });
      expect(proc.chamadas).toHaveLength(1);
      expect(matar).toHaveBeenCalledTimes(1);
      expect(matar).toHaveBeenCalledWith(proc.chamadas[0].filho);
      expect(conteudo(userData)).toEqual([]);
    });
  });

  it('usuário com "Submit authenticate" no nome da pasta: o download segue (a recusa é só pros argumentos do launcher)', async () => {
    const raiz = fs.mkdtempSync(path.join(os.tmpdir(), 'Submit authenticate '));
    try {
      const proc = spawnDownload();
      const r = await baixarLauncher(raiz, { fetch: fetchFalso(() => resposta()).fetch, spawn: proc.spawn });
      expect(r).toEqual({ ok: true, exe: caminhoLauncher(raiz) });
      expect(proc.chamadas).toHaveLength(2);
    } finally {
      fs.rmSync(raiz, { recursive: true, force: true });
    }
  });

  it('aoProgresso que lança (tela fechada) não derruba o download', async () => {
    await comUserData(async (userData) => {
      const r = await baixarLauncher(userData, {
        fetch: fetchFalso(() => resposta()).fetch,
        spawn: spawnDownload().spawn,
        aoProgresso: () => {
          throw new Error('tela fechada');
        },
      });
      expect(r).toEqual({ ok: true, exe: caminhoLauncher(userData) });
    });
  });

  it('trava: com outro download em andamento, em-andamento sem tocar em nada; solta no fim (e na falha)', async () => {
    await comUserData(async (userData) => {
      let soltar: (r: Response) => void = () => {};
      const lento = fetchFalso(() => new Promise<Response>((r) => (soltar = r)));
      const primeiro = baixarLauncher(userData, { fetch: lento.fetch, spawn: spawnDownload().spawn });
      const outra = fetchFalso(() => resposta());
      expect(await baixarLauncher(userData, { fetch: outra.fetch, spawn: spawnDownload().spawn })).toEqual({
        ok: false,
        falha: 'em-andamento',
      });
      expect(outra.chamadas).toHaveLength(0);
      await vi.waitFor(() => expect(lento.chamadas).toHaveLength(1));
      soltar(resposta());
      expect((await primeiro).ok).toBe(true);
      // Solta depois de uma falha também (com spawn falso: nem uma regressão abre o tar de verdade).
      const depoisDo500 = spawnDownload();
      expect(
        await baixarLauncher(userData, { fetch: fetchFalso(() => resposta([], { status: 500 })).fetch, spawn: depoisDo500.spawn }),
      ).toEqual({
        ok: false,
        falha: 'http',
      });
      expect(depoisDo500.chamadas).toHaveLength(0);
      expect((await baixarLauncher(userData, { fetch: outra.fetch, spawn: spawnDownload().spawn })).ok).toBe(true);
    });
  });
});
