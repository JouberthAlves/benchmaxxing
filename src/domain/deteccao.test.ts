/**
 * v1.2.0: detecção de PCs AM5 e Intel. Os nomes são os que o Windows devolve (Win32_Processor.Name,
 * Win32_VideoController.Name e Win32_BaseBoard.Product), no formato de cada geração; nenhum foi lido
 * num PC AM5 ou LGA1851 de verdade (o PC de casa é AM4).
 */
import { describe, expect, it } from 'vitest';
import { acharCpu, acharIgpu, cpuPorId, cpusDaBase } from './base';
import { chipsetDaPlaca } from './nota';
import {
  comPecaDaBase,
  ddrDaPlataforma,
  ddrDoSoquete,
  detalheRam,
  dicaDoDdr,
  specsComBase,
  textosDaRam,
  type PecasTrocaveis,
} from './pecas';
import type { SpecsPerfil, TipoDdr } from './tipos';

describe('processadores AM5 e Intel lidos do Windows casam com a base', () => {
  const casos: [string, string][] = [
    ['AMD Ryzen 5 7500F 6-Core Processor', 'amd-ryzen-5-7500f'],
    ['AMD Ryzen 5 7600 6-Core Processor', 'amd-ryzen-5-7600'],
    ['AMD Ryzen 5 7600X 6-Core Processor', 'amd-ryzen-5-7600x'],
    ['AMD Ryzen 7 7700 8-Core Processor', 'amd-ryzen-7-7700'],
    ['AMD Ryzen 7 7700X 8-Core Processor', 'amd-ryzen-7-7700x'],
    ['AMD Ryzen 7 7800X3D 8-Core Processor', 'amd-ryzen-7-7800x3d'],
    ['AMD Ryzen 9 7900X 12-Core Processor', 'amd-ryzen-9-7900x'],
    ['AMD Ryzen 9 7950X3D 16-Core Processor', 'amd-ryzen-9-7950x3d'],
    ['AMD Ryzen 5 8400F 6-Core Processor', 'amd-ryzen-5-8400f'],
    ['AMD Ryzen 5 8500G w/ Radeon 740M Graphics', 'amd-ryzen-5-8500g'],
    ['AMD Ryzen 5 8600G w/ Radeon 760M Graphics', 'amd-ryzen-5-8600g'],
    ['AMD Ryzen 7 8700G w/ Radeon 780M Graphics', 'amd-ryzen-7-8700g'],
    ['AMD Ryzen 5 9600X 6-Core Processor', 'amd-ryzen-5-9600x'],
    ['AMD Ryzen 7 9700X 8-Core Processor', 'amd-ryzen-7-9700x'],
    ['AMD Ryzen 7 9800X3D 8-Core Processor', 'amd-ryzen-7-9800x3d'],
    ['AMD Ryzen 9 9950X 16-Core Processor', 'amd-ryzen-9-9950x'],
    ['AMD Ryzen 9 9950X3D 16-Core Processor', 'topo-amd-ryzen-9-9950x3d'],
    ['Intel(R) Core(TM) Ultra 5 225', 'intel-core-ultra-5-225'],
    ['Intel(R) Core(TM) Ultra 5 225F', 'intel-core-ultra-5-225f'],
    ['Intel(R) Core(TM) Ultra 5 245K', 'intel-core-ultra-5-245k'],
    ['Intel(R) Core(TM) Ultra 5 245KF', 'intel-core-ultra-5-245kf'],
    ['Intel(R) Core(TM) Ultra 7 265K', 'intel-core-ultra-7-265k'],
    ['Intel(R) Core(TM) Ultra 7 265KF', 'intel-core-ultra-7-265kf'],
    ['Intel(R) Core(TM) Ultra 9 285K', 'intel-core-ultra-9-285k'],
    ['12th Gen Intel(R) Core(TM) i5-12400F', 'intel-core-i5-12400f'],
    ['13th Gen Intel(R) Core(TM) i7-13700K', 'intel-core-i7-13700k'],
    ['Intel(R) Core(TM) i7-14700K', 'intel-core-i7-14700k'],
    ['Intel(R) Core(TM) i5-10400F CPU @ 2.90GHz', 'intel-core-i5-10400f'],
  ];
  it.each(casos)('%s → %s', (nome, id) => {
    expect(acharCpu(nome)?.id).toBe(id);
  });
});

describe('vídeo integrado AM5 e Intel pelo processador lido', () => {
  const casos: [string, string | null][] = [
    ['AMD Ryzen 7 7800X3D 8-Core Processor', 'radeon-graphics-ryzen-7-7800x3d'],
    ['AMD Ryzen 7 9700X 8-Core Processor', 'radeon-graphics-ryzen-7-9700x'],
    ['AMD Ryzen 7 8700G w/ Radeon 780M Graphics', 'radeon-780m-ryzen-7-8700g'],
    ['AMD Ryzen 5 8600G w/ Radeon 760M Graphics', 'radeon-760m-ryzen-5-8600g'],
    ['Intel(R) Core(TM) Ultra 9 285K', 'intel-graphics-core-ultra-9-285k'],
    ['Intel(R) Core(TM) i7-14700K', 'intel-uhd-graphics-770-core-i7-14700k'],
    // Sem vídeo integrado: o F e o KF.
    ['AMD Ryzen 5 7500F 6-Core Processor', null],
    ['Intel(R) Core(TM) Ultra 7 265KF', null],
  ];
  it.each(casos)('%s → %s', (cpu, id) => {
    expect(acharIgpu(cpu)?.id ?? null).toBe(id);
  });
});

describe('chipset pelo nome da placa (AM5, LGA1851 e LGA1700)', () => {
  const casos: [string, string][] = [
    ['ROG STRIX B650-A GAMING WIFI', 'B650'],
    ['TUF GAMING X670E-PLUS WIFI', 'X670E'],
    ['ROG CROSSHAIR X870E HERO', 'X870E'],
    ['MAG X870 TOMAHAWK WIFI (MS-7E51)', 'X870'],
    ['PRO A620M-E (MS-7E28)', 'A620'],
    ['B850 AORUS ELITE WIFI7', 'B850'],
    ['B650M Pro RS', 'B650'],
    ['ROG STRIX Z890-E GAMING WIFI', 'Z890'],
    ['PRO Z890-A WIFI (MS-7E32)', 'Z890'],
    ['PRIME B860M-A WIFI', 'B860'],
    ['B860M-X', 'B860'],
    ['PRO H810M-B (MS-7E40)', 'H810'],
    ['PRIME Z790-P WIFI', 'Z790'],
    ['PRO B760M-A WIFI (MS-7D99)', 'B760'],
    ['B660M DS3H DDR4', 'B660'],
    ['H610M-HVS', 'H610'],
  ];
  it.each(casos)('%s → %s', (nome, chipset) => {
    expect(chipsetDaPlaca({ tipo: 'placa', nome, detalhes: {} })).toBe(chipset);
  });
});

describe('ddrDoSoquete e ddrDaPlataforma', () => {
  it('AM5, LGA1851 e sTR5 só usam DDR5; AM4 e LGA1200, só DDR4; LGA1700 e LGA1151 aceitam os dois (null)', () => {
    const esperado: [string, TipoDdr | null][] = [
      ['AM5', 'DDR5'],
      ['LGA1851', 'DDR5'],
      ['sTR5', 'DDR5'],
      ['AM4', 'DDR4'],
      ['LGA1200', 'DDR4'],
      ['LGA2066', 'DDR4'],
      ['LGA2011-v3', 'DDR4'],
      ['LGA1700', null],
      ['LGA1151', null],
      ['LGA1151 v2', null],
      ['FCBGA1440', null],
      ['', null],
    ];
    for (const [soquete, ddr] of esperado) expect(ddrDoSoquete(soquete)).toBe(ddr);
  });

  it('todo soquete da base tem uma resposta pensada (soquete novo na base aparece aqui)', () => {
    const conhecidos = new Set(['AM5', 'LGA1851', 'sTR5', 'AM4', 'LGA1200', 'LGA2066', 'LGA2011-v3', 'LGA1700', 'LGA1151', 'LGA1151 v2', '']);
    const novos = [...new Set(cpusDaBase().map((c) => c.soquete))].filter((s) => !conhecidos.has(s) && !s.startsWith('FCBGA'));
    expect(novos).toEqual([]);
  });

  it('pelo baseId ou pelo nome lido; fora da base, null', () => {
    expect(ddrDaPlataforma({ nome: 'qualquer', baseId: 'amd-ryzen-7-7800x3d' })).toBe('DDR5');
    expect(ddrDaPlataforma({ nome: 'Intel(R) Core(TM) Ultra 7 265K' })).toBe('DDR5');
    expect(ddrDaPlataforma({ nome: 'AMD Ryzen 7 5700X 8-Core Processor' })).toBe('DDR4');
    expect(ddrDaPlataforma({ nome: '12th Gen Intel(R) Core(TM) i5-12400F' })).toBeNull();
    expect(ddrDaPlataforma({ nome: 'Processador desconhecido' })).toBeNull();
    expect(ddrDaPlataforma(null)).toBeNull();
  });
});

describe('specsComBase num PC AM5 e num Intel (v1.2.0)', () => {
  function lidas(cpu: string, ddr: TipoDdr, gpu = 'NVIDIA GeForce RTX 4070 SUPER 12 GB'): SpecsPerfil {
    return {
      cpu: { tipo: 'cpu', nome: cpu, detalhes: {} },
      gpu: { tipo: 'gpu', nome: gpu, detalhes: {} },
      placa: { tipo: 'placa', nome: 'ASUS ROG STRIX B650-A GAMING WIFI', detalhes: {} },
      fonte: null,
      ram: { gb: 32, mhz: 6000, modulos: 2, ddr },
      armazenamento: [],
    };
  }

  it('AM5 com DDR5 lido: CPU, placa e memória ficam certos', () => {
    const s = specsComBase(lidas('AMD Ryzen 7 7800X3D 8-Core Processor', 'DDR5'));
    expect(s.cpu.baseId).toBe('amd-ryzen-7-7800x3d');
    expect(s.placa?.detalhes.chipset).toBe('B650');
    expect(s.ram).toEqual({ gb: 32, mhz: 6000, modulos: 2, ddr: 'DDR5' });
  });

  it('num AM5 e num LGA1851, o tipo que o Windows não soube (a leitura grava DDR4) vira DDR5; num LGA1700 não dá pra saber', () => {
    expect(specsComBase(lidas('AMD Ryzen 7 7800X3D 8-Core Processor', 'DDR4')).ram.ddr).toBe('DDR5');
    expect(specsComBase(lidas('Intel(R) Core(TM) Ultra 9 285K', 'DDR4')).ram.ddr).toBe('DDR5');
  });

  it('AM4 fica DDR4; LGA1700 fica com o que foi lido; processador fora da base não mexe', () => {
    expect(specsComBase(lidas('AMD Ryzen 7 5700X 8-Core Processor', 'DDR5')).ram.ddr).toBe('DDR4');
    expect(specsComBase(lidas('12th Gen Intel(R) Core(TM) i5-12400F', 'DDR4')).ram.ddr).toBe('DDR4');
    expect(specsComBase(lidas('12th Gen Intel(R) Core(TM) i5-12400F', 'DDR5')).ram.ddr).toBe('DDR5');
    const fora = lidas('Processador desconhecido', 'DDR4');
    expect(specsComBase(fora).ram).toBe(fora.ram);
  });

  it('PC AM5 e Core Ultra só com o vídeo integrado: a iGPU vem do processador', () => {
    const am5 = specsComBase(lidas('AMD Ryzen 7 9700X 8-Core Processor', 'DDR5', 'AMD Radeon(TM) Graphics'));
    expect(am5.gpu.baseId).toBe('radeon-graphics-ryzen-7-9700x');
    const intel = specsComBase(lidas('Intel(R) Core(TM) Ultra 5 245K', 'DDR5', 'Intel(R) Graphics'));
    expect(intel.gpu.baseId).toBe('intel-graphics-core-ultra-5-245k');
  });
});

describe('memória no Meu PC e na boas-vindas (v1.2.0)', () => {
  it('campos vazios começam no tipo do processador; sem ele, DDR4; memória salva mantém o tipo dela', () => {
    expect(textosDaRam(null, 'DDR5').ddr).toBe('DDR5');
    expect(textosDaRam(null).ddr).toBe('DDR4');
    expect(textosDaRam({ gb: 32, mhz: 3200, modulos: 2, ddr: 'DDR4' }, 'DDR5').ddr).toBe('DDR4');
  });

  it('dica só quando o tipo escolhido não combina com o processador', () => {
    expect(dicaDoDdr('DDR4', 'DDR5')).toBe('Este processador só usa DDR5.');
    expect(dicaDoDdr('DDR5', 'DDR4')).toBe('Este processador só usa DDR4.');
    expect(dicaDoDdr('DDR5', 'DDR5')).toBeUndefined();
    expect(dicaDoDdr('DDR4', null)).toBeUndefined();
  });

  it('trocar o processador não mexe na memória (a velocidade é da memória antiga); a linha da RAM avisa', () => {
    const ddr4: PecasTrocaveis = {
      cpu: null,
      gpu: null,
      placa: null,
      ram: { gb: 32, mhz: 3200, modulos: 2, ddr: 'DDR4' },
      armazenamento: [],
    };
    const am5 = cpuPorId('amd-ryzen-7-7800x3d');
    if (!am5) throw new Error('peça da base sumiu');
    const trocado = comPecaDaBase(ddr4, 'cpu', am5);
    expect(trocado.ram).toBe(ddr4.ram);
    if (!trocado.ram || !trocado.cpu) throw new Error('troca perdeu a peça');
    expect(detalheRam(trocado.ram, ddrDaPlataforma(trocado.cpu))).toBe(
      'Dual channel · Este processador só usa DDR5: confira a memória.',
    );
  });

  it('detalheRam: aviso só quando o tipo não combina com o processador', () => {
    const ddr5 = { gb: 16, mhz: 6000, modulos: 1, ddr: 'DDR5' as const };
    expect(detalheRam(ddr5, 'DDR5')).toBe('Single channel');
    expect(detalheRam(ddr5, null)).toBe('Single channel');
    expect(detalheRam(ddr5)).toBe('Single channel');
    expect(detalheRam(ddr5, 'DDR4')).toBe('Single channel · Este processador só usa DDR4: confira a memória.');
  });
});
