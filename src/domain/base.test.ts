import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  gerarBase,
  idIntel,
  igpuIntelNoWindows,
  metricaDaPesquisa,
  metricaIntel,
  novaFonteConta,
  textoDaBase,
  veiculoDaFonte,
  versaoConfirmada,
} from '../../scripts/gerar-base.mjs';
import baseVersionada from '../data/base/base.json';
import {
  acharCpu,
  acharDisco,
  acharGpu,
  acharIgpu,
  BASE,
  classeDoDisco,
  discosDaBase,
  ehBase,
  ehNomeDeIgpu,
  gpusDaBase,
  metricaPrincipal,
  normalizar,
  normalizarDeviceId,
  pecaPorId,
} from './base';

const RAIZ = path.resolve(import.meta.dirname, '..', '..');
const MINI = path.join(RAIZ, 'scripts', 'fixtures', 'pesquisa-mini');
const PESQUISA = path.join(RAIZ, 'docs', 'pesquisa-base');

const pastas: string[] = [];
afterEach(() => {
  for (const p of pastas.splice(0)) fs.rmSync(p, { recursive: true, force: true });
});

/** Cópia da mini pesquisa numa pasta temporária, com uma mudança num arquivo. */
function miniCom(arquivo: string, mudar: (dado: unknown[]) => unknown[]): string {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmaxxing base-'));
  pastas.push(pasta);
  fs.cpSync(MINI, pasta, { recursive: true });
  const caminho = path.join(pasta, `${arquivo}.json`);
  fs.writeFileSync(caminho, JSON.stringify(mudar(JSON.parse(fs.readFileSync(caminho, 'utf8')) as unknown[])));
  return pasta;
}

describe('gerador da base (scripts/gerar-base.mjs) sobre a mini pesquisa', () => {
  const base = gerarBase(MINI);

  it('a saída passa no ehBase e é determinística (duas vezes, o mesmo texto) e ordenada por id', () => {
    expect(ehBase(base)).toBe(true);
    expect(textoDaBase(gerarBase(MINI))).toBe(textoDaBase(base));
    for (const lista of [base.cpus, base.gpus, base.igpus, base.discos]) {
      const ids = lista.map((p) => p.id);
      expect(ids).toEqual([...ids].sort());
    }
    expect(base.versao).toBe('2026-12-18');
  });

  it('selos: firme (3+ fontes), fonte única (1 fonte ou fonteUnica), estimativa (marcada, provisória ou 2 fontes)', () => {
    const cpu = (id: string) => base.cpus.find((c) => c.id === id);
    expect(cpu('amd-ryzen-7-5700x')?.metricas.cpuzSingle).toEqual({ valor: 625, selo: 'firme', fontes: 3 });
    expect(cpu('amd-ryzen-5-5600g')?.metricas.cpuzSingle?.selo).toBe('fonte-unica');
    // Sem valor, com mediana provisória: entra a provisória, como estimativa.
    expect(cpu('amd-ryzen-5-5600g')?.metricas.cpuzMulti).toEqual({ valor: 4455, selo: 'estimativa', fontes: 1 });
    expect(cpu('topo-amd-ryzen-9-9950x3d')?.metricas.cpuzSingle?.selo).toBe('estimativa');
    expect(base.gpus.find((g) => g.id === 'geforce-gtx-1060-6gb')?.metricas.furmark?.selo).toBe('estimativa');
    expect(base.gpus.find((g) => g.id === 'geforce-rtx-5090')?.metricas.furmark).toEqual({
      valor: 30172.5,
      selo: 'fonte-unica',
      fontes: 1,
      amostra: 100,
    });
    // fonteUnica marcada vence as 2 fontes.
    expect(base.discos.find((d) => d.id === 'lexar-nm790-1tb')?.metricas.leituraSeq?.selo).toBe('fonte-unica');
    expect(metricaDaPesquisa({ valor: null, medianaProvisoria: null, nFontesIndependentes: 0 })).toBeNull();
  });

  it('nomes curtos e limpos, sem fontes, observação nem extras crus', () => {
    const nomes = [...base.cpus, ...base.gpus, ...base.igpus, ...base.discos].map((p) => p.nome);
    expect(nomes).toEqual(
      expect.arrayContaining([
        'Ryzen 7 5700X',
        'Ryzen Threadripper PRO 9985WX',
        'GeForce GTX 1060 6 GB',
        'Radeon RX 580',
        'Kingston NV3 1 TB',
        'Classe NVMe Gen3',
        'Classe SATA SSD',
        'Classe HD 7200 rpm',
      ]),
    );
    const texto = textoDaBase(base);
    for (const proibido of ['observacao', '"fontes": [', 'snapshot', 'extras', 'exemplo.invalid', '_fontes']) {
      expect(texto).not.toContain(proibido);
    }
  });

  it('apelidos: nome da AMD sem "Processor", device PCI "10DE:2B85", nome no Windows e CPU da iGPU, código do disco', () => {
    expect(base.cpus.find((c) => c.id === 'amd-ryzen-7-5700x')?.apelidos).toEqual(['AMD Ryzen 7 5700X']);
    expect(base.gpus.find((g) => g.id === 'geforce-rtx-5090')?.apelidos).toEqual(['10DE:2B85']);
    expect(base.gpus.find((g) => g.id === 'geforce-gtx-1060-6gb')?.apelidos).toEqual(['10DE:1C03', '10DE:1B83']);
    expect(base.igpus.find((i) => i.id === 'radeon-vega-7-ryzen-5-5600g')?.apelidos).toEqual(['AMD Radeon(TM) Graphics', 'AMD Ryzen 5 5600G with Radeon Graphics']);
    expect(base.discos.find((d) => d.id === 'kingston-nv3-1tb')?.apelidos).toEqual(['SNV3S/1000G', 'SNV3S1000G', 'KINGSTON SNV3S1000G']);
    expect(base.discos.find((d) => d.id === 'kingston-a400-240gb')?.apelidos).toEqual(['SA400S37/240G']);
  });

  it('campos por tipo: TjMax/TDP (dos complementos), iGPU do CPU, VRAM, classe e capacidade do disco', () => {
    expect(base.cpus.find((c) => c.id === 'topo-amd-ryzen-9-9950x3d')).toMatchObject({ tjmaxC: 95, tdpW: 170, nucleos: 16 });
    expect(base.cpus.find((c) => c.id === 'amd-ryzen-5-5600g')?.igpuId).toBe('radeon-vega-7-ryzen-5-5600g');
    expect(base.cpus.find((c) => c.id === 'amd-ryzen-threadripper-pro-9985wx')?.threadripper).toBe(true);
    expect(base.gpus.find((g) => g.id === 'geforce-rtx-5090')).toMatchObject({ vram: 32, tbpW: 575, fabricante: 'NVIDIA' });
    // "4 GB ou 8 GB": sem VRAM.
    expect(base.gpus.find((g) => g.id === 'amd-radeon-rx-580')?.vram).toBeUndefined();
    expect(base.igpus.find((i) => i.id === 'radeon-vega-7-ryzen-5-5600g')).toMatchObject({ cpu: 'Ryzen 5 5600G', umPente: 428.5 });
    expect(base.discos.find((d) => d.id === 'kingston-a400-240gb')).toMatchObject({ tipo: 'SATA SSD', classe: 'sata', gb: 240 });
    expect(base.discos.find((d) => d.id === 'wd-blue-1tb-wd10ezex')).toMatchObject({ tipo: 'HD', classe: 'hd_7200', gb: 1000 });
    expect(base.discos.find((d) => d.id === 'classe-nvme-gen3')).toMatchObject({ classeMedia: true, tipo: 'NVMe' });
  });

  it('só entram peças com métrica (e as linhas de classe); o single com unidade de multi do 9960X fica vazio', () => {
    const ids = [...base.cpus, ...base.igpus, ...base.discos].map((p) => p.id);
    expect(ids).not.toContain('amd-ryzen-3-pro-1200');
    expect(ids).not.toContain('radeon-graphics-ryzen-7-4700g');
    expect(ids).not.toContain('adata-legend-700-1tb');
    const tr = base.cpus.find((c) => c.id === 'amd-ryzen-threadripper-9960x');
    expect(tr?.metricas.cpuzSingle).toBeUndefined();
    expect(tr?.metricas.cpuzMulti?.valor).toBe(25274);
  });

  it('âncoras calculadas: maior single e multi fora do Threadripper, a GPU e o disco marcados', () => {
    expect(base.ancoras).toEqual({
      // O TR PRO 9985WX da mini pesquisa tem single 900: fica de fora da âncora.
      cpuzSingle: { id: 'topo-amd-ryzen-9-9950x3d', valor: 869 },
      cpuzMulti: { id: 'topo-amd-ryzen-9-9950x3d', valor: 17017 },
      furmark: { id: 'geforce-rtx-5090', valor: 30172.5 },
      disco: { id: 'samsung-9100-pro-1tb', leituraSeq: 14661.23, escritaSeq: 13491.5, leitura4k: 80.22, escrita4k: 225.92 },
    });
  });

  it('v1.0.0, Intel: mediana das fontes que valem (veredito, novas fontes), veículo conta uma vez, ajustes da ficha', () => {
    const cpu = (id: string) => base.cpus.find((c) => c.id === id);
    // LanOC e AUTOBUY confirmados; smartPC사랑 bloqueado e a referência da CPUID sem veredito não contam.
    expect(cpu('intel-core-i7-8700k')).toEqual({
      id: 'intel-core-i7-8700k',
      nome: 'Core i7-8700K',
      apelidos: ['Intel(R) Core(TM) i7-8700K CPU @ 3.70GHz', 'Intel Core i7-8700K'],
      soquete: 'LGA1151 v2',
      nucleos: 6,
      threads: 12,
      tjmaxC: 100,
      tdpW: 95,
      igpuId: 'intel-uhd-graphics-630-core-i7-8700k',
      metricas: {
        cpuzSingle: { valor: 522.45, selo: 'estimativa', fontes: 2 },
        cpuzMulti: { valor: 3864.7, selo: 'estimativa', fontes: 2 },
      },
    });
    // Nova fonte que conta; a do mesmo veículo marcada "NÃO contar" e a de versão não informada, não.
    expect(cpu('intel-core-i5-9400f')?.metricas).toEqual({
      cpuzSingle: { valor: 481, selo: 'fonte-unica', fontes: 1 },
      cpuzMulti: { valor: 2685, selo: 'fonte-unica', fontes: 1 },
    });
    // 3 veículos (AUTOBUY, LanOC não aberto, Comptoir novo) = firme; o LanOC "stock não confirmado" fica fora.
    expect(cpu('intel-core-i5-13600k')?.metricas).toEqual({ cpuzSingle: { valor: 822, selo: 'firme', fontes: 3 } });
    expect(cpu('intel-core-i5-13600k')).toMatchObject({ nucleos: 14, threads: 20 });
    // O Comptoir duas vezes: uma fonte, amostra 2.
    expect(cpu('intel-core-i5-12400f')?.metricas.cpuzSingle).toEqual({ valor: 686, selo: 'fonte-unica', fontes: 1, amostra: 2 });
    // A captura com memória acima da especificação sai no single e no multi ("Mesma captura").
    expect(cpu('intel-core-ultra-9-285k')?.metricas).toEqual({
      cpuzSingle: { valor: 898, selo: 'fonte-unica', fontes: 1 },
      cpuzMulti: { valor: 18855, selo: 'fonte-unica', fontes: 1 },
    });
    // Sem CPU-Z: entra igual, sem métricas; o TjMax e o soquete vêm dos ajustes.
    expect(cpu('intel-pentium-gold-g5400t')).toMatchObject({ tjmaxC: 88, soquete: 'LGA1151 v2', metricas: {} });
    // Sem núcleos nem threads na ficha: não entra.
    expect(base.cpus.some((c) => c.nome === 'Core i3-7120')).toBe(false);
  });

  it('v1.0.0, Intel: uma iGPU por CPU com o nome do Windows; FurMark do GPU Magick como estimativa, menos o excluído', () => {
    const igpu = (id: string) => base.igpus.find((i) => i.id === id);
    expect(igpu('intel-uhd-graphics-630-core-i7-8700k')).toEqual({
      id: 'intel-uhd-graphics-630-core-i7-8700k',
      nome: 'Intel UHD Graphics 630 (Core i7-8700K)',
      apelidos: ['Intel(R) UHD Graphics 630', 'Intel(R) Core(TM) i7-8700K CPU @ 3.70GHz'],
      cpu: 'Core i7-8700K',
      metricas: { furmark: { valor: 350, selo: 'estimativa', fontes: 1, amostra: 2 } },
    });
    expect(igpu('intel-graphics-core-ultra-9-285k')).toMatchObject({ apelidos: ['Intel(R) Graphics', 'Intel(R) Core(TM) Ultra 9 285K'], metricas: {} });
    // CPU sem iGPU (F): sem igpuId.
    expect(base.cpus.find((c) => c.id === 'intel-core-i5-9400f')?.igpuId).toBeUndefined();
  });

  it('v1.0.0: as âncoras continuam as dos Ryzen (o 285K da mini pesquisa tem single 898)', () => {
    expect(base.ancoras.cpuzSingle).toEqual({ id: 'topo-amd-ryzen-9-9950x3d', valor: 869 });
  });

  it('v1.0.0, regras das fontes Intel', () => {
    expect(versaoConfirmada('17.01.64 (CPU-Z 1.87)')).toBe(true);
    expect(versaoConfirmada('não informada')).toBe(false);
    expect(versaoConfirmada('nao-declarada')).toBe(false);
    const nova = { valor: 500, versaoBench: '17.01.64', nota: 'Stock.' };
    expect(novaFonteConta(nova)).toBe(true);
    expect(novaFonteConta({ ...nova, nota: 'Preset ambíguo. Fraca.' })).toBe(false);
    expect(novaFonteConta({ ...nova, nota: 'Mesma captura.' }, 'DDR5-8000 (acima da especificação).')).toBe(false);
    expect(veiculoDaFonte('KOCPC (電腦王阿達)')).toBe(veiculoDaFonte('電腦王阿達 (kocpc.com.tw)'));
    expect(veiculoDaFonte('LanOC Reviews')).toBe(veiculoDaFonte('LanOC'));
    expect(veiculoDaFonte('CPUID via Sohu')).toBe(veiculoDaFonte('CPUID, referência interna exibida pelo Wccftech'));
    expect(veiculoDaFonte('CPU-Z Validator (CPUID), envio anônimo 205j0z')).toBe(veiculoDaFonte('CPU-Z Validator (CPUID), envio anônimo rzvtjm'));
    expect(veiculoDaFonte('ZOL fórum', 'a')).not.toBe(veiculoDaFonte('ZOL fórum', 'b'));
    expect(metricaIntel([])).toBeNull();
    expect(metricaIntel([{ valor: 1, veiculo: 'a' }, { valor: 2, veiculo: 'b' }, { valor: 4, veiculo: 'c' }])).toEqual({ valor: 2, selo: 'firme', fontes: 3 });
    expect(idIntel('Core Ultra 7 270K Plus')).toBe('intel-core-ultra-7-270k-plus');
    expect(idIntel('Intel Processor 300')).toBe('intel-processor-300');
    expect(igpuIntelNoWindows('Intel Iris Pro Graphics 580')).toBe('Intel(R) Iris(R) Pro Graphics 580');
    expect(igpuIntelNoWindows('Intel UHD Graphics for 11th Gen Intel Processors')).toBe('Intel(R) UHD Graphics');
  });

  it('âncora faltando: o gerador falha com erro', () => {
    const semGpu = miniCom('gpus-nvidia', (l) =>
      l.map((g) => ({ ...(g as Record<string, unknown>), extras: { fabricante: 'NVIDIA' } })),
    );
    expect(() => gerarBase(semGpu)).toThrow(/furmark/);
    const semDisco = miniCom('discos-nvme', (l) =>
      l.map((d) => {
        const x = d as { extras: Record<string, unknown> };
        return { ...x, extras: { ...x.extras, ancoraDisco: undefined } };
      }),
    );
    expect(() => gerarBase(semDisco)).toThrow(/disco/);
  });
});

describe('base.json versionado', () => {
  it('passa no ehBase e tem as âncoras esperadas (869, 17182, 30172,5 e o 9100 PRO; v1.0.0: as mesmas com os Intel)', () => {
    expect(ehBase(baseVersionada)).toBe(true);
    expect(BASE.ancoras.cpuzSingle.valor).toBe(869);
    expect(BASE.ancoras.cpuzMulti.valor).toBe(17182);
    expect(BASE.ancoras.furmark.valor).toBe(30172.5);
    expect(BASE.ancoras.disco.id).toBe('samsung-9100-pro-1tb');
    expect(BASE.ancoras.disco.leituraSeq).toBe(14661.23);
    expect(BASE.versao).toBe('2026-12-18');
  });

  // v1.0.0: o alvo era 300 kB; com os 337 Intel e as iGPUs deles passou para 400 kB (agente).
  it('fica abaixo de 400 kB', () => {
    const texto = fs.readFileSync(path.join(RAIZ, 'src', 'data', 'base', 'base.json'), 'utf8');
    expect(Buffer.byteLength(texto)).toBeLessThan(400 * 1024);
  });

  // A pesquisa (docs/pesquisa-base/) não vai pro CI: lá o teste é pulado.
  it.skipIf(!fs.existsSync(path.join(PESQUISA, 'cpus.json')))('é o que o gerador escreve hoje (rode `npm run base` se mudou)', () => {
    const texto = fs.readFileSync(path.join(RAIZ, 'src', 'data', 'base', 'base.json'), 'utf8');
    expect(textoDaBase(gerarBase(PESQUISA))).toBe(texto.replace(/\r\n/g, '\n'));
  });

  it('ehBase recusa o que não tem a forma', () => {
    expect(ehBase(null)).toBe(false);
    expect(ehBase({ ...BASE, versao: 'ontem' })).toBe(false);
    expect(ehBase({ ...BASE, cpus: [{ id: 'x' }] })).toBe(false);
    expect(ehBase({ ...BASE, ancoras: { ...BASE.ancoras, furmark: { id: 'x', valor: 0 } } })).toBe(false);
    const cpu = BASE.cpus[0];
    expect(ehBase({ ...BASE, cpus: [...BASE.cpus, cpu] })).toBe(false); // id repetido
  });
});

describe('casamento com o nome lido do Windows', () => {
  it('normalizar tira marca, "(TM)", "Processor", "8-Core" e "with Radeon … Graphics"', () => {
    expect(normalizar('AMD Ryzen 7 5700X 8-Core Processor')).toBe('ryzen 7 5700x');
    expect(normalizar('AMD Ryzen 5 5600G with Radeon Graphics')).toBe('ryzen 5 5600g');
    expect(normalizar('NVIDIA GeForce RTX 4060 Ti')).toBe('rtx 4060 ti');
    expect(normalizar('AMD Radeon(TM)  Graphics')).toBe('radeon graphics');
    expect(normalizar('WD_BLACK  SN770--1TB')).toBe('wd black sn770-1tb');
  });

  it('CPU: o nome do Windows casa, e "5700X3D" não casa com "5700X"', () => {
    expect(acharCpu('AMD Ryzen 7 5700X 8-Core Processor')?.id).toBe('amd-ryzen-7-5700x');
    expect(acharCpu('AMD Ryzen 7 5700X3D 8-Core Processor')?.id).toBe('amd-ryzen-7-5700x3d');
    expect(acharCpu('AMD Ryzen 5 5600X 6-Core Processor')?.id).toBe('amd-ryzen-5-5600x');
    expect(acharCpu('AMD Ryzen 9 9950X3D2 Dual Edition 16-Core Processor')?.id).toBe('topo-amd-ryzen-9-9950x3d2');
    expect(acharCpu('AMD Ryzen 5 5600G with Radeon Graphics')?.id).toBe('amd-ryzen-5-5600g');
    // v1.0.0: os Intel estão na base (mais casos em intel.test.ts); um Xeon não.
    expect(acharCpu('12th Gen Intel(R) Core(TM) i5-12400F')?.id).toBe('intel-core-i5-12400f');
    expect(acharCpu('Intel(R) Xeon(R) W-2295 CPU @ 3.00GHz')).toBeNull();
    expect(acharCpu('')).toBeNull();
  });

  it('GPU: RTX 4060 Ti com 8 e 16 GB (a VRAM desempata), RX 9060 XT 16 GB, sem VRAM não chuta', () => {
    expect(acharGpu('NVIDIA GeForce RTX 4060 Ti', undefined, 8)?.id).toBe('geforce-rtx-4060-ti-8gb');
    expect(acharGpu('NVIDIA GeForce RTX 4060 Ti', undefined, 16)?.id).toBe('geforce-rtx-4060-ti-16gb');
    expect(acharGpu('NVIDIA GeForce RTX 4060 Ti 16 GB')?.id).toBe('geforce-rtx-4060-ti-16gb');
    expect(acharGpu('NVIDIA GeForce RTX 4060', undefined, 8)?.id).toBe('geforce-rtx-4060');
    expect(acharGpu('AMD Radeon RX 9060 XT', undefined, 16)?.id).toBe('amd-radeon-rx-9060-xt-16gb');
    expect(acharGpu('AMD Radeon RX 9060 XT')).toBeNull();
    // Ti e SUPER contam: a 4070 SUPER não é a 4070.
    expect(acharGpu('NVIDIA GeForce RTX 4070 SUPER', undefined, 12)?.id).toBe('geforce-rtx-4070-super');
    expect(acharGpu('AMD Radeon RX 7900 XTX', undefined, 24)?.id).toBe('amd-radeon-rx-7900-xtx');
    // VRAM conhecida e diferente: a RTX 3080 de 12 GB não é a de 10 GB.
    expect(acharGpu('NVIDIA GeForce RTX 3080', undefined, 12)).toBeNull();
  });

  it('GPU pelo device PCI ("10DE:2504" = RTX 3060 12 GB); device dividido desempata pelo nome', () => {
    expect(acharGpu('NVIDIA GeForce RTX 3060', '10DE:2504')?.id).toBe('geforce-rtx-3060-12gb');
    expect(acharGpu('Nome qualquer', 'PCI\\VEN_10DE&DEV_2504&SUBSYS_397D1462&REV_A1\\4&1234')?.id).toBe('geforce-rtx-3060-12gb');
    // 1002:67DF é da RX 570, 580 e 590.
    expect(acharGpu('Radeon RX 580 Series', '1002:67DF')?.id).toBe('amd-radeon-rx-580');
    expect(normalizarDeviceId('10de-2504')).toBe('10DE:2504');
    expect(normalizarDeviceId('xyz')).toBeNull();
  });

  it('iGPU: "AMD Radeon(TM) Graphics" com o CPU 5600G dá a Vega 7 do 5600G; não casa como placa de vídeo', () => {
    expect(ehNomeDeIgpu('AMD Radeon(TM) Graphics')).toBe(true);
    expect(ehNomeDeIgpu('AMD Radeon(TM) Vega 8 Graphics')).toBe(true);
    expect(ehNomeDeIgpu('Intel(R) UHD Graphics 730')).toBe(true);
    expect(ehNomeDeIgpu('AMD Radeon RX 6600')).toBe(false);
    expect(acharGpu('AMD Radeon(TM) Graphics')).toBeNull();
    expect(acharIgpu('AMD Ryzen 5 5600G with Radeon Graphics')?.id).toBe('radeon-vega-7-ryzen-5-5600g');
    expect(acharIgpu('AMD Athlon 3000G with Radeon Vega Graphics')?.id).toBe('radeon-vega-3-athlon-3000g');
    expect(acharIgpu('AMD Ryzen 7 5700X 8-Core Processor')).toBeNull();
  });

  it('disco: o código do modelo ("KINGSTON SNV3S1000G"), o apelido e as palavras com a capacidade', () => {
    expect(acharDisco('KINGSTON SNV3S1000G', 1000)?.id).toBe('kingston-nv3-1tb');
    expect(acharDisco('WDC WD10EZEX-00WN4A0', 1000)?.id).toBe('wd-blue-1tb-wd10ezex');
    expect(acharDisco('WD_BLACK SN770 1TB', 1000)?.id).toBe('wd-sn770-1tb');
    expect(acharDisco('WD Black SN770', 500)?.id).toBe('wd-sn770-500gb');
    expect(acharDisco('Samsung SSD 990 PRO 1TB')?.id).toBe('samsung-990-pro-1tb');
    expect(acharDisco('KODAK X120 PRO 512GB', 512)).toBeNull();
    // Outra capacidade do mesmo modelo não casa, mesmo quando a base só tem um tamanho da linha.
    expect(acharDisco('Samsung SSD 990 PRO 2TB', 2000)).toBeNull();
    expect(acharDisco('Samsung SSD 990 PRO 2TB')).toBeNull();
    expect(acharDisco('WD_BLACK SN850X 2000GB', 2000)).toBeNull();
    expect(acharDisco('Samsung SSD 990 PRO', 1000)?.id).toBe('samsung-990-pro-1tb');
  });

  it('as linhas "Classe …" nunca casam por nome', () => {
    expect(acharDisco('Classe NVMe Gen3')).toBeNull();
    expect(acharDisco('Classe SATA SSD')).toBeNull();
    expect(discosDaBase().some((d) => d.classeMedia)).toBe(false);
    expect(classeDoDisco('nvme_gen3')?.id).toBe('classe-nvme-gen3');
  });

  it('pecaPorId, listas da busca e a métrica principal (CPU: multi; GPU: FurMark; disco: 4K leitura)', () => {
    expect(pecaPorId('amd-ryzen-7-5700x')?.nome).toBe('Ryzen 7 5700X');
    expect(pecaPorId('nao-existe')).toBeNull();
    expect(gpusDaBase().some((g) => g.id === 'radeon-vega-7-ryzen-5-5600g')).toBe(true);
    const cpu = pecaPorId('amd-ryzen-7-5700x');
    const gpu = pecaPorId('geforce-rtx-5090');
    const disco = pecaPorId('kingston-nv3-1tb');
    expect(cpu && metricaPrincipal(cpu)).toBe(5898);
    expect(gpu && metricaPrincipal(gpu)).toBe(30172.5);
    expect(disco && metricaPrincipal(disco)).toBe(78.82);
  });
});
