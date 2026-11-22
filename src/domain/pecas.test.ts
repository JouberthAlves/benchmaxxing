import { describe, expect, it } from 'vitest';
import { basePecas, type PecaBase } from '../data/exemplo';
import {
  casarComBase,
  comPecaDaBase,
  detalheRam,
  discoDaBase,
  foraDaBase,
  lerWatts,
  nomeFonte,
  nomeRam,
  palavrasDoNome,
  ramDaBase,
  specsComBase,
  type PecasTrocaveis,
} from './pecas';
import type { SpecsPerfil } from './tipos';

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

describe('casar o nome lido do Windows com a base (v0.7.0)', () => {
  it('tira marca, "Processor", "-Core", "(R)", "(TM)" e "Graphics"', () => {
    expect(palavrasDoNome('AMD Ryzen 7 5700X 8-Core Processor   ')).toEqual(['ryzen', '7', '5700x', '8']);
    expect(palavrasDoNome('12th Gen Intel(R) Core(TM) i5-12400F')).toEqual(['12th', 'gen', 'core', 'i5-12400f']);
    expect(palavrasDoNome('AMD Radeon(TM) Graphics')).toEqual(['radeon']);
  });

  it('acha a peça da base cujas palavras estão todas no nome lido', () => {
    expect(casarComBase('AMD Ryzen 7 5700X 8-Core Processor', 'cpu', basePecas)?.nome).toBe('Ryzen 7 5700X');
    expect(casarComBase('12th Gen Intel(R) Core(TM) i5-12400F', 'cpu', basePecas)?.nome).toBe('Core i5-12400F');
    expect(casarComBase('AMD Radeon RX 9060 XT 16 GB', 'gpu', basePecas)?.nome).toBe('RX 9060 XT 16 GB');
    expect(casarComBase('MSI B550M-A PRO (MS-7C96)', 'placa', basePecas)?.nome).toBe('B550M-A PRO');
  });

  it('prefere a mais específica e não confunde modelo parecido', () => {
    expect(casarComBase('AMD Ryzen 7 5700X3D 8-Core Processor', 'cpu', basePecas)?.nome).toBe('Ryzen 7 5700X3D');
    expect(casarComBase('AMD Ryzen 5 5600X 6-Core Processor', 'cpu', basePecas)?.nome).toBe('Ryzen 5 5600X');
    expect(casarComBase('NVIDIA GeForce RTX 4060 Ti 8 GB', 'gpu', basePecas)?.nome).toBe('GeForce RTX 4060 Ti 8 GB');
    expect(casarComBase('NVIDIA GeForce RTX 4060 8 GB', 'gpu', basePecas)?.nome).toBe('GeForce RTX 4060 8 GB');
  });

  it('variante com sufixo de linha em palavra separada (XT, Ti, SUPER) não cai no modelo base', () => {
    expect(casarComBase('AMD Radeon RX 6600 XT 8 GB', 'gpu', basePecas)).toBeNull();
    expect(casarComBase('NVIDIA GeForce RTX 4070 SUPER 12 GB', 'gpu', basePecas)).toBeNull();
    expect(casarComBase('NVIDIA GeForce RTX 4070 Ti 12 GB', 'gpu', basePecas)).toBeNull();
    expect(casarComBase('AMD Radeon RX 7800 XTX 16 GB', 'gpu', basePecas)).toBeNull();
  });

  it('sem par fica null (e a peça aparece como "fora da base")', () => {
    expect(casarComBase('AMD Radeon RX 9060 XT', 'gpu', basePecas)).toBeNull();
    expect(casarComBase('KINGSTON SNV3S1000G', 'armazenamento', basePecas)).toBeNull();
    expect(casarComBase('Ryzen 7 5700X', 'gpu', basePecas)).toBeNull();
    expect(foraDaBase('KINGSTON SNV3S1000G', 'armazenamento', basePecas)).toBe(true);
    expect(foraDaBase('Ryzen 7 5700X', 'cpu', basePecas)).toBe(false);
  });

  it('specsComBase troca pelos nomes da base o que casa e mantém o resto como lido', () => {
    const lidas: SpecsPerfil = {
      cpu: { tipo: 'cpu', nome: 'AMD Ryzen 7 5700X 8-Core Processor', detalhes: { núcleos: '8 núcleos, 16 threads' } },
      gpu: { tipo: 'gpu', nome: 'AMD Radeon RX 9060 XT 16 GB', detalhes: { memória: '16 GB' } },
      placa: { tipo: 'placa', nome: 'Placa Desconhecida X1', detalhes: {} },
      fonte: null,
      ram: { gb: 32, mhz: 3200, modulos: 2, ddr: 'DDR4' },
      armazenamento: [{ nome: 'KINGSTON SNV3S1000G', tipo: 'NVMe', gb: 1000 }],
    };
    const s = specsComBase(lidas, basePecas);
    expect(s.cpu).toEqual({ tipo: 'cpu', nome: 'Ryzen 7 5700X', detalhes: { detalhe: '8 núcleos, 16 threads' } });
    expect(s.gpu.nome).toBe('RX 9060 XT 16 GB');
    expect(s.placa?.nome).toBe('Placa Desconhecida X1');
    expect(s.armazenamento).toEqual(lidas.armazenamento);
    expect(s.ram).toEqual(lidas.ram);
    expect(s.fonte).toBeNull();
  });
});
