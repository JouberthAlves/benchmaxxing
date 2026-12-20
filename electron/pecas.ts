/**
 * Peças do PC lidas do Windows (v0.7.0). O processo principal roda o PowerShell (um comando, não um
 * arquivo de script) e `specsDoWindows` transforma o JSON em `SpecsPerfil`. Nunca lê número de série.
 * Sem `import` de 'electron', pra rodar no Vitest.
 */
import { execFile } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import type { Armazenamento, Peca, SpecsPerfil, TipoArmazenamento, TipoDdr } from '../src/domain/tipos';
import { ehNomeDeIgpu } from '../src/domain/videoIntegrado';

/** Tempo limite do PowerShell (o Get-PhysicalDisk pode demorar com disco dormindo). */
export const TEMPO_LIMITE_MS = 20_000;

/**
 * Só os campos usados, e o BusType/MediaType crus (números) do Get-PhysicalDisk. A VRAM vem do
 * registro (`HardwareInformation.qwMemorySize`), porque o `AdapterRAM` do Win32_VideoController trava
 * em 4 GB. Saída em UTF-8, uma linha de JSON. Cada seção fica no seu `try`: a que falhar (o
 * Get-PhysicalDisk com o serviço de armazenamento desligado, o registro da VRAM) sai vazia e não
 * derruba as outras; o `specsDoWindows` decide se o que sobrou basta (CPU, GPU e RAM).
 */
export const SCRIPT_PECAS = [
  "$ErrorActionPreference = 'Stop'",
  '[Console]::OutputEncoding = [System.Text.Encoding]::UTF8',
  '$cpu = try { @(Get-CimInstance Win32_Processor | ForEach-Object { [pscustomobject]@{ Name = $_.Name; NumberOfCores = $_.NumberOfCores; NumberOfLogicalProcessors = $_.NumberOfLogicalProcessors } }) } catch { @() }',
  '$placa = try { @(Get-CimInstance Win32_BaseBoard | ForEach-Object { [pscustomobject]@{ Manufacturer = $_.Manufacturer; Product = $_.Product } }) } catch { @() }',
  '$ram = try { @(Get-CimInstance Win32_PhysicalMemory | ForEach-Object { [pscustomobject]@{ Capacity = [uint64]$_.Capacity; ConfiguredClockSpeed = $_.ConfiguredClockSpeed; SMBIOSMemoryType = $_.SMBIOSMemoryType } }) } catch { @() }',
  "$discos = try { @(Get-PhysicalDisk | ForEach-Object { [pscustomobject]@{ FriendlyName = $_.FriendlyName; BusType = [int]$_.CimInstanceProperties['BusType'].Value; MediaType = [int]$_.CimInstanceProperties['MediaType'].Value; Size = [uint64]$_.Size } }) } catch { @() }",
  '$gpus = try { @(Get-CimInstance Win32_VideoController | ForEach-Object { [pscustomobject]@{ Name = $_.Name; PNPDeviceID = $_.PNPDeviceID } }) } catch { @() }',
  "$vram = try { @(Get-ItemProperty -Path 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0*' -ErrorAction SilentlyContinue | Where-Object { $null -ne $_.'HardwareInformation.qwMemorySize' } | ForEach-Object { [pscustomobject]@{ DriverDesc = $_.DriverDesc; MemorySize = [uint64]$_.'HardwareInformation.qwMemorySize' } }) } catch { @() }",
  '[pscustomobject]@{ cpu = $cpu; placa = $placa; ram = $ram; discos = $discos; gpus = $gpus; vram = $vram } | ConvertTo-Json -Depth 4 -Compress',
].join('\n');

/**
 * Caminho absoluto do PowerShell do Windows. Só o nome deixaria o Windows procurar primeiro na pasta
 * atual do app (um `powershell.exe` posto ali rodaria no lugar do de verdade).
 */
export function caminhoDoPowershell(raizDoSistema: string | undefined = process.env.SystemRoot): string {
  const raiz = raizDoSistema && path.win32.isAbsolute(raizDoSistema) && !/^[\\/]{2}/.test(raizDoSistema) ? raizDoSistema : 'C:\\Windows';
  return path.win32.join(raiz, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
}

/** Tipo da falha, pro log (sem nome de peça nem caminho). */
export type FalhaPecas = 'powershell-bloqueado' | 'tempo-esgotado' | 'saida-vazia' | 'json-estranho';

export type LeituraPecas =
  | { ok: true; specs: SpecsPerfil; avisos: string[] }
  | { ok: false; falha: FalhaPecas };

const GIB = 1024 ** 3;

type Objeto = Record<string, unknown>;

function lista(v: unknown): Objeto[] {
  const itens = Array.isArray(v) ? v : v === undefined || v === null ? [] : [v];
  return itens.filter((x): x is Objeto => typeof x === 'object' && x !== null && !Array.isArray(x));
}

function texto(v: unknown): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
}

function numero(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function peca(tipo: Peca['tipo'], nome: string, detalhes: Record<string, string> = {}): Peca {
  return { tipo, nome, detalhes };
}

/** Nome curto do fabricante da placa ("Micro-Star International Co., Ltd." → "MSI"). */
function fabricanteCurto(nome: string): string {
  const conhecidos: [RegExp, string][] = [
    [/micro-star/i, 'MSI'],
    [/asustek/i, 'ASUS'],
    [/gigabyte/i, 'Gigabyte'],
    [/asrock/i, 'ASRock'],
  ];
  for (const [padrao, curto] of conhecidos) if (padrao.test(nome)) return curto;
  return nome.replace(/,?\s*(co\.?,?\s*)?(ltd\.?|inc\.?|corporation|corp\.?)\s*$/i, '').trim();
}

const SMBIOS_DDR: Record<number, TipoDdr> = { 26: 'DDR4', 34: 'DDR5' };

/**
 * v0.9.0: o device PCI da placa de vídeo, do PNPDeviceID ("PCI\VEN_10DE&DEV_2504&SUBSYS_…" →
 * "10DE:2504"). Só o fabricante e o modelo: o resto do PNPDeviceID (subsistema, instância) nunca é guardado.
 */
export function deviceIdDoPnp(pnp: string): string | null {
  const m = /VEN_([0-9A-F]{4})&DEV_([0-9A-F]{4})/i.exec(pnp);
  return m?.[1] && m[2] ? `${m[1].toUpperCase()}:${m[2].toUpperCase()}` : null;
}

/**
 * BusType 17 = NVMe; os outros pelo MediaType (3 = HD, 4 = SSD). USB, SD, MMC e discos virtuais ficam
 * de fora. RAID (8, como o NVMe atrás do Intel RST/VMD aparece) também: dali não dá pra saber se é
 * NVMe ou SATA, e a pessoa escolhe o disco no "Escolher".
 */
function tipoDoDisco(busType: number | null, mediaType: number | null): TipoArmazenamento | null {
  if (busType === 7 || busType === 8 || busType === 12 || busType === 13 || busType === 14 || busType === 15) return null;
  if (busType === 17) return 'NVMe';
  if (mediaType === 3) return 'HD';
  return 'SATA SSD';
}

/**
 * JSON do PowerShell → peças do perfil (fonte = null: o PC não sabe os watts). null quando falta o
 * básico (CPU, GPU ou RAM) ou o JSON não tem a forma esperada. `avisos` vai pro log.
 */
export function specsDoWindows(json: unknown): { specs: SpecsPerfil; avisos: string[] } | null {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) return null;
  const dado = json as Objeto;
  const avisos: string[] = [];

  const cpuLida = lista(dado.cpu)[0];
  const nomeCpu = texto(cpuLida?.Name);
  if (!cpuLida || !nomeCpu) return null;
  const nucleos = numero(cpuLida.NumberOfCores);
  const threads = numero(cpuLida.NumberOfLogicalProcessors);
  const cpu = peca(
    'cpu',
    nomeCpu,
    nucleos && threads ? { núcleos: `${nucleos} núcleos, ${threads} threads` } : {},
  );

  // GPU: sem o adaptador básico da Microsoft nem os adaptadores virtuais (Parsec, área de trabalho
  // remota, Sunshine, DisplayLink: o PNPDeviceID deles não é PCI); havendo placa de vídeo, o vídeo
  // integrado sai (v0.9.0); havendo duas, a de mais VRAM. PNPDeviceID vazio (leitura sem o campo)
  // continua aceito.
  const vram = lista(dado.vram);
  const todas = lista(dado.gpus)
    .map((g) => ({ nome: texto(g.Name), pnp: texto(g.PNPDeviceID) }))
    .filter(
      (g) =>
        g.nome !== '' &&
        !/microsoft basic (display|render)/i.test(g.nome) &&
        !/\b(virtual display|remote display)\b/i.test(g.nome) &&
        (g.pnp === '' || /^PCI\\/i.test(g.pnp)),
    )
    .map((g) => {
      const bytes = numero(vram.find((v) => texto(v.DriverDesc) === g.nome)?.MemorySize) ?? 0;
      return { nome: g.nome, deviceId: deviceIdDoPnp(g.pnp), gb: Math.round(bytes / GIB) };
    });
  const dedicadas = todas.filter((g) => !ehNomeDeIgpu(g.nome));
  const gpus = (dedicadas.length > 0 ? dedicadas : todas).sort((a, b) => b.gb - a.gb);
  const gpuLida = gpus[0];
  if (!gpuLida) return null;
  const detalhesGpu: Record<string, string> = {};
  if (gpuLida.gb > 0) detalhesGpu['memória'] = `${gpuLida.gb} GB`;
  if (gpuLida.deviceId) detalhesGpu.deviceId = gpuLida.deviceId;
  const gpu = peca('gpu', gpuLida.gb > 0 ? `${gpuLida.nome} ${gpuLida.gb} GB` : gpuLida.nome, detalhesGpu);

  // RAM: soma dos módulos; MHz = o configurado; DDR pelo SMBIOSMemoryType.
  const modulos = lista(dado.ram).filter((m) => (numero(m.Capacity) ?? 0) > 0);
  if (modulos.length === 0) return null;
  const gb = Math.round(modulos.reduce((s, m) => s + (numero(m.Capacity) ?? 0), 0) / GIB);
  const mhz = modulos.map((m) => numero(m.ConfiguredClockSpeed) ?? 0).find((v) => v > 0) ?? 0;
  const codigo = numero(modulos[0]?.SMBIOSMemoryType);
  let ddr = codigo === null ? undefined : SMBIOS_DDR[codigo];
  if (!ddr) {
    // v1.2.0: num soquete de um tipo só (AM5, LGA1851 = DDR5), o `specsComBase` troca pelo do soquete.
    avisos.push(`pecas: tipo de memória desconhecido (SMBIOSMemoryType ${codigo ?? 'vazio'}); fica DDR4, ou o do soquete do processador`);
    ddr = 'DDR4';
  }

  const placaLida = lista(dado.placa)[0];
  const produto = texto(placaLida?.Product);
  const fabricante = fabricanteCurto(texto(placaLida?.Manufacturer));
  const placa = produto ? peca('placa', fabricante ? `${fabricante} ${produto}` : produto) : null;

  const armazenamento: Armazenamento[] = [];
  for (const d of lista(dado.discos)) {
    const nome = texto(d.FriendlyName);
    const tipo = tipoDoDisco(numero(d.BusType), numero(d.MediaType));
    const bytes = numero(d.Size) ?? 0;
    if (!nome || !tipo || bytes <= 0) continue;
    armazenamento.push({ nome, tipo, gb: Math.round(bytes / 1e9) });
  }

  return {
    specs: { cpu, gpu, placa, fonte: null, ram: { gb, mhz, modulos: modulos.length, ddr }, armazenamento },
    avisos,
  };
}

/** Roda o PowerShell e devolve as peças, ou o tipo da falha. Nunca lança. */
export function lerPecasDoPc(): Promise<LeituraPecas> {
  return new Promise((resolver) => {
    execFile(
      caminhoDoPowershell(),
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', SCRIPT_PECAS],
      // Pasta atual fora da do app (nada de lá é procurado nem carregado pelo PowerShell).
      { timeout: TEMPO_LIMITE_MS, windowsHide: true, maxBuffer: 1024 * 1024, encoding: 'utf8', cwd: os.tmpdir() },
      (erro, saida) => {
        if (erro) {
          const tempo = (erro as { killed?: boolean }).killed === true || (erro as { signal?: unknown }).signal != null;
          resolver({ ok: false, falha: tempo ? 'tempo-esgotado' : 'powershell-bloqueado' });
          return;
        }
        const limpa = saida.replace(/^\uFEFF/, '').trim();
        if (!limpa) {
          resolver({ ok: false, falha: 'saida-vazia' });
          return;
        }
        try {
          const lido = specsDoWindows(JSON.parse(limpa));
          resolver(lido ? { ok: true, ...lido } : { ok: false, falha: 'json-estranho' });
        } catch {
          resolver({ ok: false, falha: 'json-estranho' });
        }
      },
    );
  });
}
