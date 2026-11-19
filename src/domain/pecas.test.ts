import { describe, expect, it } from 'vitest';
import type { PecaBase } from '../data/exemplo';
import { comPecaDaBase, detalheRam, discoDaBase, lerWatts, nomeFonte, nomeRam, ramDaBase, type PecasTrocaveis } from './pecas';

const ram = (nome: string): PecaBase => ({ tipo: 'ram', nome, detalhe: '', desempenho: 0 });
const disco = (nome: string, detalhe: string): PecaBase => ({ tipo: 'armazenamento', nome, detalhe, desempenho: 0 });

describe('ramDaBase', () => {
  it('lê módulos, GB por módulo e MHz do nome', () => {
    expect(ramDaBase(ram('2×16 GB DDR4 3200 MHz'))).toEqual({ modulos: 2, gb: 32, mhz: 3200, ddr: 'DDR4' });
    expect(ramDaBase(ram('1×8 GB DDR4 2666 MHz'))).toEqual({ modulos: 1, gb: 8, mhz: 2666, ddr: 'DDR4' });
  });

  it('nome fora do padrão cai no padrão 1×8 GB 3200', () => {
    expect(ramDaBase(ram('Memória qualquer'))).toEqual({ modulos: 1, gb: 8, mhz: 3200, ddr: 'DDR4' });
  });
});

describe('discoDaBase', () => {
  it('separa NVMe, SATA e HD e converte TB pra GB', () => {
    expect(discoDaBase(disco('Kingston NV3 1 TB', 'NVMe PCIe 4.0'))).toEqual({
      nome: 'Kingston NV3 1 TB',
      tipo: 'NVMe',
      gb: 1000,
    });
    expect(discoDaBase(disco('Kingston A400 480 GB', 'SATA 3')).tipo).toBe('SATA SSD');
    expect(discoDaBase(disco('Seagate Barracuda 2 TB', 'HD 7200 rpm'))).toMatchObject({ tipo: 'HD', gb: 2000 });
  });
});

describe('comPecaDaBase', () => {
  const vazio: PecasTrocaveis = { cpu: null, gpu: null, placa: null, ram: null, armazenamento: [null, null] };

  it('troca só o disco da chave disco-N', () => {
    const s = comPecaDaBase(vazio, 'disco-1', disco('Kingston NV3 1 TB', 'NVMe PCIe 4.0'));
    expect(s.armazenamento[0]).toBeNull();
    expect(s.armazenamento[1]?.tipo).toBe('NVMe');
  });

  it('troca a RAM convertendo o nome', () => {
    expect(comPecaDaBase(vazio, 'ram', ram('2×8 GB DDR4 3600 MHz')).ram).toMatchObject({ gb: 16, mhz: 3600 });
  });
});

describe('lerWatts', () => {
  it('vazio é "Não sei" (null)', () => {
    expect(lerWatts('  ')).toBeNull();
  });

  it('aceita inteiro de 100 a 2000', () => {
    expect(lerWatts('650')).toBe(650);
    expect(lerWatts('100')).toBe(100);
    expect(lerWatts('2000')).toBe(2000);
  });

  it('recusa fora da faixa e número quebrado', () => {
    for (const t of ['0', '50', '2500', '650,5', 'abc']) expect(lerWatts(t)).toBe('invalido');
  });
});

describe('textos das peças', () => {
  it('nomeRam e detalheRam', () => {
    const r = { modulos: 2, gb: 32, mhz: 3200, ddr: 'DDR4' as const };
    expect(nomeRam(r)).toBe('2×16 GB DDR4 3200 MHz');
    expect(detalheRam(r)).toBe('Dual channel');
    expect(detalheRam({ ...r, modulos: 1 })).toBe('Single channel');
  });

  it('nomeFonte', () => {
    expect(nomeFonte({ watts: 1000, certificacao: '80 Plus Gold' })).toBe('1.000 W · 80 Plus Gold');
    expect(nomeFonte(null)).toBe('Não sei');
  });
});
