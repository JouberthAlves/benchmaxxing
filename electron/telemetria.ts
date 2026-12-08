/**
 * Telemetria durante um benchmark automático (v0.9.0): uso da CPU e da GPU pelos contadores de
 * desempenho do Windows, lidos pelas classes CIM (o nome delas não muda com o idioma do Windows,
 * ao contrário dos contadores do typeperf). Uma amostra por segundo, mais ou menos. Temperatura e
 * consumo continuam vindo do log do HWiNFO. Sem `import` de 'electron', pra rodar no Vitest.
 */
import type { ChildProcess, spawn as spawnNode } from 'node:child_process';
import type { PontoSerie } from '../src/domain/tipos';
import { executar } from './benchs';
import { caminhoDoPowershell } from './pecas';

/** Uma linha de JSON por amostra; a GPU é o maior entre os motores 3D e Compute (o Blender usa Compute). */
export const SCRIPT_TELEMETRIA = [
  "$ErrorActionPreference = 'SilentlyContinue'",
  '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
  'while ($true) {',
  "  $cpu = (Get-CimInstance Win32_PerfFormattedData_PerfOS_Processor -Filter \"Name='_Total'\").PercentProcessorTime",
  '  $g = @(Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine)',
  "  $g3d = ($g | Where-Object { $_.Name -like '*engtype_3D' } | Measure-Object UtilizationPercentage -Sum).Sum",
  "  $gc = ($g | Where-Object { $_.Name -like '*engtype_Compute*' } | Measure-Object UtilizationPercentage -Sum).Sum",
  '  [pscustomobject]@{ cpu = $cpu; g3d = $g3d; gc = $gc } | ConvertTo-Json -Compress',
  '  Start-Sleep -Milliseconds 1000',
  '}',
].join('\n');

/** Teto de pontos guardados (o mesmo da série do HWiNFO na rodada é 1000). */
const MAX_PONTOS = 600;

const porcento = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : null);

/** Uma linha do script vira um ponto (null se a linha não for uma amostra). */
export function pontoDaLinha(linha: string, t: number): PontoSerie | null {
  let dado: unknown;
  try {
    dado = JSON.parse(linha);
  } catch {
    return null;
  }
  if (typeof dado !== 'object' || dado === null) return null;
  const { cpu, g3d, gc } = dado as Record<string, unknown>;
  const gpus = [porcento(g3d), porcento(gc)].filter((x): x is number => x !== null);
  return {
    t,
    cpuUso: porcento(cpu),
    gpuUso: gpus.length ? Math.max(...gpus) : null,
    tempCpu: null,
    tempGpu: null,
    hotspot: null,
    pptCpu: null,
    potGpu: null,
    tempDiscoMax: null,
    estrangCpu: false,
  };
}

/** Mantém no máximo `max` pontos, pegando de forma espaçada (o primeiro e o último ficam). */
export function reduzir(pontos: readonly PontoSerie[], max = MAX_PONTOS): PontoSerie[] {
  if (pontos.length <= max) return [...pontos];
  return Array.from({ length: max }, (_, i) => pontos[Math.round((i * (pontos.length - 1)) / (max - 1))]!);
}

/** Começa a amostrar; `parar()` encerra o PowerShell e devolve a série (t em segundos desde o início). */
export function iniciarTelemetria(o: { spawn?: typeof spawnNode; matar?: (f: ChildProcess) => void; agora?: () => number } = {}): {
  parar: () => Promise<PontoSerie[]>;
} {
  const agora = o.agora ?? Date.now;
  const inicio = agora();
  const pontos: PontoSerie[] = [];
  const controle = new AbortController();
  const fim = executar(caminhoDoPowershell(), ['-NoProfile', '-NonInteractive', '-Command', SCRIPT_TELEMETRIA], {
    // Teto de segurança: o benchmark mais longo (download + Blender) acaba bem antes.
    timeoutMs: 60 * 60_000,
    sinal: controle.signal,
    spawn: o.spawn,
    matar: o.matar,
    aoLinha: (linha) => {
      const p = pontoDaLinha(linha, Math.round((agora() - inicio) / 100) / 10);
      if (p && pontos.length < MAX_PONTOS * 20) pontos.push(p);
    },
  });
  return {
    parar: async () => {
      controle.abort();
      await fim;
      return reduzir(pontos);
    },
  };
}
