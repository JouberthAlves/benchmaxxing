import { describe, expect, it } from 'vitest';
import {
  condicoesDoWindows,
  driverDoRegistro,
  fabricanteDaGpu,
  planoDaSaida,
  SCRIPT_CONDICOES,
  TEMPO_LIMITE_CONDICOES_MS,
} from './condicoes';

/** O JSON que o SCRIPT_CONDICOES devolveu neste PC (Windows em pt-BR, RX 9060 XT) em 2026-12-08. */
const PC_DE_CASA = {
  plano: 'GUID do Esquema de Energia: 4631738d-b7ca-4b81-8d77-188441ca4b11  (Desempenho Máximo)\r\n',
  programas: [
    { DisplayName: 'AMD Software', DisplayVersion: '26.11.2' },
    { DisplayName: 'AMD Ryzen Master SDK', DisplayVersion: '3.0.0.3620' },
    { DisplayName: 'AMD Install Manager', DisplayVersion: '26.20.26316.0352' },
    { DisplayName: 'AMD Chipset Software', DisplayVersion: '8.11.26.148' },
    { DisplayName: 'AMD_Chipset_Drivers', DisplayVersion: '8.11.26.148' },
    { DisplayName: 'AMD PCI Driver', DisplayVersion: '1.0.0.90' },
  ],
  // Um controlador só: o ConvertTo-Json devolve o objeto, sem a lista.
  videos: { Name: 'AMD Radeon RX 9060 XT', DriverVersion: '32.0.32029.2010' },
};

describe('planoDaSaida', () => {
  it('pega o nome entre parênteses como o Windows escreveu (pt-BR e en-US)', () => {
    expect(planoDaSaida(PC_DE_CASA.plano)).toBe('Desempenho Máximo');
    expect(planoDaSaida('Power Scheme GUID: 381b4222-f694-41f0-9685-ff5bb260df2e  (Balanced)')).toBe('Balanced');
    expect(planoDaSaida('Power Scheme GUID: 8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c  (High performance)\r\n')).toBe(
      'High performance',
    );
    expect(planoDaSaida('GUID do Esquema de Energia: 381b4222-f694-41f0-9685-ff5bb260df2e  (Equilibrado)')).toBe(
      'Equilibrado',
    );
  });

  it('nome com parênteses dentro fica inteiro', () => {
    expect(planoDaSaida('Power Scheme GUID: 11111111-2222-3333-4444-555555555555  (Meu plano (jogos))')).toBe(
      'Meu plano (jogos)',
    );
  });

  it('saída sem GUID ou sem nome vira null', () => {
    expect(planoDaSaida('')).toBeNull();
    expect(planoDaSaida('Acesso negado.')).toBeNull();
    expect(planoDaSaida('Power Scheme GUID: 381b4222-f694-41f0-9685-ff5bb260df2e')).toBeNull();
    expect(planoDaSaida(`Power Scheme GUID: 381b4222-f694-41f0-9685-ff5bb260df2e  (${'x'.repeat(200)})`)).toBeNull();
  });
});

describe('fabricanteDaGpu', () => {
  it('reconhece AMD, NVIDIA e Intel pelo nome', () => {
    expect(fabricanteDaGpu('AMD Radeon RX 9060 XT 16 GB')).toBe('AMD');
    expect(fabricanteDaGpu('Radeon RX 6600')).toBe('AMD');
    expect(fabricanteDaGpu('NVIDIA GeForce RTX 3060 12 GB')).toBe('NVIDIA');
    expect(fabricanteDaGpu('GeForce RTX 4070')).toBe('NVIDIA');
    expect(fabricanteDaGpu('Intel(R) Arc(TM) A770 Graphics')).toBe('Intel');
    expect(fabricanteDaGpu('Intel(R) UHD Graphics 730')).toBe('Intel');
    expect(fabricanteDaGpu('Placa qualquer')).toBeNull();
  });
});

describe('driverDoRegistro', () => {
  it('AMD: o "AMD Software" da lista de programas (não o chipset nem o instalador)', () => {
    expect(driverDoRegistro(PC_DE_CASA.programas, 'AMD Radeon RX 9060 XT 16 GB', PC_DE_CASA.videos)).toBe(
      'AMD Software 26.11.2',
    );
  });

  it('NVIDIA: "NVIDIA Graphics Driver" → "NVIDIA 566.14" (sem o driver de áudio nem o PhysX)', () => {
    const programas = [
      { DisplayName: 'NVIDIA HD Audio Driver 1.4.2.6', DisplayVersion: '1.4.2.6' },
      { DisplayName: 'NVIDIA PhysX System Software 9.23.1019', DisplayVersion: '9.23.1019' },
      { DisplayName: 'NVIDIA Graphics Driver 566.14', DisplayVersion: '566.14' },
    ];
    expect(driverDoRegistro(programas, 'NVIDIA GeForce RTX 3060 12 GB')).toBe('NVIDIA 566.14');
    // Sem DisplayVersion: a versão do fim do nome.
    expect(driverDoRegistro([{ DisplayName: 'NVIDIA Graphics Driver 572.16', DisplayVersion: '' }], 'GeForce RTX 4070')).toBe(
      'NVIDIA 572.16',
    );
  });

  it('Intel: "Intel® Graphics Driver" (e o "Intel(R)") → "Intel 32.0.101.xxxx"', () => {
    expect(
      driverDoRegistro([{ DisplayName: 'Intel® Graphics Driver', DisplayVersion: '32.0.101.6299' }], 'Intel(R) Arc(TM) A770 Graphics'),
    ).toBe('Intel 32.0.101.6299');
    expect(
      driverDoRegistro([{ DisplayName: 'Intel(R) Graphics Driver', DisplayVersion: '32.0.101.5768' }], 'Intel(R) UHD Graphics 730'),
    ).toBe('Intel 32.0.101.5768');
  });

  it('escolhe o pacote do fabricante da GPU do perfil quando há mais de um', () => {
    const programas = [
      { DisplayName: 'Intel® Graphics Driver', DisplayVersion: '32.0.101.6299' },
      { DisplayName: 'NVIDIA Graphics Driver 566.14', DisplayVersion: '566.14' },
    ];
    expect(driverDoRegistro(programas, 'NVIDIA GeForce RTX 4060 Laptop GPU')).toBe('NVIDIA 566.14');
    expect(driverDoRegistro(programas, 'Intel(R) Iris(R) Xe Graphics')).toBe('Intel 32.0.101.6299');
  });

  it('sem o pacote: o DriverVersion do Win32_VideoController da GPU do perfil', () => {
    expect(driverDoRegistro([], 'AMD Radeon RX 9060 XT 16 GB', PC_DE_CASA.videos)).toBe('driver 32.0.32029.2010');
    const videos = [
      { Name: 'AMD Radeon(TM) Graphics', DriverVersion: '31.0.21001.45002' },
      { Name: 'NVIDIA GeForce RTX 3060', DriverVersion: '32.0.15.6614' },
    ];
    expect(driverDoRegistro([], 'NVIDIA GeForce RTX 3060 12 GB', videos)).toBe('driver 32.0.15.6614');
    // O nome da base ("GeForce RTX 3060 12 GB") também casa com o do Windows.
    expect(driverDoRegistro([], 'GeForce RTX 3060 12 GB', videos)).toBe('driver 32.0.15.6614');
  });

  it('sem pacote nem controlador que sirva: null', () => {
    expect(driverDoRegistro([], 'NVIDIA GeForce RTX 3060 12 GB', PC_DE_CASA.videos)).toBeNull();
    expect(driverDoRegistro('x', 'AMD Radeon RX 9060 XT', null)).toBeNull();
    expect(driverDoRegistro([{ DisplayName: 'AMD Software', DisplayVersion: 'n/a' }], 'AMD Radeon RX 9060 XT')).toBeNull();
  });

  it('sem GPU no perfil: só quando a lista tem o pacote de um fabricante só', () => {
    expect(driverDoRegistro(PC_DE_CASA.programas, null, PC_DE_CASA.videos)).toBe('AMD Software 26.11.2');
    const dois = [
      { DisplayName: 'AMD Software', DisplayVersion: '26.11.2' },
      { DisplayName: 'NVIDIA Graphics Driver 566.14', DisplayVersion: '566.14' },
    ];
    expect(driverDoRegistro(dois, null)).toBeNull();
    expect(driverDoRegistro([], null, PC_DE_CASA.videos)).toBeNull();
  });
});

describe('condicoesDoWindows', () => {
  it('lê o PC de casa: plano e driver', () => {
    expect(condicoesDoWindows(PC_DE_CASA, 'AMD Radeon RX 9060 XT 16 GB')).toEqual({
      planoEnergia: 'Desempenho Máximo',
      driverGpu: 'AMD Software 26.11.2',
    });
  });

  it('o que falhou vira null, nunca erro', () => {
    expect(condicoesDoWindows({ plano: '', programas: [], videos: [] }, 'AMD Radeon RX 9060 XT')).toEqual({
      planoEnergia: null,
      driverGpu: null,
    });
    expect(condicoesDoWindows(null, null)).toEqual({ planoEnergia: null, driverGpu: null });
    expect(condicoesDoWindows([1, 2], null)).toEqual({ planoEnergia: null, driverGpu: null });
    expect(condicoesDoWindows({ plano: 3 }, 'AMD Radeon RX 9060 XT')).toEqual({ planoEnergia: null, driverGpu: null });
  });
});

describe('SCRIPT_CONDICOES', () => {
  it('powercfg pelo caminho absoluto, só leitura do registro (HKLM 64 e 32 bits) e tempo limite de 10 s', () => {
    expect(SCRIPT_CONDICOES).toContain("Join-Path $env:SystemRoot 'System32\\powercfg.exe'");
    expect(SCRIPT_CONDICOES).toContain('/getactivescheme');
    expect(SCRIPT_CONDICOES).toContain('HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*');
    expect(SCRIPT_CONDICOES).toContain('HKLM:\\SOFTWARE\\WOW6432Node\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\*');
    expect(SCRIPT_CONDICOES).not.toMatch(/Set-|Remove-|New-Item|RunAs/i);
    expect(TEMPO_LIMITE_CONDICOES_MS).toBe(10_000);
  });
});
