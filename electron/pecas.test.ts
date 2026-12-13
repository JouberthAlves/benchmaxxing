import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { perfilExemplo } from '../src/data/exemplo';
import { perfilNosLimites } from '../src/domain/perfil';
import { caminhoDoPowershell, deviceIdDoPnp, SCRIPT_PECAS, specsDoWindows } from './pecas';

/**
 * JSON no formato real que o SCRIPT_PECAS devolve neste PC (Ryzen 7 5700X, RX 9060 XT 16 GB, MSI
 * B550M, 2×16 GB DDR4 3200, Kingston NV3 NVMe e um SSD SATA). Sem número de série: o script nem lê.
 */
function amostra(): Record<string, unknown> {
  const texto = fs.readFileSync(path.join(import.meta.dirname, 'fixtures', 'pecas-windows.json'), 'utf8');
  return JSON.parse(texto) as Record<string, unknown>;
}

describe('specsDoWindows', () => {
  it('lê o PC de casa: CPU, GPU com a VRAM do registro, placa, RAM DDR4 e os dois discos', () => {
    const lido = specsDoWindows(amostra());
    expect(lido?.avisos).toEqual([]);
    expect(lido?.specs).toEqual({
      cpu: { tipo: 'cpu', nome: 'AMD Ryzen 7 5700X 8-Core Processor', detalhes: { núcleos: '8 núcleos, 16 threads' } },
      gpu: { tipo: 'gpu', nome: 'AMD Radeon RX 9060 XT 16 GB', detalhes: { memória: '16 GB', deviceId: '1002:7590' } },
      placa: { tipo: 'placa', nome: 'MSI B550M-A PRO (MS-7C96)', detalhes: {} },
      fonte: null,
      ram: { gb: 32, mhz: 3200, modulos: 2, ddr: 'DDR4' },
      armazenamento: [
        { nome: 'KINGSTON SNV3S1000G', tipo: 'NVMe', gb: 1000 },
        { nome: 'KODAK X120 PRO 512GB', tipo: 'SATA SSD', gb: 512 },
      ],
    });
  });

  it('v0.13.0: o perfil:salvar aceita o que a leitura grava (clock 667 de SMBIOS antigo e 24 pentes)', () => {
    const velho = amostra();
    velho.ram = Array.from({ length: 24 }, () => ({ Capacity: 4294967296, ConfiguredClockSpeed: 667, SMBIOSMemoryType: 24 }));
    const specs = specsDoWindows(velho)?.specs;
    expect(specs?.ram).toMatchObject({ mhz: 667, modulos: 24 });
    expect(specs && perfilNosLimites({ ...perfilExemplo, specs })).toBe(true);
  });

  it('DDR5 pelo SMBIOSMemoryType 34; tipo desconhecido vira DDR4 com aviso pro log', () => {
    const ddr5 = amostra();
    ddr5.ram = [{ Capacity: 17179869184, ConfiguredClockSpeed: 6000, SMBIOSMemoryType: 34 }];
    expect(specsDoWindows(ddr5)?.specs.ram).toEqual({ gb: 16, mhz: 6000, modulos: 1, ddr: 'DDR5' });

    const outro = amostra();
    outro.ram = [{ Capacity: 8589934592, ConfiguredClockSpeed: 2400, SMBIOSMemoryType: 0 }];
    const lido = specsDoWindows(outro);
    expect(lido?.specs.ram.ddr).toBe('DDR4');
    expect(lido?.avisos).toHaveLength(1);
  });

  it('com duas GPUs fica a de mais VRAM; o adaptador básico da Microsoft nunca entra', () => {
    const duas = amostra();
    duas.gpus = [{ Name: 'AMD Radeon(TM) Graphics' }, { Name: 'Microsoft Basic Display Adapter' }, { Name: 'NVIDIA GeForce RTX 4070' }];
    duas.vram = [
      { DriverDesc: 'AMD Radeon(TM) Graphics', MemorySize: 536870912 },
      { DriverDesc: 'NVIDIA GeForce RTX 4070', MemorySize: 12884901888 },
    ];
    expect(specsDoWindows(duas)?.specs.gpu.nome).toBe('NVIDIA GeForce RTX 4070 12 GB');

    const soBasica = amostra();
    soBasica.gpus = [{ Name: 'Microsoft Basic Display Adapter' }];
    expect(specsDoWindows(soBasica)).toBeNull();
  });

  it('v0.9.0: havendo placa de vídeo, a iGPU nunca é escolhida (nem com a placa sem VRAM no registro)', () => {
    const semVram = amostra();
    semVram.gpus = [{ Name: 'AMD Radeon(TM) Graphics' }, { Name: 'NVIDIA GeForce RTX 4070' }];
    semVram.vram = [{ DriverDesc: 'AMD Radeon(TM) Graphics', MemorySize: 536870912 }];
    expect(specsDoWindows(semVram)?.specs.gpu.nome).toBe('NVIDIA GeForce RTX 4070');
  });

  it('v1.0.0: PC Intel: o nome do processador como o Windows dá; o "Intel(R) Graphics" do Core Ultra é vídeo integrado', () => {
    const pc = amostra();
    pc.cpu = [{ Name: 'Intel(R) Core(TM) Ultra 7 265K', NumberOfCores: 20, NumberOfLogicalProcessors: 20 }];
    pc.gpus = [{ Name: 'Intel(R) Graphics' }, { Name: 'NVIDIA GeForce RTX 4070' }];
    pc.vram = [{ DriverDesc: 'Intel(R) Graphics', MemorySize: 2147483648 }];
    const specs = specsDoWindows(pc)?.specs;
    expect(specs?.cpu).toEqual({ tipo: 'cpu', nome: 'Intel(R) Core(TM) Ultra 7 265K', detalhes: { núcleos: '20 núcleos, 20 threads' } });
    expect(specs?.gpu.nome).toBe('NVIDIA GeForce RTX 4070');
    pc.gpus = [{ Name: 'Intel(R) Graphics' }];
    expect(specsDoWindows(pc)?.specs.gpu.nome).toBe('Intel(R) Graphics 2 GB');
  });

  it('adaptador virtual (Parsec, área de trabalho remota) nunca vence o vídeo integrado nem a placa', () => {
    const comIgpu = amostra();
    comIgpu.gpus = [
      { Name: 'AMD Radeon(TM) Graphics', PNPDeviceID: String.raw`PCI\VEN_1002&DEV_1638&SUBSYS_1` },
      { Name: 'Parsec Virtual Display Adapter', PNPDeviceID: String.raw`ROOT\DISPLAY\0000` },
    ];
    comIgpu.vram = [{ DriverDesc: 'AMD Radeon(TM) Graphics', MemorySize: 536870912 }];
    expect(specsDoWindows(comIgpu)?.specs.gpu.nome).toBe('AMD Radeon(TM) Graphics 1 GB');

    const rdp = amostra();
    rdp.gpus = [{ Name: 'Microsoft Remote Display Adapter' }, { Name: 'AMD Radeon(TM) Graphics' }];
    rdp.vram = [{ DriverDesc: 'AMD Radeon(TM) Graphics', MemorySize: 2147483648 }];
    expect(specsDoWindows(rdp)?.specs.gpu.nome).toBe('AMD Radeon(TM) Graphics 2 GB');

    const placaSemVram = amostra();
    placaSemVram.gpus = [
      { Name: 'NVIDIA GeForce RTX 4070', PNPDeviceID: String.raw`PCI\VEN_10DE&DEV_2786&SUBSYS_1` },
      { Name: 'Parsec Virtual Display Adapter', PNPDeviceID: String.raw`ROOT\DISPLAY\0000` },
    ];
    placaSemVram.vram = [];
    expect(specsDoWindows(placaSemVram)?.specs.gpu.nome).toBe('NVIDIA GeForce RTX 4070');
  });

  it('v0.9.0: o device PCI vai pra detalhes.deviceId ("10DE:2504"), sem o resto do PNPDeviceID', () => {
    const comPnp = amostra();
    comPnp.gpus = [
      { Name: 'AMD Radeon RX 9060 XT', PNPDeviceID: String.raw`PCI\VEN_1002&DEV_7590&SUBSYS_E3301DA2&REV_C0\6&2A0C2B5E&0&00000019` },
    ];
    const gpu = specsDoWindows(comPnp)?.specs.gpu;
    expect(gpu?.detalhes).toEqual({ memória: '16 GB', deviceId: '1002:7590' });
    expect(JSON.stringify(gpu)).not.toContain('SUBSYS');
    expect(deviceIdDoPnp(String.raw`PCI\VEN_10de&DEV_2504&SUBSYS_0`)).toBe('10DE:2504');
    expect(deviceIdDoPnp(String.raw`ROOT\BasicDisplay\0000`)).toBeNull();
  });

  it('GPU integrada sozinha (sem VRAM no registro) entra sem o tamanho', () => {
    const integrada = amostra();
    integrada.gpus = [{ Name: 'AMD Radeon(TM) Graphics' }];
    integrada.vram = [];
    expect(specsDoWindows(integrada)?.specs.gpu).toEqual({ tipo: 'gpu', nome: 'AMD Radeon(TM) Graphics', detalhes: {} });
  });

  it('disco SATA (BusType 11) é SSD ou HD pelo MediaType; USB fica de fora', () => {
    const discos = amostra();
    discos.discos = [
      { FriendlyName: 'ST500LM034-2GH17A', BusType: 11, MediaType: 3, Size: 500107862016 },
      { FriendlyName: 'Crucial MX500', BusType: 11, MediaType: 4, Size: 1000204886016 },
      { FriendlyName: 'Pendrive', BusType: 7, MediaType: 0, Size: 32000000000 },
      // NVMe atrás do Intel RST/VMD aparece como RAID (8): sem chute de SATA, fica pro "Escolher".
      { FriendlyName: 'Samsung SSD 990 PRO 2TB', BusType: 8, MediaType: 4, Size: 2000398934016 },
    ];
    expect(specsDoWindows(discos)?.specs.armazenamento).toEqual([
      { nome: 'ST500LM034-2GH17A', tipo: 'HD', gb: 500 },
      { nome: 'Crucial MX500', tipo: 'SATA SSD', gb: 1000 },
    ]);
  });

  it('objeto único no lugar da lista também vale (o ConvertTo-Json às vezes não põe colchete)', () => {
    const unico = amostra();
    unico.cpu = (unico.cpu as unknown[])[0];
    expect(specsDoWindows(unico)?.specs.cpu.nome).toBe('AMD Ryzen 7 5700X 8-Core Processor');
  });

  it('JSON estranho dá null', () => {
    expect(specsDoWindows(null)).toBeNull();
    expect(specsDoWindows('texto')).toBeNull();
    expect(specsDoWindows([])).toBeNull();
    expect(specsDoWindows({})).toBeNull();
    expect(specsDoWindows({ ...amostra(), cpu: [{ Name: 42 }] })).toBeNull();
    expect(specsDoWindows({ ...amostra(), ram: [] })).toBeNull();
    expect(specsDoWindows({ ...amostra(), gpus: 'RX 9060 XT' })).toBeNull();
  });

  it('placa sem fabricante conhecido fica com o nome dele, sem "Co., Ltd."', () => {
    const placa = amostra();
    placa.placa = [{ Manufacturer: 'Biostar Group', Product: 'B550MH' }];
    expect(specsDoWindows(placa)?.specs.placa?.nome).toBe('Biostar Group B550MH');
    placa.placa = [{ Manufacturer: 'Foo Co., Ltd.', Product: 'X1' }];
    expect(specsDoWindows(placa)?.specs.placa?.nome).toBe('Foo X1');
    placa.placa = [];
    expect(specsDoWindows(placa)?.specs.placa).toBeNull();
  });
});

describe('o PowerShell e o script', () => {
  it('caminho absoluto do PowerShell do Windows (nunca só o nome, que acharia um da pasta atual)', () => {
    const padrao = String.raw`C:\Windows\System32\WindowsPowerShell\v1.0\powershell.exe`;
    expect(caminhoDoPowershell(String.raw`C:\Windows`)).toBe(padrao);
    expect(caminhoDoPowershell(String.raw`D:\WINDOWS`)).toBe(String.raw`D:\WINDOWS\System32\WindowsPowerShell\v1.0\powershell.exe`);
    // Sem SystemRoot, relativo ou de rede: o padrão.
    for (const ruim of [undefined, '', 'Windows', String.raw`\\host\share`]) {
      expect(caminhoDoPowershell(ruim)).toBe(padrao);
    }
  });

  it('cada seção do script tem o seu try (uma que falha não derruba as outras) e nada de número de série', () => {
    expect(SCRIPT_PECAS).toContain('PNPDeviceID = $_.PNPDeviceID');
    for (const secao of ['cpu', 'placa', 'ram', 'discos', 'gpus', 'vram']) {
      const linha = SCRIPT_PECAS.split('\n').find((l) => l.startsWith(`$${secao} = `));
      expect(linha?.startsWith(`$${secao} = try { `)).toBe(true);
      expect(linha?.endsWith(' } catch { @() }')).toBe(true);
    }
    expect(SCRIPT_PECAS).not.toMatch(/serial/i);
  });

  it('sem os discos (seção que falhou sai vazia), o resto das peças ainda vale', () => {
    const semDiscos = amostra();
    semDiscos.discos = null;
    const lido = specsDoWindows(semDiscos);
    expect(lido?.specs.cpu.nome).toBe('AMD Ryzen 7 5700X 8-Core Processor');
    expect(lido?.specs.armazenamento).toEqual([]);
    const semVram = amostra();
    semVram.vram = null;
    expect(specsDoWindows(semVram)?.specs.gpu.tipo).toBe('gpu');
  });
});
