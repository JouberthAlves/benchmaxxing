import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { iniciarTelemetria, pontoDaLinha, reduzir, SCRIPT_TELEMETRIA } from './telemetria';

describe('pontoDaLinha', () => {
  it('lê CPU e pega o maior entre os motores 3D e Compute da GPU', () => {
    const p = pontoDaLinha('{"cpu":37,"g3d":12,"gc":96}', 4.5)!;
    expect(p).toMatchObject({ t: 4.5, cpuUso: 37, gpuUso: 96, tempCpu: null, tempGpu: null, estrangCpu: false });
  });
  it('limita a 100 (a soma dos motores passa disso) e aceita GPU ausente', () => {
    expect(pontoDaLinha('{"cpu":100,"g3d":180,"gc":null}', 0)?.gpuUso).toBe(100);
    expect(pontoDaLinha('{"cpu":5}', 0)?.gpuUso).toBeNull();
  });
  it('linha que não é amostra é ignorada', () => {
    expect(pontoDaLinha('AVISO: algo', 0)).toBeNull();
    expect(pontoDaLinha('null', 0)).toBeNull();
  });
});

describe('reduzir', () => {
  it('mantém o primeiro e o último e respeita o teto', () => {
    const pontos = Array.from({ length: 1000 }, (_, i) => pontoDaLinha(`{"cpu":${i % 100}}`, i)!);
    const r = reduzir(pontos, 600);
    expect(r).toHaveLength(600);
    expect(r[0]!.t).toBe(0);
    expect(r.at(-1)!.t).toBe(999);
  });
});

describe('iniciarTelemetria', () => {
  it('usa só classes CIM (não dependem do idioma do Windows)', () => {
    expect(SCRIPT_TELEMETRIA).toMatch(/Win32_PerfFormattedData_PerfOS_Processor/);
    expect(SCRIPT_TELEMETRIA).toMatch(/Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine/);
  });

  it('junta os pontos até parar e encerra o processo', async () => {
    const filho = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), pid: 1, kill: () => true });
    let relogio = 1000;
    const t = iniciarTelemetria({ spawn: (() => filho) as never, matar: () => filho.emit('close', null), agora: () => relogio });
    relogio = 3000;
    filho.stdout.write('{"cpu":50,"g3d":10,"gc":0}\n');
    await new Promise((r) => setImmediate(r));
    const serie = await t.parar();
    expect(serie).toHaveLength(1);
    expect(serie[0]).toMatchObject({ t: 2, cpuUso: 50, gpuUso: 10 });
  });
});
