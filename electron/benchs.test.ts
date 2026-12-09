import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  acharFurmark,
  ARGS_FURMARK,
  caminhosDoFurmark,
  comandoCancelar,
  executar,
  furmarkConcluiu,
  matarArvore,
  matarArvoreAgora,
  rodarFurmark,
  TEMPO_LIMITE_FURMARK,
  type FimExecucao,
} from './benchs';

/** Um processo falso: só os eventos que o `executar` ouve. */
function processoFalso(pid = 4321) {
  const filho = new EventEmitter() as EventEmitter & { pid: number; kill: () => boolean };
  filho.pid = pid;
  filho.kill = () => true;
  return filho;
}

const pastas: string[] = [];
afterEach(() => {
  for (const p of pastas.splice(0)) fs.rmSync(p, { recursive: true, force: true });
});

describe('FurMark 2: argumentos e caminhos fixos', () => {
  it('argumentos do protocolo (OpenGL, 1920×1080, tela cheia, 60 s, com pontuação)', () => {
    expect(ARGS_FURMARK.join(' ')).toBe(
      '--demo furmark-gl --width 1920 --height 1080 --fullscreen --max-time 60 --benchmark --no-score-box',
    );
    expect(TEMPO_LIMITE_FURMARK).toBe(180_000);
  });

  it('só os dois caminhos do Program Files (x64 primeiro)', () => {
    expect(caminhosDoFurmark('D:\\Programas')).toEqual([
      'D:\\Programas\\Geeks3D\\FurMark2_x64\\furmark.exe',
      'D:\\Programas\\Geeks3D\\FurMark2_x86\\furmark.exe',
    ]);
    // Variável vazia, relativa ou de rede: o padrão.
    for (const ruim of [undefined, '', 'Programas', '\\\\servidor\\c$']) {
      expect(caminhosDoFurmark(ruim)[0]).toBe('C:\\Program Files\\Geeks3D\\FurMark2_x64\\furmark.exe');
    }
  });

  it('acharFurmark devolve o primeiro que existe, e só da lista', () => {
    const vistos: string[] = [];
    const so86 = (c: string) => {
      vistos.push(c);
      return c.includes('FurMark2_x86');
    };
    expect(acharFurmark(so86, 'C:\\Program Files')).toBe('C:\\Program Files\\Geeks3D\\FurMark2_x86\\furmark.exe');
    expect(vistos).toEqual(caminhosDoFurmark('C:\\Program Files'));
    expect(acharFurmark(() => false, 'C:\\Program Files')).toBeNull();
  });
});

describe('furmarkConcluiu', () => {
  const fim = (motivo: FimExecucao['motivo'], codigo: number | null): FimExecucao => ({ codigo, motivo });

  it('o FurMark 2 sai com código 1 mesmo num teste bom: vale se gravou uma linha nova no _scores.csv', () => {
    expect(furmarkConcluiu(fim('falhou', 1), 3, 4)).toBe(true);
    expect(furmarkConcluiu(fim('ok', 0), 0, 1)).toBe(true);
  });

  it('sem linha nova não vale, nem com código 0 (seria o resultado de um teste antigo)', () => {
    expect(furmarkConcluiu(fim('falhou', 1), 4, 4)).toBe(false);
    expect(furmarkConcluiu(fim('ok', 0), 3, 3)).toBe(false);
  });

  it('não abriu, tempo esgotado ou cancelado nunca vale, mesmo com linha nova', () => {
    expect(furmarkConcluiu(fim('falhou', null), 3, 4)).toBe(false);
    expect(furmarkConcluiu(fim('tempo', null), 3, 4)).toBe(false);
    expect(furmarkConcluiu(fim('cancelado', null), 3, 4)).toBe(false);
  });
});

describe('cancelar', () => {
  it('taskkill da pasta do Windows, matando a árvore do processo', () => {
    expect(comandoCancelar(1234, 'C:\\Windows')).toEqual({
      exe: 'C:\\Windows\\System32\\taskkill.exe',
      args: ['/PID', '1234', '/T', '/F'],
    });
    expect(comandoCancelar(1, '\\\\servidor\\win').exe).toBe('C:\\Windows\\System32\\taskkill.exe');
  });

  it('matarArvore chama o taskkill com o pid do filho, sem shell', () => {
    const chamadas: { exe: string; args: readonly string[]; shell: unknown }[] = [];
    const criar = ((exe: string, args: readonly string[], opcoes: { shell?: unknown }) => {
      chamadas.push({ exe, args, shell: opcoes.shell });
      return processoFalso();
    }) as never;
    matarArvore(processoFalso(777) as never, criar);
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0]?.exe).toMatch(/\\System32\\taskkill\.exe$/);
    expect(chamadas[0]?.args).toEqual(['/PID', '777', '/T', '/F']);
    expect(chamadas[0]?.shell).toBe(false);
  });

  it('matarArvore: taskkill que sai com erro (ou nem abre) cai no kill do Node', () => {
    for (const evento of [['close', 1], ['error', new Error('ENOENT')]] as const) {
      const taskkill = processoFalso();
      const filho = processoFalso(778);
      let mortes = 0;
      filho.kill = () => {
        mortes++;
        return true;
      };
      matarArvore(filho as never, (() => taskkill) as never);
      taskkill.emit(evento[0], evento[1]);
      expect(mortes, evento[0]).toBe(1);
    }
    const ok = processoFalso();
    const vivo = processoFalso(779);
    let mortes = 0;
    vivo.kill = () => {
      mortes++;
      return true;
    };
    matarArvore(vivo as never, (() => ok) as never);
    ok.emit('close', 0);
    expect(mortes).toBe(0);
  });

  it('matarArvoreAgora espera o taskkill (síncrono), sem shell e com teto de tempo', () => {
    const chamadas: { exe: string; args: readonly string[]; opcoes: Record<string, unknown> }[] = [];
    const criarSync = ((exe: string, args: readonly string[], opcoes: Record<string, unknown>) => {
      chamadas.push({ exe, args, opcoes });
      return { status: 0 };
    }) as never;
    matarArvoreAgora(4242, criarSync);
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0]?.exe).toMatch(/\\System32\\taskkill\.exe$/);
    expect(chamadas[0]?.args).toEqual(['/PID', '4242', '/T', '/F']);
    expect(chamadas[0]?.opcoes).toMatchObject({ shell: false, timeout: 5000 });
    // Nem o spawnSync lançando estoura (o app está fechando).
    expect(() =>
      matarArvoreAgora(1, (() => {
        throw new Error('x');
      }) as never),
    ).not.toThrow();
  });
});

describe('executar', () => {
  it('código 0 é ok; outro código é falha; erro ao abrir é falha', async () => {
    const a = processoFalso();
    const fimA = executar('x.exe', [], { timeoutMs: 5000, spawn: (() => a) as never });
    a.emit('close', 0);
    expect(await fimA).toEqual({ codigo: 0, motivo: 'ok' });

    const b = processoFalso();
    const fimB = executar('x.exe', [], { timeoutMs: 5000, spawn: (() => b) as never });
    b.emit('close', 1);
    expect(await fimB).toEqual({ codigo: 1, motivo: 'falhou' });

    const c = processoFalso();
    const fimC = executar('x.exe', [], { timeoutMs: 5000, spawn: (() => c) as never });
    c.emit('error', new Error('ENOENT'));
    expect(await fimC).toEqual({ codigo: null, motivo: 'falhou' });
  });

  it('passa os argumentos fixos, sem shell', async () => {
    const filho = processoFalso();
    let recebido: { exe: string; args: string[]; shell: unknown } | null = null;
    const fim = executar('f.exe', ARGS_FURMARK, {
      timeoutMs: 5000,
      spawn: ((exe: string, args: string[], opcoes: { shell?: unknown }) => {
        recebido = { exe, args, shell: opcoes.shell };
        return filho;
      }) as never,
    });
    filho.emit('close', 1);
    await fim;
    expect(recebido).toEqual({ exe: 'f.exe', args: [...ARGS_FURMARK], shell: false });
  });

  it('mata o processo no tempo limite e no cancelamento', async () => {
    const filho = processoFalso();
    let mortos = 0;
    const matar = () => {
      mortos++;
      filho.emit('close', null);
    };
    expect((await executar('x.exe', [], { timeoutMs: 10, spawn: (() => filho) as never, matar })).motivo).toBe('tempo');
    expect(mortos).toBe(1);

    const outro = processoFalso();
    const controle = new AbortController();
    const fim = executar('x.exe', [], {
      timeoutMs: 5000,
      sinal: controle.signal,
      spawn: (() => outro) as never,
      matar: () => outro.emit('close', null),
    });
    controle.abort();
    expect((await fim).motivo).toBe('cancelado');
  });

  it('processo que não fecha nem depois de mandar matar: a execução termina pela folga', async () => {
    const preso = processoFalso();
    let mortos = 0;
    const fim = await executar('x.exe', [], {
      timeoutMs: 10,
      folgaMs: 10,
      spawn: (() => preso) as never,
      matar: () => {
        mortos++;
      },
    });
    expect(fim).toEqual({ codigo: null, motivo: 'tempo' });
    expect(mortos).toBe(1);

    const outro = processoFalso();
    const controle = new AbortController();
    const cancelado = executar('x.exe', [], {
      timeoutMs: 5000,
      folgaMs: 10,
      sinal: controle.signal,
      spawn: (() => outro) as never,
      matar: () => undefined,
    });
    controle.abort();
    expect(await cancelado).toEqual({ codigo: null, motivo: 'cancelado' });
  });

  it('aoAbrir recebe o processo aberto (o main guarda o pid)', async () => {
    const filho = processoFalso(9001);
    let pid: number | undefined;
    const fim = executar('x.exe', [], {
      timeoutMs: 5000,
      spawn: (() => filho) as never,
      aoAbrir: (f) => {
        pid = f.pid;
      },
    });
    expect(pid).toBe(9001);
    filho.emit('close', 0);
    await fim;
  });

  it('spawn que lança vira falha, sem estourar', async () => {
    const fim = await executar('x.exe', [], {
      timeoutMs: 5000,
      spawn: (() => {
        throw new Error('ENOENT');
      }) as never,
    });
    expect(fim.motivo).toBe('falhou');
  });
});

describe('rodarFurmark', () => {
  function pastaComFurmark(linhas: string[]): { exe: string; scores: string } {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmaxxing furmark-'));
    pastas.push(pasta);
    const exe = path.join(pasta, 'furmark.exe');
    fs.writeFileSync(exe, '');
    const scores = path.join(pasta, '_scores.csv');
    if (linhas.length) fs.writeFileSync(scores, `${linhas.join('\n')}\n`);
    return { exe, scores };
  }

  it('sem FurMark achado: nem tenta rodar', async () => {
    expect(await rodarFurmark(null)).toEqual({ ok: false, motivo: 'sem-furmark' });
  });

  it('saiu com código 1 e gravou uma linha nova: devolve o _scores.csv', async () => {
    const { exe, scores } = pastaComFurmark(['cabecalho', 'teste antigo']);
    const filho = processoFalso();
    let cwd: unknown;
    const fim = rodarFurmark(exe, {
      spawn: ((_e: string, _a: string[], opcoes: { cwd?: unknown }) => {
        cwd = opcoes.cwd;
        return filho;
      }) as never,
    });
    fs.appendFileSync(scores, 'teste novo\n');
    filho.emit('close', 1);
    const r = await fim;
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.arquivo.caminho).toBe(scores);
      expect(r.arquivo.nome).toBe('_scores.csv');
      expect(r.arquivo.tamanho).toBeGreaterThan(0);
    }
    expect(cwd).toBe(path.dirname(exe));
  });

  it('fechou sem gravar a pontuação: falhou; cancelado continua cancelado', async () => {
    const { exe } = pastaComFurmark(['cabecalho']);
    const filho = processoFalso();
    const fim = rodarFurmark(exe, { spawn: (() => filho) as never });
    filho.emit('close', 1);
    expect(await fim).toEqual({ ok: false, motivo: 'falhou' });

    const outro = processoFalso();
    const controle = new AbortController();
    const cancelado = rodarFurmark(exe, {
      sinal: controle.signal,
      spawn: (() => outro) as never,
      matar: () => outro.emit('close', null),
    });
    controle.abort();
    expect(await cancelado).toEqual({ ok: false, motivo: 'cancelado' });
  });
});
