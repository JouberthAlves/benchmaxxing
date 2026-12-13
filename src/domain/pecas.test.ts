import { describe, expect, it } from 'vitest';
import { cpuPorId, cpusDaBase, discoPorId, discosDaBase, gpuPorId, gpusDaBase, igpuPorId, metricaPrincipal } from './base';
import {
  comPecaDaBase,
  detalheDaPecaBase,
  detalhePeca,
  detalheRam,
  discoDeBase,
  lerRam,
  lerWatts,
  nomeFonte,
  nomeRam,
  palavrasDoNome,
  pecaDeBase,
  pecasSimilares,
  placaDigitada,
  placaRelida,
  comBaseIdPeloNome,
  perfilComBaseId,
  semBaseId,
  specsComBase,
  textosDaRam,
  type PecasTrocaveis,
} from './pecas';
import type { SpecsPerfil } from './tipos';

describe('lerRam (memória digitada, v0.9.0)', () => {
  it('total, velocidade, pentes e tipo viram a RAM do perfil (DDR5 também)', () => {
    expect(lerRam({ gb: '32', mts: '3200', pentes: '2', ddr: 'DDR4' })).toEqual({
      ram: { gb: 32, mhz: 3200, modulos: 2, ddr: 'DDR4' },
    });
    expect(lerRam({ gb: '64', mts: '6000', pentes: '2', ddr: 'DDR5' })).toEqual({
      ram: { gb: 64, mhz: 6000, modulos: 2, ddr: 'DDR5' },
    });
  });

  it('campo vazio, quebrado ou fora do limite dá erro naquele campo (nada é gravado)', () => {
    const r = lerRam({ gb: '', mts: '3200,5', pentes: '0', ddr: 'DDR4' });
    expect('erros' in r).toBe(true);
    if ('erros' in r) {
      expect(Object.keys(r.erros).sort()).toEqual(['gb', 'mts', 'pentes']);
      expect(r.erros.pentes).toBe('Use de 1 a 16 pentes.');
    }
  });

  it('textosDaRam preenche com a memória atual, ou vazio com 2 pentes e DDR4', () => {
    expect(textosDaRam({ gb: 16, mhz: 3600, modulos: 2, ddr: 'DDR4' })).toEqual({ gb: '16', mts: '3600', pentes: '2', ddr: 'DDR4' });
    expect(textosDaRam(null)).toEqual({ gb: '', mts: '', pentes: '2', ddr: 'DDR4' });
  });
});

describe('placaDigitada (placa-mãe pelo chipset, v0.9.0)', () => {
  it('o chipset escolhido vence; sem escolha, vale o do nome', () => {
    expect(placaDigitada('B550M-A PRO', null)).toEqual({ tipo: 'placa', nome: 'B550M-A PRO', detalhes: { chipset: 'B550' } });
    expect(placaDigitada('Placa qualquer', 'X570')).toEqual({ tipo: 'placa', nome: 'Placa qualquer', detalhes: { chipset: 'X570' } });
  });

  it('sem modelo: "Placa-mãe B550"; sem nada: sem chipset (a nota pede pra escolher)', () => {
    expect(placaDigitada('  ', 'B550').nome).toBe('Placa-mãe B550');
    expect(placaDigitada('Placa qualquer', null).detalhes).toEqual({});
  });
});

describe('placaRelida ("Ler do PC de novo")', () => {
  const oem = { tipo: 'placa' as const, nome: 'Dell 0K240Y', detalhes: {} };
  const escolhida = { ...oem, detalhes: { chipset: 'B550' } };

  it('a mesma placa sem chipset no nome mantém o chipset escolhido', () => {
    expect(placaRelida(oem, escolhida)).toEqual(escolhida);
  });

  it('outra placa, ou o nome lido já diz o chipset: vale a lida; sem leitura, fica a atual', () => {
    const outra = { tipo: 'placa' as const, nome: 'HP 8A2B', detalhes: {} };
    expect(placaRelida(outra, escolhida)).toEqual(outra);
    const comChipset = { tipo: 'placa' as const, nome: 'Dell 0K240Y', detalhes: { chipset: 'X570' } };
    const lidaB450 = { tipo: 'placa' as const, nome: 'MSI B450 TOMAHAWK', detalhes: {} };
    expect(placaRelida(lidaB450, { ...lidaB450, detalhes: { chipset: 'X570' } })).toEqual(lidaB450);
    expect(placaRelida(null, comChipset)).toBe(comChipset);
  });
});

describe('busca na base real (Meu PC)', () => {
  it('detalheDaPecaBase: núcleos e soquete, VRAM, vídeo integrado, tipo do disco', () => {
    const cpu = cpuPorId('amd-ryzen-7-5700x');
    const gpu = gpuPorId('amd-radeon-rx-9060-xt-16gb');
    const igpu = igpuPorId('radeon-vega-7-ryzen-5-5600g');
    const disco = discoPorId('kingston-nv3-1tb');
    if (!cpu || !gpu || !igpu || !disco) throw new Error('peça da base sumiu');
    expect(detalheDaPecaBase(cpu)).toBe('8 núcleos, 16 threads · AM4');
    expect(detalheDaPecaBase(gpu)).toBe('16 GB');
    expect(detalheDaPecaBase(igpu)).toBe('Vídeo integrado do Ryzen 5 5600G');
    expect(detalheDaPecaBase(disco)).toBe('NVMe');
  });

  it('similares: as 3 de métrica principal mais perto da atual (CPU pelo multi), sem a atual', () => {
    const cpus = cpusDaBase();
    const atual = cpuPorId('amd-ryzen-7-5700x');
    const ref = atual ? metricaPrincipal(atual) : null;
    if (ref === null) throw new Error('o 5700X precisa do multi');
    const achadas = pecasSimilares(cpus, 'amd-ryzen-7-5700x');
    expect(achadas).toHaveLength(3);
    expect(achadas.some((p) => p.id === 'amd-ryzen-7-5700x')).toBe(false);
    const distancias = achadas.map((p) => Math.abs((metricaPrincipal(p) ?? 0) - ref));
    expect([...distancias].sort((a, b) => a - b)).toEqual(distancias);
    // Ninguém de fora da lista está mais perto que a última escolhida.
    const pior = distancias[distancias.length - 1] ?? 0;
    const maisPerto = cpus.filter(
      (p) => p.id !== 'amd-ryzen-7-5700x' && !achadas.includes(p) && metricaPrincipal(p) !== null,
    );
    for (const p of maisPerto) expect(Math.abs((metricaPrincipal(p) ?? 0) - ref)).toBeGreaterThanOrEqual(pior);
  });

  it('similares de peça fora da base: perto do valor medido (GPU pelo FurMark, disco pelo 4K); sem medida, nenhum', () => {
    const gpus = pecasSimilares(gpusDaBase(), undefined, 30000);
    expect(gpus).toHaveLength(3);
    expect(gpus.map((p) => p.id)).toContain('geforce-rtx-5090');
    const discos = pecasSimilares(discosDaBase(), 'nao-existe', 80);
    expect(discos).toHaveLength(3);
    for (const d of discos) expect(Math.abs((metricaPrincipal(d) ?? 0) - 80)).toBeLessThan(15);
    expect(pecasSimilares(gpusDaBase(), undefined)).toEqual([]);
    expect(pecasSimilares(discosDaBase(), 'nao-existe', 0)).toEqual([]);
    expect(pecasSimilares([], undefined, 100)).toEqual([]);
  });
});

describe('comPecaDaBase', () => {
  const vazio: PecasTrocaveis = { cpu: null, gpu: null, placa: null, ram: null, armazenamento: [null, null] };

  it('troca só o disco da chave disco-N, com o baseId', () => {
    const disco = discoPorId('kingston-nv3-1tb');
    if (!disco) throw new Error('peça da base sumiu');
    const s = comPecaDaBase(vazio, 'disco-1', disco);
    expect(s.armazenamento[0]).toBeNull();
    expect(s.armazenamento[1]).toMatchObject({ tipo: 'NVMe', baseId: 'kingston-nv3-1tb' });
  });

  it('não troca peça de outro tipo (CPU na chave da GPU, disco na da CPU)', () => {
    const cpu = cpuPorId('amd-ryzen-7-5700x');
    const disco = discoPorId('kingston-nv3-1tb');
    if (!cpu || !disco) throw new Error('peça da base sumiu');
    expect(comPecaDaBase(vazio, 'gpu', cpu)).toBe(vazio);
    expect(comPecaDaBase(vazio, 'cpu', disco)).toBe(vazio);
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

describe('palavrasDoNome (usado pelo Cyberpunk)', () => {
  it('tira marca, "Processor", "-Core", "(R)", "(TM)" e "Graphics"', () => {
    expect(palavrasDoNome('AMD Ryzen 7 5700X 8-Core Processor   ')).toEqual(['ryzen', '7', '5700x', '8']);
    expect(palavrasDoNome('12th Gen Intel(R) Core(TM) i5-12400F')).toEqual(['12th', 'gen', 'core', 'i5-12400f']);
    expect(palavrasDoNome('AMD Radeon(TM) Graphics')).toEqual(['radeon']);
  });
});

describe('peças da base real (v0.9.0)', () => {
  it('pecaDeBase e discoDeBase levam o baseId e o detalhe', () => {
    const cpu = cpuPorId('amd-ryzen-7-5700x');
    const gpu = gpuPorId('amd-radeon-rx-9060-xt-16gb');
    const igpu = igpuPorId('radeon-vega-7-ryzen-5-5600g');
    const disco = discoPorId('kingston-nv3-1tb');
    if (!cpu || !gpu || !igpu || !disco) throw new Error('peça da base sumiu');
    expect(pecaDeBase(cpu)).toEqual({
      tipo: 'cpu',
      nome: 'Ryzen 7 5700X',
      detalhes: { núcleos: '8 núcleos, 16 threads' },
      baseId: 'amd-ryzen-7-5700x',
    });
    expect(pecaDeBase(gpu)).toEqual({
      tipo: 'gpu',
      nome: 'Radeon RX 9060 XT 16 GB',
      detalhes: { memória: '16 GB' },
      baseId: 'amd-radeon-rx-9060-xt-16gb',
    });
    expect(pecaDeBase(igpu).baseId).toBe('radeon-vega-7-ryzen-5-5600g');
    expect(discoDeBase(disco)).toEqual({ nome: 'Kingston NV3 1 TB', tipo: 'NVMe', gb: 1000, baseId: 'kingston-nv3-1tb' });
  });

  it('comPecaDaBase aceita a peça da base real (CPU, GPU, disco)', () => {
    const vazio: PecasTrocaveis = { cpu: null, gpu: null, placa: null, ram: null, armazenamento: [null, null] };
    const cpu = cpuPorId('amd-ryzen-7-5700x3d');
    const disco = discoPorId('wd-sn770-1tb');
    if (!cpu || !disco) throw new Error('peça da base sumiu');
    expect(comPecaDaBase(vazio, 'cpu', cpu).cpu?.baseId).toBe('amd-ryzen-7-5700x3d');
    expect(comPecaDaBase(vazio, 'disco-1', disco).armazenamento[1]?.baseId).toBe('wd-sn770-1tb');
    expect(comPecaDaBase(vazio, 'ram', cpu)).toBe(vazio);
  });

  it('detalhePeca não mostra o device PCI', () => {
    expect(detalhePeca({ tipo: 'gpu', nome: 'x', detalhes: { memória: '16 GB', deviceId: '1002:7590' } })).toBe('16 GB');
  });

  it('semBaseId: "fora da base" é a falta do baseId, não o nome', () => {
    expect(semBaseId({ baseId: 'amd-ryzen-7-5700x' })).toBe(false);
    expect(semBaseId({})).toBe(true);
    expect(semBaseId(null)).toBe(true);
  });
});

describe('specsComBase (peças lidas do PC × base real)', () => {
  const lidas: SpecsPerfil = {
    cpu: { tipo: 'cpu', nome: 'AMD Ryzen 7 5700X 8-Core Processor', detalhes: { núcleos: '8 núcleos, 16 threads' } },
    gpu: { tipo: 'gpu', nome: 'AMD Radeon RX 9060 XT 16 GB', detalhes: { memória: '16 GB', deviceId: '1002:7590' } },
    placa: { tipo: 'placa', nome: 'MSI B550M-A PRO (MS-7C96)', detalhes: {} },
    fonte: null,
    ram: { gb: 32, mhz: 3200, modulos: 2, ddr: 'DDR4' },
    armazenamento: [
      { nome: 'KINGSTON SNV3S1000G', tipo: 'NVMe', gb: 1000 },
      { nome: 'KODAK X120 PRO 512GB', tipo: 'SATA SSD', gb: 512 },
    ],
  };

  it('casa CPU, GPU (device PCI + VRAM) e disco pelo código, com o nome da base e o baseId; placa ganha o chipset', () => {
    const s = specsComBase(lidas);
    expect(s.cpu).toEqual({
      tipo: 'cpu',
      nome: 'Ryzen 7 5700X',
      detalhes: { núcleos: '8 núcleos, 16 threads' },
      baseId: 'amd-ryzen-7-5700x',
    });
    expect(s.gpu).toMatchObject({ nome: 'Radeon RX 9060 XT 16 GB', baseId: 'amd-radeon-rx-9060-xt-16gb' });
    expect(s.gpu.detalhes.deviceId).toBe('1002:7590');
    expect(s.placa).toEqual({ tipo: 'placa', nome: 'MSI B550M-A PRO (MS-7C96)', detalhes: { chipset: 'B550' } });
    expect(s.armazenamento[0]).toEqual({ nome: 'Kingston NV3 1 TB', tipo: 'NVMe', gb: 1000, baseId: 'kingston-nv3-1tb' });
    // Fora da base: fica como lido, sem baseId.
    expect(s.armazenamento[1]).toEqual(lidas.armazenamento[1]);
    expect(s.ram).toEqual(lidas.ram);
    expect(s.fonte).toBeNull();
  });

  it('PC só com vídeo integrado: a iGPU do processador', () => {
    const s = specsComBase({
      ...lidas,
      cpu: { tipo: 'cpu', nome: 'AMD Ryzen 5 5600G with Radeon Graphics', detalhes: {} },
      gpu: { tipo: 'gpu', nome: 'AMD Radeon(TM) Graphics', detalhes: {} },
    });
    expect(s.gpu.baseId).toBe('radeon-vega-7-ryzen-5-5600g');
  });

  it('sem par: fica o nome lido, sem baseId', () => {
    const s = specsComBase({ ...lidas, cpu: { tipo: 'cpu', nome: 'Intel(R) Xeon(R) W-2295 CPU @ 3.00GHz', detalhes: {} } });
    expect(s.cpu).toEqual({ tipo: 'cpu', nome: 'Intel(R) Xeon(R) W-2295 CPU @ 3.00GHz', detalhes: {} });
  });

  it('v1.0.0: processador Intel lido do Windows casa com a base; sem placa de vídeo, a iGPU do processador', () => {
    const s = specsComBase({
      ...lidas,
      cpu: { tipo: 'cpu', nome: '12th Gen Intel(R) Core(TM) i5-12400', detalhes: {} },
      gpu: { tipo: 'gpu', nome: 'Intel(R) UHD Graphics 730', detalhes: {} },
    });
    expect(s.cpu).toMatchObject({ nome: 'Core i5-12400', baseId: 'intel-core-i5-12400' });
    expect(s.gpu).toMatchObject({ nome: 'Intel UHD Graphics 730 (Core i5-12400)', baseId: 'intel-uhd-graphics-730-core-i5-12400' });
    const ultra = specsComBase({
      ...lidas,
      cpu: { tipo: 'cpu', nome: 'Intel(R) Core(TM) Ultra 7 265K', detalhes: {} },
      gpu: { tipo: 'gpu', nome: 'Intel(R) Graphics', detalhes: {} },
    });
    expect(ultra.cpu.baseId).toBe('intel-core-ultra-7-265k');
    expect(ultra.gpu.baseId).toBe('intel-graphics-core-ultra-7-265k');
  });
});

describe('comBaseIdPeloNome (perfil gravado antes da 0.9.0)', () => {
  // Como a 0.8.0 gravava o PC de casa: nomes da base antiga, nenhum baseId.
  const antigo: SpecsPerfil = {
    cpu: { tipo: 'cpu', nome: 'Ryzen 7 5700X', detalhes: {} },
    gpu: { tipo: 'gpu', nome: 'RX 9060 XT 16 GB', detalhes: { memória: '16 GB' } },
    placa: { tipo: 'placa', nome: 'MSI B550M-A PRO (MS-7C96)', detalhes: {} },
    fonte: { watts: 600, certificacao: '80 Plus Bronze' },
    ram: { gb: 32, mhz: 3200, modulos: 2, ddr: 'DDR4' },
    armazenamento: [
      { nome: 'Kingston NV3 1 TB', tipo: 'NVMe', gb: 1000 },
      { nome: 'KODAK X120 PRO 512GB', tipo: 'SATA SSD', gb: 512 },
    ],
  };

  it('as peças que casam pelo nome ganham o baseId, sem trocar o nome; nenhuma fica "fora da base"', () => {
    const s = comBaseIdPeloNome(antigo);
    expect(s.cpu).toEqual({ ...antigo.cpu, baseId: 'amd-ryzen-7-5700x' });
    expect(s.gpu).toEqual({ ...antigo.gpu, baseId: 'amd-radeon-rx-9060-xt-16gb' });
    expect(s.armazenamento[0]).toEqual({ ...antigo.armazenamento[0], baseId: 'kingston-nv3-1tb' });
    // O KODAK não está na base: continua sem baseId.
    expect(s.armazenamento[1]).toEqual(antigo.armazenamento[1]);
    expect([s.cpu, s.gpu, s.armazenamento[0] ?? null].some(semBaseId)).toBe(false);
  });

  it('nada a casar (ou já com baseId): o mesmo objeto, e o perfil não é regravado', () => {
    const s = comBaseIdPeloNome(antigo);
    expect(comBaseIdPeloNome(s)).toBe(s);
    const perfil = { iniciais: 'ABC', specs: s };
    expect(perfilComBaseId(perfil)).toBe(perfil);
    expect(perfilComBaseId({ iniciais: 'ABC', specs: antigo }).specs).toEqual(s);
  });
});
