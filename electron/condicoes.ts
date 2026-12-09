/**
 * v0.9.1: plano de energia e driver da placa de vídeo lidos do Windows (condições da Nova rodada).
 * Um PowerShell por chamada, sem admin, com tempo limite curto: o `powercfg /getactivescheme` (o nome
 * do plano vem no idioma do Windows e é guardado como veio), os pacotes de driver da lista de
 * programas instalados (chaves `Uninstall` de HKLM, 64 e 32 bits) e o `DriverVersion` do
 * Win32_VideoController. Qualquer falha vira `null`. Sem `import` de 'electron', pra rodar no Vitest.
 */
import { execFile } from 'node:child_process';
import os from 'node:os';
import { MAX_TEXTO_CONDICAO, type CondicoesDoPc } from '../src/platform/ponte';
import { caminhoDoPowershell } from './pecas';

/** Tempo limite do PowerShell das condições. */
export const TEMPO_LIMITE_CONDICOES_MS = 10_000;

/** Teto de cada texto devolvido (o que passar disso não é um nome de plano nem uma versão). */
const MAX_TEXTO = MAX_TEXTO_CONDICAO;

/**
 * O powercfg pelo caminho absoluto (como o PowerShell, em pecas.ts). Da lista de programas só vão os
 * de nome começando por AMD, NVIDIA ou Intel, com nome e versão. Cada parte no seu `try`. Saída em
 * UTF-8 (o acento do "Desempenho Máximo" chega inteiro), uma linha de JSON.
 */
export const SCRIPT_CONDICOES = [
  "$ErrorActionPreference = 'Stop'",
  '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
  "$plano = try { (& (Join-Path $env:SystemRoot 'System32\\powercfg.exe') /getactivescheme | Out-String) } catch { '' }",
  "$programas = try { @(Get-ItemProperty -Path 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*', 'HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*' -ErrorAction SilentlyContinue | Where-Object { [string]$_.DisplayName -match '^(AMD|NVIDIA|Intel)' } | ForEach-Object { [pscustomobject]@{ DisplayName = [string]$_.DisplayName; DisplayVersion = [string]$_.DisplayVersion } }) } catch { @() }",
  '$videos = try { @(Get-CimInstance Win32_VideoController | ForEach-Object { [pscustomobject]@{ Name = $_.Name; DriverVersion = $_.DriverVersion } }) } catch { @() }',
  '[pscustomobject]@{ plano = [string]$plano; programas = $programas; videos = $videos } | ConvertTo-Json -Depth 3 -Compress',
].join('\n');

const NADA: CondicoesDoPc = { planoEnergia: null, driverGpu: null };

type Objeto = Record<string, unknown>;

function lista(v: unknown): Objeto[] {
  const itens = Array.isArray(v) ? v : v === undefined || v === null ? [] : [v];
  return itens.filter((x): x is Objeto => typeof x === 'object' && x !== null && !Array.isArray(x));
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
}

/**
 * Nome do plano na saída do `powercfg /getactivescheme`, como o Windows escreveu:
 * "GUID do Esquema de Energia: 4631738d-…  (Desempenho Máximo)" → "Desempenho Máximo";
 * "Power Scheme GUID: 381b4222-…  (Balanced)" → "Balanced". null sem o GUID e os parênteses.
 */
export function planoDaSaida(saida: string): string | null {
  const m = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\s*\((.+)\)\s*$/im.exec(saida);
  const nome = texto(m?.[1]);
  return nome && nome.length <= MAX_TEXTO ? nome : null;
}

export type FabricanteGpu = 'AMD' | 'NVIDIA' | 'Intel';

/** Fabricante da placa de vídeo pelo nome ("AMD Radeon RX 9060 XT 16 GB" → AMD). */
export function fabricanteDaGpu(nome: string): FabricanteGpu | null {
  const n = nome.toLowerCase();
  if (/\b(nvidia|geforce|quadro)\b|\b(rtx|gtx)\s*\d/.test(n)) return 'NVIDIA';
  if (/\b(amd|radeon|ati)\b/.test(n)) return 'AMD';
  if (/\bintel\b|\barc\s+[ab]\d|\b(uhd|iris)\b/.test(n)) return 'Intel';
  return null;
}

/** O pacote de driver de cada fabricante na lista de programas, e como a versão aparece. */
const PACOTES: { fabricante: FabricanteGpu; nome: RegExp; rotulo: string }[] = [
  { fabricante: 'AMD', nome: /^AMD (Radeon )?Software(\s*:\s*Adrenalin Edition)?$/i, rotulo: 'AMD Software' },
  { fabricante: 'NVIDIA', nome: /^NVIDIA Graphics Driver\b/i, rotulo: 'NVIDIA' },
  { fabricante: 'Intel', nome: /^Intel(®|\(R\))? Graphics Driver\b/i, rotulo: 'Intel' },
];

/** Versão de pacote: dígitos e pontos (o resto é descartado). */
function versao(v: unknown): string | null {
  const m = /^\d+(\.\d+)+$/.exec(texto(v));
  return m && m[0].length <= 40 ? m[0] : null;
}

/** "NVIDIA Graphics Driver 566.14" sem `DisplayVersion`: a versão do fim do nome. */
function versaoDoNome(nome: string): string | null {
  return versao(/(\d+(?:\.\d+)+)\s*$/.exec(nome)?.[1]);
}

/** Nome comparável: minúsculas, sem (TM)/(R)/®/™ e sem o " 16 GB" que o perfil põe no fim. */
function nomeComparavel(nome: string): string {
  return nome
    .toLowerCase()
    .replace(/\((tm|r)\)|[®™]/g, ' ')
    .replace(/\s+\d+\s*gb\s*$/, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** O Win32_VideoController da GPU do perfil: pelo nome, senão o primeiro do mesmo fabricante. */
function controladorDaGpu(videos: Objeto[], nomeGpu: string, fabricante: FabricanteGpu | null): Objeto | undefined {
  const alvo = nomeComparavel(nomeGpu);
  const pelo = videos.find((v) => {
    const nome = nomeComparavel(texto(v.Name));
    return nome !== '' && alvo !== '' && (alvo.includes(nome) || nome.includes(alvo));
  });
  if (pelo || !fabricante) return pelo;
  return videos.find((v) => fabricanteDaGpu(texto(v.Name)) === fabricante);
}

/**
 * A versão do driver da placa de vídeo do perfil. Primeiro o pacote do fabricante na lista de
 * programas instalados ("AMD Software" 26.11.2 → "AMD Software 26.11.2"; "NVIDIA Graphics Driver"
 * 566.14 → "NVIDIA 566.14"; "Intel® Graphics Driver" → "Intel 32.0.101.6299"); sem o pacote, o
 * `DriverVersion` do Win32_VideoController dela ("driver 32.0.32029.2010"). Sem GPU no perfil, só
 * quando a lista tem o pacote de um fabricante só. null quando nada serve.
 */
export function driverDoRegistro(programas: unknown, nomeGpu: string | null, videos: unknown = []): string | null {
  const instalados = lista(programas).map((p) => ({ nome: texto(p.DisplayName), versao: p.DisplayVersion }));
  const fabricante = nomeGpu ? fabricanteDaGpu(nomeGpu) : null;
  const achados = PACOTES.flatMap((pacote) => {
    const doPacote = instalados.filter((p) => pacote.nome.test(p.nome));
    const v = doPacote.map((p) => versao(p.versao) ?? versaoDoNome(p.nome)).find((x) => x !== null);
    return v ? [{ fabricante: pacote.fabricante, texto: `${pacote.rotulo} ${v}` }] : [];
  });
  const escolhido = fabricante
    ? achados.find((a) => a.fabricante === fabricante)
    : achados.length === 1
      ? achados[0]
      : undefined;
  if (escolhido) return escolhido.texto;
  if (!nomeGpu) return null;
  const controlador = controladorDaGpu(lista(videos), nomeGpu, fabricante);
  const doWindows = versao(controlador?.DriverVersion);
  return doWindows ? `driver ${doWindows}` : null;
}

/** JSON do PowerShell → condições. Forma estranha vira `null` em cada campo, nunca erro. */
export function condicoesDoWindows(json: unknown, nomeGpu: string | null): CondicoesDoPc {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) return NADA;
  const dado = json as Objeto;
  return {
    planoEnergia: typeof dado.plano === 'string' ? planoDaSaida(dado.plano) : null,
    driverGpu: driverDoRegistro(dado.programas, nomeGpu, dado.videos),
  };
}

/** Roda o PowerShell e devolve o plano e o driver (null no que falhar). Nunca lança. */
export function lerCondicoesDoPc(nomeGpu: string | null): Promise<CondicoesDoPc> {
  return new Promise((resolver) => {
    try {
      execFile(
        caminhoDoPowershell(),
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT_CONDICOES],
        // Pasta atual fora da do app (nada de lá é procurado nem carregado pelo PowerShell).
        { timeout: TEMPO_LIMITE_CONDICOES_MS, windowsHide: true, maxBuffer: 1024 * 1024, encoding: 'utf8', cwd: os.tmpdir() },
        (erro, saida) => {
          if (erro) {
            resolver(NADA);
            return;
          }
          try {
            // O trim também tira o BOM do começo (U+FEFF conta como espaço).
            resolver(condicoesDoWindows(JSON.parse(saida.trim()), nomeGpu));
          } catch {
            resolver(NADA);
          }
        },
      );
    } catch {
      resolver(NADA);
    }
  });
}
