import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ARGS_FURMARK,
  fracaoDoDownload,
  furmarkConcluiu,
  argsBlender,
  aspasPs,
  backendGpuDe,
  baixarLauncher,
  CENAS,
  executar,
  LAUNCHER,
  lerResultadoBlender,
  VERSAO_BLENDER,
} from './benchs';
import { REFERENCIAS } from '../src/domain/referencias';

/** Saída no formato do `benchmark --json` do launcher (README oficial); os números são de exemplo. */
const SAIDA = fs.readFileSync(path.join(import.meta.dirname, 'fixtures', 'blender-benchmark.txt'), 'utf8');

describe('lerResultadoBlender', () => {
  it('soma as amostras por minuto das 3 cenas e limpa o nome do dispositivo', () => {
    const r = lerResultadoBlender(SAIDA);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.resultado).toEqual({
      versaoBlender: '4.5.0',
      backend: 'CPU',
      dispositivo: 'AMD Ryzen 7 5700X 8-Core Processor',
      porCena: { monster: 98.51, junkshop: 64.12, classroom: 47.6 },
      pontuacao: 210.23,
    });
  });

  it('lê a saída real do launcher 3.3.0 mesmo com a barra de progresso grudada antes do JSON', () => {
    const real = (nome: string) => fs.readFileSync(path.join(import.meta.dirname, 'fixtures', nome), 'utf8');
    // O launcher manda a barra (sem quebra de linha no fim) na saída de erro e o JSON na padrão.
    const misturada = real('blender-real-stderr.txt') + real('blender-real-stdout.txt');
    const r = lerResultadoBlender(misturada);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.resultado.backend).toBe('CPU');
    expect(r.resultado.dispositivo).toBe('AMD Ryzen 7 5700G with Radeon Graphics');
    expect(Object.keys(r.resultado.porCena)).toEqual(['monster', 'junkshop', 'classroom']);
    expect(r.resultado.pontuacao).toBeGreaterThan(0);
  });

  it('recusa saída sem JSON, outra versão ou cena faltando', () => {
    expect(lerResultadoBlender('ERROR: Did not receive Benchmark JSON Data.').ok).toBe(false);
    expect(lerResultadoBlender(SAIDA.replaceAll('"version": "4.5.0"', '"version": "4.2.0"')).ok).toBe(false);
    expect(lerResultadoBlender(SAIDA.replace('"label": "classroom"', '"label": "bmw27"')).ok).toBe(false);
  });

  it('recusa cenas em dispositivos diferentes', () => {
    const misturado = SAIDA.replace('"name": "AMD Ryzen 7 5700X 8-Core Processor" }],\n      "num_cpu_threads": 16\n    },\n    "stats": { "samples_per_minute": 47.6', '"name": "Outra CPU" }],\n      "num_cpu_threads": 16\n    },\n    "stats": { "samples_per_minute": 47.6');
    expect(lerResultadoBlender(misturado).ok).toBe(false);
  });
});

describe('backendGpuDe', () => {
  it('prefere OptiX na NVIDIA (que também lista CUDA) e acha HIP na AMD', () => {
    expect(backendGpuDe('AMD Ryzen 7 5700X\tCPU\nNVIDIA GeForce RTX 4070\tCUDA\nNVIDIA GeForce RTX 4070\tOPTIX\n')).toEqual({
      backend: 'OPTIX',
      dispositivo: 'NVIDIA GeForce RTX 4070',
    });
    expect(backendGpuDe('AMD Ryzen 7 5700X\tCPU\r\nAMD Radeon RX 9060 XT\tHIP\r\n')?.backend).toBe('HIP');
  });
  it('sem GPU compatível dá null', () => {
    expect(backendGpuDe('AMD Ryzen 7 5700X\tCPU\n')).toBeNull();
  });
});

describe('argumentos fixos', () => {
  it('o Blender roda a versão e as cenas da base de referências', () => {
    expect(VERSAO_BLENDER).toBe(REFERENCIAS.versaoBlender);
    expect([...CENAS]).toEqual(REFERENCIAS.cenas);
    expect(argsBlender.rodar('HIP')).toEqual(['benchmark', '--blender-version', '4.5.0', '--device-type', 'HIP', '--json', 'monster', 'junkshop', 'classroom']);
  });
  it('o FurMark segue o protocolo da bateria (OpenGL, 1920×1080 em tela cheia, 60 s): em janela a altura cai pra 1061', () => {
    expect(ARGS_FURMARK.join(' ')).toBe('--demo furmark-gl --width 1920 --height 1080 --fullscreen --max-time 60 --benchmark --no-score-box');
  });
  it('aspas simples do PowerShell não deixam o caminho escapar', () => {
    expect(aspasPs("C:\\Users\\O'Brien\\x.zip")).toBe("'C:\\Users\\O''Brien\\x.zip'");
  });
});

/** Processo falso: o teste decide a saída e quando fecha. */
function processoFalso() {
  const filho = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), pid: 123, kill: () => true });
  return filho;
}

describe('fracaoDoDownload', () => {
  it('anda da fração do começo até perto da do fim conforme a pasta cresce', () => {
    expect(fracaoDoDownload(1000, 1000, 2000, 0.1, 0.5)).toBe(0.1);
    expect(fracaoDoDownload(2000, 1000, 2000, 0.1, 0.5)).toBeCloseTo(0.3);
  });

  it('nunca chega no fim da etapa nem volta pra trás (pasta que encolhe ao apagar o .zip)', () => {
    expect(fracaoDoDownload(9000, 1000, 2000, 0.1, 0.5)).toBeCloseTo(0.49);
    expect(fracaoDoDownload(500, 1000, 2000, 0.1, 0.5)).toBe(0.1);
  });
});

describe('furmarkConcluiu', () => {
  const fim = (motivo: 'ok' | 'tempo' | 'cancelado' | 'falhou', codigo: number | null) => ({ codigo, saida: '', motivo });

  it('o FurMark 2 sai com código 1 mesmo depois de um teste bom: vale se gravou uma linha nova no _scores.csv', () => {
    expect(furmarkConcluiu(fim('falhou', 1), 3, 4)).toBe(true);
  });

  it('código diferente de zero sem linha nova é falha de verdade', () => {
    expect(furmarkConcluiu(fim('falhou', 1), 4, 4)).toBe(false);
    expect(furmarkConcluiu(fim('falhou', null), 3, 4)).toBe(false);
  });

  it('tempo esgotado ou cancelado nunca vale, mesmo com linha nova', () => {
    expect(furmarkConcluiu(fim('tempo', null), 3, 4)).toBe(false);
    expect(furmarkConcluiu(fim('cancelado', null), 3, 4)).toBe(false);
  });

  it('código 0 vale', () => {
    expect(furmarkConcluiu(fim('ok', 0), 3, 3)).toBe(true);
  });
});

describe('executar', () => {
  it('junta a saída, avisa linha a linha e termina ok com código 0', async () => {
    const filho = processoFalso();
    const linhas: string[] = [];
    const fim = executar('x.exe', ['a'], { timeoutMs: 5000, spawn: (() => filho) as never, aoLinha: (l) => linhas.push(l) });
    filho.stdout.write('um\ndo');
    filho.stdout.write('is\n');
    filho.emit('close', 0);
    expect(await fim).toEqual({ codigo: 0, saida: 'um\ndois\n', motivo: 'ok' });
    expect(linhas).toEqual(['um', 'dois']);
  });

  it('código diferente de 0 é falha', async () => {
    const filho = processoFalso();
    const fim = executar('x.exe', [], { timeoutMs: 5000, spawn: (() => filho) as never });
    filho.emit('close', 1);
    expect((await fim).motivo).toBe('falhou');
  });

  it('mata o processo no tempo limite', async () => {
    const filho = processoFalso();
    let mortos = 0;
    const fim = executar('x.exe', [], {
      timeoutMs: 10,
      spawn: (() => filho) as never,
      matar: () => {
        mortos++;
        filho.emit('close', null);
      },
    });
    expect((await fim).motivo).toBe('tempo');
    expect(mortos).toBe(1);
  });

  it('cancela pelo sinal', async () => {
    const filho = processoFalso();
    const controle = new AbortController();
    const fim = executar('x.exe', [], { timeoutMs: 5000, sinal: controle.signal, spawn: (() => filho) as never, matar: () => filho.emit('close', null) });
    controle.abort();
    expect((await fim).motivo).toBe('cancelado');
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

describe('baixarLauncher', () => {
  let pasta = '';
  afterEach(() => {
    if (pasta) fs.rmSync(pasta, { recursive: true, force: true });
  });

  it('recusa e apaga arquivo que não bate com o hash oficial', async () => {
    pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'bmx-benchs-'));
    let extraiu = false;
    const r = await baixarLauncher(pasta, {
      buscar: (async () => new Response('arquivo falso')) as typeof fetch,
      extrair: async () => {
        extraiu = true;
        return true;
      },
    });
    expect(r).toEqual({ ok: false, erro: 'O arquivo baixado não bate com o oficial do Blender. Nada foi instalado.' });
    expect(extraiu).toBe(false);
    expect(fs.readdirSync(pasta)).toEqual([]);
  });

  it('erro de rede vira mensagem simples', async () => {
    pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'bmx-benchs-'));
    const r = await baixarLauncher(pasta, {
      buscar: (async () => {
        throw new Error('ECONNRESET');
      }) as typeof fetch,
    });
    expect(r.ok).toBe(false);
    expect(fs.readdirSync(pasta)).toEqual([]);
  });

  it('entrega pra extração um arquivo .zip (o Expand-Archive recusa outra extensão)', async () => {
    pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'bmx-benchs-'));
    const conteudo = Buffer.from('zip de teste');
    let recebido = '';
    let existia = false;
    await baixarLauncher(pasta, {
      buscar: (async () => new Response(conteudo)) as typeof fetch,
      oficial: { sha256Zip: createHash('sha256').update(conteudo).digest('hex'), bytes: conteudo.length },
      extrair: async (zip) => {
        recebido = zip;
        existia = fs.existsSync(zip);
        return true;
      },
    });
    expect(path.extname(recebido)).toBe('.zip');
    expect(existia).toBe(true);
    expect(fs.readdirSync(pasta)).toEqual([]);
  });

  it('usa o endereço e os hashes do launcher oficial', () => {
    expect(LAUNCHER.url).toMatch(/^https:\/\/download\.blender\.org\/release\/BlenderBenchmark2\.0\/launcher\//);
    expect(LAUNCHER.sha256Zip).toMatch(/^[0-9a-f]{64}$/);
    expect(LAUNCHER.sha256Exe).toMatch(/^[0-9a-f]{64}$/);
  });
});
