/**
 * v1.1.0: peças AM5 e LGA1851 na base, nota das placas Intel e SSDs PCIe 5.0 (spec "v1.1.0"). Confere o
 * base.json versionado (AM5, âncoras, fontes excluídas, iGPUs, SSDs, validador nos Intel), o gerador
 * (regras novas e determinismo) e a placa-mãe nos PCs Intel (fatores, frases, nomes de placa).
 */
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  am5De,
  codigosDoDisco,
  completarIgpusIntel,
  gerarBase,
  igpusAm5De,
  pontosAm5,
  textoDaBase,
  umPontoDoValidador,
  veiculoDaUrl,
  type PesquisaV11,
} from '../../scripts/gerar-base.mjs';
import { acharCpu, acharIgpu, BASE, classeDoDisco, cpuPorId, discoPorId, igpuPorId, type PecaBaseCpu } from './base';
import { BUILDS, DEFS_BUILDS } from './builds';
import {
  avisoNotaIncompleta,
  CHIPSETS,
  chipsetDaPlaca,
  chipsetParaOSelect,
  chipsetSemNotaDaPlaca,
  chipsetsDaMarca,
  gruposDoSelectDeChipset,
  linhaDoChipset,
  notaPlaca,
  notasDoPc,
  TEXTO_CHIPSET_FORA_DA_TABELA,
  TEXTO_CHIPSET_OUTRA_MARCA,
  TEXTO_CHIPSET_SEM_NOTA,
  TEXTO_SEM_CHIPSET,
  textoDoChipsetSemNota,
} from './nota';
import { textoDaPlaca } from './pecas';
import { specsExemplo } from '../data/exemplo';
import type { Peca } from './tipos';

const RAIZ = path.resolve(import.meta.dirname, '..', '..');
const PESQUISA = path.join(RAIZ, 'docs', 'pesquisa-base');
const V11 = path.join(PESQUISA, 'v1.1');
const temPesquisa = fs.existsSync(path.join(V11, 'am5-fichas.json'));

const am5 = BASE.cpus.filter((c) => c.soquete === 'AM5');
const novosAm5 = am5.filter((c) => !c.id.startsWith('topo-'));

function cpu(id: string): PecaBaseCpu {
  const c = cpuPorId(id);
  if (!c) throw new Error(`${id} não está na base`);
  return c;
}

const placa = (nome: string, chipset?: string): Peca => ({ tipo: 'placa', nome, detalhes: chipset ? { chipset } : {} });

/* ------------------------------------------------------------------ */
/* A base versionada                                                   */
/* ------------------------------------------------------------------ */

describe('v1.1.0: AM5 no base.json versionado', () => {
  it('versão 2026-12-18; 95 AM5 (os 93 novos e as 2 âncoras); 21 com single e multi, 7 só com multi', () => {
    expect(BASE.versao).toBe('2026-12-18');
    expect(am5).toHaveLength(95);
    expect(novosAm5).toHaveLength(93);
    expect(novosAm5.filter((c) => c.metricas.cpuzSingle && c.metricas.cpuzMulti)).toHaveLength(21);
    expect(novosAm5.filter((c) => !c.metricas.cpuzSingle && c.metricas.cpuzMulti)).toHaveLength(7);
    expect(novosAm5.filter((c) => c.metricas.cpuzSingle && !c.metricas.cpuzMulti)).toHaveLength(0);
    expect(BASE.cpus).toHaveLength(523);
  });

  it('as âncoras e os 2 itens de topo ficam exatamente como estavam (sem iGPU ligada)', () => {
    expect(BASE.ancoras.cpuzSingle).toEqual({ id: 'topo-amd-ryzen-9-9950x3d', valor: 869 });
    expect(BASE.ancoras.cpuzMulti).toEqual({ id: 'topo-amd-ryzen-9-9950x3d2', valor: 17182 });
    expect(cpu('topo-amd-ryzen-9-9950x3d')).toEqual({
      id: 'topo-amd-ryzen-9-9950x3d',
      nome: 'Ryzen 9 9950X3D',
      apelidos: ['AMD Ryzen 9 9950X3D'],
      soquete: 'AM5',
      nucleos: 16,
      threads: 32,
      tjmaxC: 95,
      tdpW: 170,
      metricas: {
        cpuzSingle: { valor: 869, selo: 'estimativa', fontes: 2 },
        cpuzMulti: { valor: 17017, selo: 'estimativa', fontes: 2 },
      },
    });
    expect(cpu('topo-amd-ryzen-9-9950x3d2')).toEqual({
      id: 'topo-amd-ryzen-9-9950x3d2',
      nome: 'Ryzen 9 9950X3D2',
      apelidos: ['AMD Ryzen 9 9950X3D2 Dual Edition'],
      soquete: 'AM5',
      nucleos: 16,
      threads: 32,
      tjmaxC: 95,
      tdpW: 200,
      metricas: {
        cpuzSingle: { valor: 853, selo: 'fonte-unica', fontes: 1 },
        cpuzMulti: { valor: 17182, selo: 'fonte-unica', fontes: 1 },
      },
    });
    // Nenhum outro 9950X3D entrou.
    expect(BASE.cpus.filter((c) => /9950X3D/.test(c.nome))).toHaveLength(2);
  });

  it('a forma de cada AM5: id amd-…, nome limpo, apelido da AMD, ficha da amd.com, selo pela regra da base', () => {
    for (const c of novosAm5) {
      expect(c.id, c.nome).toBe(`amd-${c.nome.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`);
      expect(c.nome, c.id).toMatch(/^Ryzen (AI )?\d (PRO )?\d{3,4}[A-Z0-9]*$/);
      expect(c.apelidos, c.id).toEqual([`AMD ${c.nome}`]);
      expect(c.nucleos, c.id).toBeGreaterThan(0);
      expect(c.threads, c.id).toBe(c.nucleos * 2);
      expect([89, 95]).toContain(c.tjmaxC);
      expect(c.tdpW, c.id).toBeGreaterThan(0);
      for (const m of Object.values(c.metricas)) {
        expect(m.selo, c.id).toBe(m.fontes >= 3 ? 'firme' : m.fontes === 1 ? 'fonte-unica' : 'estimativa');
      }
    }
    expect(cpu('amd-ryzen-7-9800x3d')).toMatchObject({ nucleos: 8, threads: 16, tdpW: 120, tjmaxC: 95 });
    expect(cpu('amd-ryzen-7-7800x3d')).toMatchObject({ tjmaxC: 89, tdpW: 120 });
    expect(cpu('amd-ryzen-ai-7-450g')).toMatchObject({ nome: 'Ryzen AI 7 450G', metricas: {} });
  });

  it('memória acima da especificação não conta: sem a LanOC, 8700G, 8600G e 9800X3D ficam com o validador', () => {
    expect(cpu('amd-ryzen-7-8700g').metricas).toEqual({
      cpuzSingle: { valor: 684, selo: 'fonte-unica', fontes: 1 },
      cpuzMulti: { valor: 6789, selo: 'fonte-unica', fontes: 1 },
    });
    expect(cpu('amd-ryzen-5-8600g').metricas).toEqual({
      cpuzSingle: { valor: 658, selo: 'fonte-unica', fontes: 1 },
      cpuzMulti: { valor: 5219, selo: 'fonte-unica', fontes: 1 },
    });
    expect(cpu('amd-ryzen-7-9800x3d').metricas).toEqual({
      cpuzSingle: { valor: 792, selo: 'fonte-unica', fontes: 1 },
      cpuzMulti: { valor: 8592, selo: 'fonte-unica', fontes: 1 },
    });
  });

  it('só a fonte principal conta: a conferência (valid.cpuid.com) e a faixa (Wccftech, LanOC sem versão) ficam fora', () => {
    // 7950X3D: x86.fr 711, cpuid.com 724, Wccftech 780.
    expect(cpu('amd-ryzen-9-7950x3d').metricas.cpuzSingle).toEqual({ valor: 711, selo: 'fonte-unica', fontes: 1 });
    // 7900X: x86.fr 11522; a LanOC (12005,7) é faixa.
    expect(cpu('amd-ryzen-9-7900x').metricas.cpuzMulti).toEqual({ valor: 11522, selo: 'fonte-unica', fontes: 1 });
    // 7700X3D só tem a Wccftech (faixa): sem CPU-Z.
    expect(cpu('amd-ryzen-7-7700x3d').metricas).toEqual({});
    // Sem nada no validador: na base, sem métrica.
    for (const id of ['amd-ryzen-5-7400', 'amd-ryzen-3-8300g', 'amd-ryzen-7-9700f']) expect(cpu(id).metricas, id).toEqual({});
  });

  it('o nome do Windows acha o AM5 certo (acharCpu), sem confundir F, G, GE, X3D, PRO e o 9950X3D2', () => {
    const casos: [string, string][] = [
      ['AMD Ryzen 7 9800X3D 8-Core Processor', 'amd-ryzen-7-9800x3d'],
      ['AMD Ryzen 7 8700G w/ Radeon 780M Graphics', 'amd-ryzen-7-8700g'],
      ['AMD Ryzen 7 PRO 8700G w/ Radeon 780M Graphics', 'amd-ryzen-7-pro-8700g'],
      ['AMD Ryzen 5 8500GE w/ Radeon 740M Graphics', 'amd-ryzen-5-8500ge'],
      ['AMD Ryzen 5 8400F 6-Core Processor', 'amd-ryzen-5-8400f'],
      ['AMD Ryzen 5 7600X 6-Core Processor', 'amd-ryzen-5-7600x'],
      ['AMD Ryzen 5 7600X3D 6-Core Processor', 'amd-ryzen-5-7600x3d'],
      ['AMD Ryzen 5 7600 6-Core Processor', 'amd-ryzen-5-7600'],
      ['AMD Ryzen 9 7950X 16-Core Processor', 'amd-ryzen-9-7950x'],
      ['AMD Ryzen 9 PRO 9965X3D 16-Core Processor', 'amd-ryzen-9-pro-9965x3d'],
      ['AMD Ryzen 9 9950X3D 16-Core Processor', 'topo-amd-ryzen-9-9950x3d'],
      ['AMD Ryzen 9 9950X3D2 Dual Edition 16-Core Processor', 'topo-amd-ryzen-9-9950x3d2'],
      ['AMD Ryzen AI 7 450G w/ Radeon 860M Graphics', 'amd-ryzen-ai-7-450g'],
      // Os AM4 continuam.
      ['AMD Ryzen 7 5700X 8-Core Processor', 'amd-ryzen-7-5700x'],
      ['AMD Ryzen 5 5600G with Radeon Graphics', 'amd-ryzen-5-5600g'],
    ];
    for (const [lido, id] of casos) expect(acharCpu(lido)?.id, lido).toBe(id);
  });
});

describe('v1.1.0: iGPUs AM5 e o 285K', () => {
  it('41 iGPUs AM5 com FurMark (36 de 2 CUs e 5 Phoenix), todas RDNA, estimativa; 135 iGPUs com FurMark na base', () => {
    const doAm5 = BASE.igpus.filter((i) => i.rdna);
    expect(doAm5).toHaveLength(41);
    expect(doAm5.filter((i) => i.nome.startsWith('Radeon Graphics'))).toHaveLength(36);
    for (const i of doAm5) expect(i.metricas.furmark, i.id).toMatchObject({ selo: 'estimativa', fontes: 1 });
    expect(BASE.igpus).toHaveLength(322);
    expect(BASE.igpus.filter((i) => i.metricas.furmark)).toHaveLength(135);
  });

  it('8600G: sem o envio 3449083 (derrubado), a mediana do grupo "2 pentes" vira 1248, com 5 envios', () => {
    expect(igpuPorId('radeon-760m-ryzen-5-8600g')).toEqual({
      id: 'radeon-760m-ryzen-5-8600g',
      nome: 'Radeon 760M (Ryzen 5 8600G)',
      apelidos: ['AMD Radeon 760M Graphics', 'AMD Ryzen 5 8600G w/ Radeon 760M Graphics'],
      cpu: 'Ryzen 5 8600G',
      umPente: 737,
      rdna: true,
      metricas: { furmark: { valor: 1248, selo: 'estimativa', fontes: 1, amostra: 5 } },
    });
    expect(cpu('amd-ryzen-5-8600g').igpuId).toBe('radeon-760m-ryzen-5-8600g');
    expect(igpuPorId('radeon-780m-ryzen-7-8700g')?.metricas.furmark).toEqual({ valor: 1557, selo: 'estimativa', fontes: 1, amostra: 11 });
    expect(igpuPorId('radeon-740m-ryzen-5-8500g')?.metricas.furmark).toEqual({ valor: 1168, selo: 'estimativa', fontes: 1, amostra: 19 });
  });

  it('2 CUs: 5+ envios no grupo "2 pentes" usa a própria mediana; menos, a do device (Raphael 566,5, Granite Ridge 569)', () => {
    const f = (id: string) => igpuPorId(id)?.metricas.furmark;
    expect(f('radeon-graphics-ryzen-7-9800x3d')).toEqual({ valor: 568.5, selo: 'estimativa', fontes: 1, amostra: 12 });
    expect(f('radeon-graphics-ryzen-7-9700x')).toEqual({ valor: 568, selo: 'estimativa', fontes: 1, amostra: 5 });
    expect(f('radeon-graphics-ryzen-7-7800x3d')).toEqual({ valor: 567, selo: 'estimativa', fontes: 1, amostra: 21 });
    expect(f('radeon-graphics-ryzen-7-7700')).toEqual({ valor: 542, selo: 'estimativa', fontes: 1, amostra: 5 });
    // 7600: 3 envios (mediana 508) → a do device Raphael.
    expect(f('radeon-graphics-ryzen-5-7600')).toEqual({ valor: 566.5, selo: 'estimativa', fontes: 1, amostra: 46 });
    // 9600X: 4 envios (560) → a do device Granite Ridge; PRO sem envio também.
    expect(f('radeon-graphics-ryzen-5-9600x')).toEqual({ valor: 569, selo: 'estimativa', fontes: 1, amostra: 29 });
    expect(f('radeon-graphics-ryzen-9-pro-9965')).toEqual({ valor: 569, selo: 'estimativa', fontes: 1, amostra: 29 });
    expect(f('radeon-graphics-ryzen-9-pro-7945')).toEqual({ valor: 566.5, selo: 'estimativa', fontes: 1, amostra: 46 });
  });

  it('Phoenix: só com envio do próprio modelo (o PRO 8600G e o 8300G ficam sem iGPU na base)', () => {
    expect(igpuPorId('radeon-760m-ryzen-5-pro-8600g')).toBeNull();
    expect(igpuPorId('radeon-740m-ryzen-3-8300g')).toBeNull();
    expect(cpu('amd-ryzen-3-8300g').igpuId).toBeUndefined();
    expect(igpuPorId('radeon-740m-ryzen-5-8500ge')?.metricas.furmark).toEqual({ valor: 1094.5, selo: 'estimativa', fontes: 1, amostra: 2 });
    // 8000 sem pesquisa de iGPU (refresh 8x05/8x95): sem iGPU.
    expect(cpu('amd-ryzen-7-8705g').igpuId).toBeUndefined();
  });

  it('a iGPU vem pelo CPU: igpuId nos AM5 novos; nos 2 de topo (sem igpuId, como estavam), pelo nome', () => {
    expect(acharIgpu('AMD Ryzen 7 9800X3D 8-Core Processor')?.id).toBe('radeon-graphics-ryzen-7-9800x3d');
    expect(acharIgpu('AMD Ryzen 9 9950X3D 16-Core Processor')?.id).toBe('radeon-graphics-ryzen-9-9950x3d');
    expect(acharIgpu('Ryzen 9 9950X3D2')?.id).toBe('radeon-graphics-ryzen-9-9950x3d2');
    expect(acharIgpu('AMD Ryzen 7 8700G w/ Radeon 780M Graphics')?.id).toBe('radeon-780m-ryzen-7-8700g');
    expect(cpu('topo-amd-ryzen-9-9950x3d').igpuId).toBeUndefined();
  });

  it('285K: ganha o FurMark (1 envio, 1523); as iGPUs Intel que já tinham valor ficam como estavam', () => {
    expect(igpuPorId('intel-graphics-core-ultra-9-285k')?.metricas.furmark).toEqual({
      valor: 1523,
      selo: 'estimativa',
      fontes: 1,
      amostra: 1,
    });
    expect(igpuPorId('intel-graphics-core-ultra-5-235')?.metricas.furmark).toEqual({ valor: 1453, selo: 'estimativa', fontes: 1, amostra: 1 });
    expect(igpuPorId('intel-graphics-core-ultra-7-270k-plus')?.metricas.furmark?.valor).toBe(1247.5);
  });
});

describe('v1.1.0: LGA1851 com o CPU-Z Validator', () => {
  const lga1851 = BASE.cpus.filter((c) => c.soquete === 'LGA1851');

  it('24 processadores: 8 com single e multi, 12 com algum número (eram 6 e 6)', () => {
    expect(lga1851).toHaveLength(24);
    expect(lga1851.filter((c) => c.metricas.cpuzSingle && c.metricas.cpuzMulti)).toHaveLength(8);
    expect(lga1851.filter((c) => Object.keys(c.metricas).length > 0)).toHaveLength(12);
  });

  it('o validador é uma fonte, uma vez por métrica; a conferência da V3 e os envios avulsos não contam', () => {
    const m = (id: string) => cpu(id).metricas;
    expect(m('intel-core-ultra-7-265k')).toEqual({
      cpuzSingle: { valor: 862, selo: 'fonte-unica', fontes: 1 },
      cpuzMulti: { valor: 15305, selo: 'fonte-unica', fontes: 1 },
    });
    // O 265F tem o ranking (800 e 14088) e um envio avulso (824, 11371) que não conta.
    expect(m('intel-core-ultra-7-265f')).toEqual({
      cpuzSingle: { valor: 800, selo: 'fonte-unica', fontes: 1 },
      cpuzMulti: { valor: 14088, selo: 'fonte-unica', fontes: 1 },
    });
    // Só a V3 tem o 225 (multi 7052) e o 285 só tem multi.
    expect(m('intel-core-ultra-5-225')).toEqual({ cpuzMulti: { valor: 7052, selo: 'fonte-unica', fontes: 1 } });
    expect(m('intel-core-ultra-9-285')).toEqual({ cpuzMulti: { valor: 15361, selo: 'fonte-unica', fontes: 1 } });
    // Quem já tinha número continua com a fonte de antes, e o validador soma uma.
    expect(m('intel-core-ultra-7-265kf')).toEqual({
      cpuzSingle: { valor: 871.35, selo: 'estimativa', fontes: 2 },
      cpuzMulti: { valor: 15446.5, selo: 'estimativa', fontes: 2 },
    });
    expect(m('intel-core-ultra-7-270k-plus').cpuzMulti).toEqual({ valor: 19095.8, selo: 'firme', fontes: 3 });
    // Sem linha no validador: continua sem número.
    for (const id of ['intel-core-ultra-7-260k', 'intel-core-ultra-5-245', 'intel-core-ultra-5-235']) expect(m(id), id).toEqual({});
  });

  it('as fontes do validador dos Intel de antes da 1.1.0 continuam como estavam (amostra dos envios)', () => {
    expect(cpu('intel-core-i5-6400').metricas.cpuzSingle).toEqual({ valor: 348, selo: 'fonte-unica', fontes: 1, amostra: 3 });
  });
});

describe('v1.1.0: SSDs PCIe 5.0', () => {
  const gen5 = BASE.discos.filter((d) => d.classe === 'nvme_gen5' && !d.classeMedia);

  it('23 SSDs Gen5 (os 4 de antes e os 19 novos), NVMe; a classe média PCIe 5.0 não muda', () => {
    expect(gen5).toHaveLength(23);
    expect(BASE.discos).toHaveLength(90);
    for (const d of gen5) {
      expect(d.tipo, d.id).toBe('NVMe');
      expect([1000, 2000]).toContain(d.gb);
    }
    expect(classeDoDisco('nvme_gen5')?.metricas).toEqual({
      leituraSeq: { valor: 12592.43, selo: 'firme', fontes: 4, amostra: 4 },
      escritaSeq: { valor: 9910.02, selo: 'firme', fontes: 4, amostra: 4 },
      leitura4k: { valor: 83.16, selo: 'firme', fontes: 4, amostra: 4 },
      escrita4k: { valor: 261.85, selo: 'firme', fontes: 4, amostra: 4 },
    });
  });

  it('selos pela regra de sempre (3+ fontes firme, ssd-tester fonte única, provisória estimativa) e o código do modelo', () => {
    expect(discoPorId('samsung-9100-pro-2tb')).toMatchObject({
      nome: 'Samsung 9100 PRO 2 TB',
      apelidos: ['MZ-VAP2T0BW'],
      metricas: {
        leituraSeq: { valor: 14775.3, selo: 'firme', fontes: 3, amostra: 3 },
        leitura4k: { valor: 80.13, selo: 'fonte-unica', fontes: 1, amostra: 1 },
      },
    });
    expect(discoPorId('corsair-mp700-pro-2tb')?.metricas.leituraSeq).toEqual({ valor: 12397.3, selo: 'estimativa', fontes: 2, amostra: 2 });
    expect(discoPorId('crucial-p510-2tb')?.apelidos).toEqual(['CT2000P510SSD8', 'CT2000P510SSD5']);
    expect(discoPorId('wd-black-sn8100-1tb')?.apelidos).toEqual(['WDS100T1X0M-00CMT0', 'WD_BLACK SN8100 1000GB']);
    // O 9100 PRO 1 TB (âncora) continua.
    expect(BASE.ancoras.disco.id).toBe('samsung-9100-pro-1tb');
  });
});

/* ------------------------------------------------------------------ */
/* O gerador                                                           */
/* ------------------------------------------------------------------ */

describe('v1.1.0: regras do gerador', () => {
  it('veículo pela URL: valid.x86.fr e valid.cpuid.com são o mesmo validador; o validador entra uma vez', () => {
    expect(veiculoDaUrl('https://valid.x86.fr/bench/1')).toBe('cpu-z-validator');
    expect(veiculoDaUrl('https://valid.cpuid.com/bench/32')).toBe('cpu-z-validator');
    expect(veiculoDaUrl('https://lanoc.org/review/x')).toBe('lanoc');
    expect(veiculoDaUrl('https://www.exemplo.com/a')).toBe('exemplo.com');
    expect(
      umPontoDoValidador([
        { valor: 1, veiculo: 'cpu-z-validator' },
        { valor: 2, veiculo: 'lanoc' },
        { valor: 3, veiculo: 'cpu-z-validator' },
      ]),
    ).toEqual([
      { valor: 1, veiculo: 'cpu-z-validator' },
      { valor: 2, veiculo: 'lanoc' },
    ]);
  });

  it('pontos de um AM5: só a principal, fora as excluídas; o valor pré-calculado da pesquisa não é usado', () => {
    const metrica = {
      id: 'cpuz_st',
      valor: 999,
      fontes: [
        { url: 'https://valid.x86.fr/bench/1', valor: 684, papel: 'principal', versaoConfirmada: true },
        { url: 'https://valid.cpuid.com/bench/1', valor: 697, papel: 'conferencia', versaoConfirmada: true },
        { url: 'https://lanoc.org/r', valor: 690.5, papel: 'principal', versaoConfirmada: true },
        { url: 'https://wccftech.com/r', valor: 681, papel: 'faixa', versaoConfirmada: false },
      ],
    };
    expect(pontosAm5('amd-x', metrica, new Set()).map((p) => p.valor)).toEqual([684, 690.5]);
    const usadas = new Set<string>();
    expect(pontosAm5('amd-x', metrica, new Set(['amd-x|cpuz_st|https://lanoc.org/r']), usadas).map((p) => p.valor)).toEqual([684]);
    expect(usadas.has('amd-x|cpuz_st|https://lanoc.org/r')).toBe(true);
  });

  const ficha = (nome: string) => ({ nome, nucleos: 8, threads: 16, tdpW: 65, tjmaxC: 95, soquete: 'AM5' });
  const v11 = (mais: Partial<PesquisaV11>): PesquisaV11 => ({ fichas: [], cpuz: [], igpus: [], discos: [], ajustes: {}, ...mais });

  it('am5De pula o que a base já tem (as âncoras) e falha com exclusão que não acha a fonte', () => {
    const topo = cpu('topo-amd-ryzen-9-9950x3d');
    const r = am5De(v11({ fichas: [ficha('AMD Ryzen 9 9950X3D'), ficha('AMD Ryzen 7 9700X')] }), [topo]);
    expect(r.pulados).toEqual(['Ryzen 9 9950X3D']);
    expect(r.cpus.map((c) => c.id)).toEqual(['amd-ryzen-7-9700x']);
    expect(() =>
      am5De(v11({ fichas: [ficha('AMD Ryzen 7 9700X')], ajustes: { fontesExcluidas: [{ modelo: 'amd-ryzen-7-9700x', metrica: 'cpuz_st', url: 'x' }] } }), []),
    ).toThrow(/fonte excluída/);
  });

  it('igpusAm5De: falha se a mediana recalculada não bate com a pesquisa, e com envio excluído que não existe', () => {
    const cpus = [{ ...cpu('amd-ryzen-7-8700g') }];
    const igpu = {
      id: 'radeon-780m-ryzen-7-8700g',
      modelo: 'Radeon 780M (Ryzen 7 8700G)',
      extras: { cpu: 'AMD Ryzen 7 8700G w/ Radeon 780M Graphics', soquete: 'AM5', computeUnits: 12, furmark: { envios: ['1:100', '2:200', '3:300'] } },
      metricas: [{ id: 'furmark2_gl_1080p', valor: 250, grupos: { doisPentes: { ids: [1, 2, 3] } } }],
    };
    expect(() => igpusAm5De(v11({ igpus: [igpu] }), cpus)).toThrow(/recalculada/);
    const certo = { ...igpu, metricas: [{ ...igpu.metricas[0], valor: 200 }] };
    expect(igpusAm5De(v11({ igpus: [certo] }), cpus)[0]?.metricas.furmark).toEqual({ valor: 200, selo: 'estimativa', fontes: 1, amostra: 3 });
    // Com o envio 3 excluído: a mediana sai dos outros dois.
    const semTres = igpusAm5De(v11({ igpus: [certo], ajustes: { enviosExcluidos: [{ item: certo.id, envio: 3 }] } }), cpus);
    expect(semTres[0]?.metricas.furmark).toEqual({ valor: 150, selo: 'estimativa', fontes: 1, amostra: 2 });
    expect(() => igpusAm5De(v11({ igpus: [certo], ajustes: { enviosExcluidos: [{ item: certo.id, envio: 9 }] } }), cpus)).toThrow(
      /envio excluído/,
    );
  });

  it('completarIgpusIntel só preenche a iGPU Intel que não tem FurMark', () => {
    const intel = (id: string, envios: string[]) => ({ id, extras: { soquete: 'LGA1851', furmark: { envios } }, metricas: [] });
    const comValor = { id: 'a', nome: 'a', apelidos: [], cpu: 'A', metricas: { furmark: { valor: 1, selo: 'estimativa' as const, fontes: 1 } } };
    const semValor = { id: 'b', nome: 'b', apelidos: [], cpu: 'B', metricas: {} };
    const r = completarIgpusIntel(v11({ igpus: [intel('a', ['1:500']), intel('b', ['2:800', '3:1000'])] }), [comValor, semValor]);
    expect(r[0]).toBe(comValor);
    expect(r[1]?.metricas.furmark).toEqual({ valor: 900, selo: 'estimativa', fontes: 1, amostra: 2 });
  });

  it('códigos de modelo do texto da pesquisa de discos', () => {
    expect(codigosDoDisco('MZ-VAP2T0BW (ssd-tester)')).toEqual(['MZ-VAP2T0BW']);
    expect(codigosDoDisco('SFYR2S/2T0 (ssd-tester)')).toEqual(['SFYR2S/2T0']);
    expect(codigosDoDisco('CSSD-F2000GBMP700PNH (versão sem dissipador, segundo a página do ssd-tester)')).toEqual(['CSSD-F2000GBMP700PNH']);
    expect(codigosDoDisco(undefined)).toEqual([]);
  });

  it.skipIf(!temPesquisa)('determinístico: gerar duas vezes dá o mesmo texto, igual ao base.json versionado', () => {
    const a = textoDaBase(gerarBase(PESQUISA));
    const b = textoDaBase(gerarBase(PESQUISA));
    expect(a).toBe(b);
    expect(a).toBe(fs.readFileSync(path.join(RAIZ, 'src', 'data', 'base', 'base.json'), 'utf8').replace(/\r\n/g, '\n'));
  });
});

/* ------------------------------------------------------------------ */
/* Placa-mãe nos PCs Intel                                             */
/* ------------------------------------------------------------------ */

const FATORES_INTEL: Record<string, number> = {
  Z890: 0.97,
  B860: 0.92,
  H810: 0.74,
  Z790: 0.92,
  Z690: 0.9,
  H770: 0.86,
  H670: 0.85,
  B760: 0.84,
  B660: 0.82,
  H610: 0.66,
  Z590: 0.85,
  H570: 0.8,
  B560: 0.78,
  Z490: 0.66,
  H470: 0.55,
  B460: 0.52,
  H510: 0.5,
  H410: 0.45,
  Z390: 0.64,
  Z370: 0.62,
  Z270: 0.6,
  Z170: 0.58,
  H370: 0.54,
  H270: 0.52,
  B365: 0.5,
  B360: 0.5,
  H170: 0.5,
  B250: 0.48,
  B150: 0.46,
  H310: 0.42,
  H110: 0.4,
};

describe('v1.1.0: chipsets Intel', () => {
  it('os 31 fatores da spec, na ordem: os AMD como estavam, depois os Intel do mais novo ao mais antigo', () => {
    const intel = chipsetsDaMarca('Intel');
    expect(intel.map((c) => c.chipset)).toEqual(Object.keys(FATORES_INTEL));
    for (const c of intel) expect(c.fator, c.chipset).toBe(FATORES_INTEL[c.chipset]);
    expect(CHIPSETS.slice(0, 18).every((c) => c.marca === 'AMD')).toBe(true);
    expect(CHIPSETS.slice(18).every((c) => c.marca === 'Intel')).toBe(true);
    expect(chipsetsDaMarca('AMD').map((c) => c.chipset)[0]).toBe('A320');
    expect(linhaDoChipset('B550')).toMatchObject({ marca: 'AMD', fator: 0.82 });
    // W/Q não estão na tabela.
    for (const w of ['W880', 'W680', 'W580', 'W480', 'Q370']) expect(linhaDoChipset(w), w).toBeUndefined();
  });

  it.skipIf(!temPesquisa)('a frase de cada Intel só diz o que a ficha da Intel diz (linhas e PCIe do chipset, overclock)', () => {
    const ficha = JSON.parse(fs.readFileSync(path.join(V11, 'chipsets-intel.json'), 'utf8')) as {
      chipsets: { chipset: string; soquete: string; ocProcessador: boolean; apenasNota: boolean; pcieChipset: { versao: string; linhas: number } }[];
    };
    for (const c of chipsetsDaMarca('Intel')) {
      const f = ficha.chipsets.find((x) => x.chipset === c.chipset);
      expect(f, c.chipset).toBeDefined();
      if (!f) continue;
      expect(f.apenasNota, c.chipset).toBe(false);
      expect(c.frase.startsWith(`${c.chipset}: ${f.soquete}`), c.frase).toBe(true);
      expect(c.frase, c.chipset).toContain(`chipset com ${f.pcieChipset.linhas} linhas`);
      expect(c.frase, c.chipset).toContain(`PCIe ${f.pcieChipset.versao.split(' ')[0]}`);
      expect(c.frase.toLowerCase(), c.chipset).toContain(f.ocProcessador ? 'com overclock do processador' : 'sem overclock do processador');
    }
  });

  it('nos 500 da LGA1200 a frase avisa que com processador de 10ª geração a placa fica em PCIe 3.0', () => {
    for (const c of ['Z590', 'H570', 'B560', 'H510']) {
      expect(linhaDoChipset(c)?.frase, c).toMatch(/processador de 10ª geração, a placa fica em PCIe 3\.0/);
    }
  });

  it('nomes de placa Intel: com hífen, com a letra do formato colada (M, I, P, X, A, N, CM) e o escolhido', () => {
    const casos: [string, string][] = [
      ['ASUS PRIME Z790-P', 'Z790'],
      ['MSI PRO B760M-A WIFI', 'B760'],
      ['Gigabyte B860M AORUS ELITE', 'B860'],
      ['ASUS PRIME H610M-E D4', 'H610'],
      ['ASUS ROG STRIX Z890I GAMING WIFI', 'Z890'],
      ['ASRock B660M Pro RS', 'B660'],
      ['ASUS PRIME Z590-A', 'Z590'],
      ['Gigabyte Z370P D3', 'Z370'],
      ['Gigabyte GA-H110M-S2H', 'H110'],
      ['Gigabyte H310CM-DS2', 'H310'],
      ['Gigabyte GA-Z170X-Gaming 7', 'Z170'],
      ['MSI Z170A GAMING M5', 'Z170'],
      ['Gigabyte H370N WIFI', 'H370'],
      ['ASRock Z690 Steel Legend', 'Z690'],
      ['MSI MAG B460M MORTAR', 'B460'],
      ['MSI B365M PRO-VH', 'B365'],
      // AMD continua.
      ['MSI B550M-A PRO (MS-7C96)', 'B550'],
      ['ASUS ROG STRIX X870E-E GAMING WIFI', 'X870E'],
    ];
    for (const [nome, chipset] of casos) expect(chipsetDaPlaca(placa(nome)), nome).toBe(chipset);
    expect(chipsetDaPlaca(placa('Dell 0K240Y', 'Intel B460'))).toBe('B460');
  });

  it('sem falso positivo: o número dentro de outro código não é chipset; W/Q ficam fora da tabela', () => {
    for (const nome of ['ABH510', 'H5100', 'XB4600', 'TH510M', 'HP 8767', 'MSI MS-7D25', 'Dell 0K240Y', 'Lenovo 3102', 'Z3901']) {
      expect(chipsetDaPlaca(placa(nome)), nome).toBeNull();
    }
    expect(chipsetDaPlaca(placa('ASUS Pro WS W680-ACE'))).toBeNull();
    expect(chipsetSemNotaDaPlaca(placa('ASUS Pro WS W680-ACE'))).toBe('W680');
    expect(chipsetSemNotaDaPlaca(placa('Fujitsu Q370M'))).toBe('Q370');
    expect(chipsetSemNotaDaPlaca(placa('Placa', 'W880'))).toBe('W880');
    expect(chipsetSemNotaDaPlaca(placa('MSI PRO B760M-A'))).toBeNull();
    expect(chipsetSemNotaDaPlaca(placa('Dell 0K240Y'))).toBeNull();
  });

  it('notaPlaca com a marca do processador: Intel com Intel dá nota; com a outra marca ou W/Q, sem nota', () => {
    expect(notaPlaca(placa('ASUS PRIME Z790-P'), { processador: 'Intel' })).toMatchObject({
      selo: 'medida',
      nota: 9200,
      explicacao: linhaDoChipset('Z790')?.frase,
      detalhes: [
        { rotulo: 'Chipset', valor: 'Z790' },
        { rotulo: 'Fator', valor: '0,92' },
      ],
    });
    expect(notaPlaca(placa('Gigabyte H110M-S2H'), { processador: 'Intel' }).nota).toBe(4000);
    expect(notaPlaca(placa('MSI B550M-A PRO'), { processador: 'Intel' })).toMatchObject({
      selo: 'sem-dado',
      explicacao: TEXTO_CHIPSET_OUTRA_MARCA,
      detalhes: [{ rotulo: 'Chipset', valor: 'B550 (AMD)' }],
    });
    expect(notaPlaca(placa('ASUS PRIME Z790-P'), { processador: 'AMD' })).toMatchObject({ selo: 'sem-dado', explicacao: TEXTO_CHIPSET_OUTRA_MARCA });
    expect(notaPlaca(placa('ASUS Pro WS W680-ACE'), { processador: 'Intel' })).toMatchObject({
      selo: 'sem-dado',
      explicacao: TEXTO_CHIPSET_SEM_NOTA,
      detalhes: [{ rotulo: 'Chipset', valor: 'W680' }],
    });
    expect(notaPlaca(placa('MSI B550M-A PRO'), { processador: 'AMD' }).nota).toBe(8200);
  });

  it('PC Intel de ponta a ponta: Z790 entra na nota; com chipset AMD, a placa sai da conta', () => {
    const pc = (nomePlaca: string) => ({
      ...specsExemplo,
      cpu: { tipo: 'cpu' as const, nome: 'Intel(R) Core(TM) i7-14700K', detalhes: {} },
      placa: placa(nomePlaca),
    });
    const comZ790 = notasDoPc(pc('MSI PRO Z790-A WIFI'), {}, { build: true }).find((n) => n.tipo === 'placa');
    expect(comZ790).toMatchObject({ selo: 'medida', nota: 9200 });
    const comB550 = notasDoPc(pc('MSI B550M-A PRO'), {}, { build: true }).find((n) => n.tipo === 'placa');
    expect(comB550?.selo).toBe('sem-dado');
  });

  it('a linha da placa no Meu PC e na boas-vindas', () => {
    expect(textoDaPlaca(placa('ASUS PRIME Z790-P'), 'Intel', 'falta')).toEqual({ texto: 'Chipset Z790', escolher: false });
    expect(textoDaPlaca(placa('MSI B550M-A PRO'), 'Intel', 'falta')).toEqual({
      texto: 'Chipset B550, de placa AMD: não combina com o processador Intel. Escolha o chipset certo.',
      escolher: true,
    });
    expect(textoDaPlaca(placa('ASUS Pro WS W680-ACE'), 'Intel', 'falta')).toEqual({
      texto: `Chipset W680. ${TEXTO_CHIPSET_SEM_NOTA}`,
      escolher: false,
    });
    expect(textoDaPlaca(placa('Dell 0K240Y'), 'Intel', 'falta')).toEqual({ texto: 'falta', escolher: true });
    expect(textoDaPlaca(placa('ASUS PRIME Z790-P'), null, 'falta')).toEqual({ texto: 'Chipset Z790', escolher: false });
    expect(textoDaPlaca(null, 'AMD', 'falta')).toEqual({ texto: 'falta', escolher: true });
  });

  it('as builds continuam válidas (chipset da tabela, da marca do processador; v1.3.0 trouxe as Intel)', () => {
    expect(BUILDS).toHaveLength(DEFS_BUILDS.length);
    for (const b of DEFS_BUILDS) {
      expect(linhaDoChipset(b.placa.chipset)?.marca, b.id).toBe(b.cpu.startsWith('intel-') ? 'Intel' : 'AMD');
    }
  });
});

describe('v1.1.0, revisão: placa-mãe', () => {
  it('formatos MX, MT, TM e D4 colados no chipset (Biostar, ASRock, ASRock Rack)', () => {
    const casos: [string, string][] = [
      ['BIOSTAR B760MX2-E D4', 'B760'],
      ['B760MX4', 'B760'],
      ['BIOSTAR B760MT-E', 'B760'],
      ['ASRock H610TM-ITX', 'H610'],
      ['ASRock Rack X570D4U-2L2T', 'X570'],
      ['BIOSTAR B550MX/E PRO', 'B550'],
    ];
    for (const [nome, chipset] of casos) expect(chipsetDaPlaca(placa(nome)), nome).toBe(chipset);
    expect(chipsetDaPlaca(placa('ASRock Rack W680D4U-1L'))).toBeNull();
    expect(chipsetSemNotaDaPlaca(placa('ASRock Rack W680D4U-1L'))).toBe('W680');
    expect(notaPlaca(placa('ASRock Rack W680D4U-1L'), { processador: 'Intel' })).toMatchObject({
      selo: 'sem-dado',
      explicacao: TEXTO_CHIPSET_SEM_NOTA,
    });
  });

  it('sem falso positivo nos nomes comuns e nos códigos', () => {
    const casos: [string, string | null][] = [
      ['ROG STRIX B550-F', 'B550'],
      ['PRIME Z790-P WIFI', 'Z790'],
      ['TUF GAMING B650-PLUS', 'B650'],
      ['H310CM-HDV', 'H310'],
      ['MS-7C96', null],
      ['ABH510', null],
      ['Z3901', null],
    ];
    for (const [nome, chipset] of casos) {
      expect(chipsetDaPlaca(placa(nome)), nome).toBe(chipset);
      expect(chipsetSemNotaDaPlaca(placa(nome)), nome).toBeNull();
    }
  });

  it('chipsets Intel conhecidos fora da tabela ficam sem nota, com texto que diz que não têm nota', () => {
    const estacao: [string, string][] = [
      ['ASUS WS C246 PRO', 'C246'],
      ['Supermicro C232', 'C232'],
      ['ASRock C246M WS', 'C246'],
    ];
    const fora: [string, string][] = [
      ['ASUS PRIME X299-A II', 'X299'],
      ['ASUS X99-A', 'X99'],
      ['ASUS Z97-A', 'Z97'],
      ['MSI H97 GAMING 3', 'H97'],
      ['Gigabyte GA-H81M-S2H', 'H81'],
      ['ASUS B85M-G', 'B85'],
      ['Gigabyte Z87X-UD3H', 'Z87'],
      ['ASRock H87 Pro4', 'H87'],
      ['Intel DQ87PG Q87', 'Q87'],
    ];
    for (const [nome, chipset] of [...estacao, ...fora]) {
      expect(chipsetDaPlaca(placa(nome)), nome).toBeNull();
      expect(chipsetSemNotaDaPlaca(placa(nome)), nome).toBe(chipset);
      const n = notaPlaca(placa(nome), { processador: 'Intel' });
      expect(n.selo, nome).toBe('sem-dado');
      expect(n.explicacao, nome).not.toBe(TEXTO_SEM_CHIPSET);
    }
    for (const [nome] of estacao) expect(notaPlaca(placa(nome), { processador: 'Intel' }).explicacao, nome).toBe(TEXTO_CHIPSET_SEM_NOTA);
    expect(textoDoChipsetSemNota('X299')).toBe(TEXTO_CHIPSET_FORA_DA_TABELA);
    expect(textoDoChipsetSemNota('Z97')).toBe(TEXTO_CHIPSET_FORA_DA_TABELA);
    expect(textoDoChipsetSemNota('Q87')).toBe(TEXTO_CHIPSET_SEM_NOTA);
    expect(TEXTO_CHIPSET_FORA_DA_TABELA).toContain('não tem nota');
    expect(notaPlaca(placa('ASUS Z97-A'), { processador: 'Intel' }).explicacao).toBe(TEXTO_CHIPSET_FORA_DA_TABELA);
    expect(textoDaPlaca(placa('ASUS PRIME X299-A II'), 'Intel', 'falta')).toEqual({
      texto: `Chipset X299. ${TEXTO_CHIPSET_FORA_DA_TABELA}`,
      escolher: false,
    });
    const pc = { ...specsExemplo, cpu: { tipo: 'cpu' as const, nome: 'Intel(R) Core(TM) i7-4790K CPU @ 4.00GHz', detalhes: {} }, placa: placa('ASUS Z97-A') };
    expect(avisoNotaIncompleta(notasDoPc(pc, {}, { build: true }))).toContain('esse chipset não tem nota');
  });

  it('chipset salvo da outra marca perde para o do nome quando o nome é da marca do processador', () => {
    expect(chipsetDaPlaca(placa('PRIME B460M-A', 'B550'), 'Intel')).toBe('B460');
    expect(chipsetDaPlaca(placa('MSI B550M-A PRO', 'Z790'), 'AMD')).toBe('B550');
    // Sem marca, ou com o salvo da marca certa, ou com o nome que não diz: vale o salvo.
    expect(chipsetDaPlaca(placa('PRIME B460M-A', 'B550'))).toBe('B550');
    expect(chipsetDaPlaca(placa('PRIME B460M-A', 'B560'), 'Intel')).toBe('B560');
    expect(chipsetDaPlaca(placa('Dell 0K240Y', 'B550'), 'Intel')).toBe('B550');
    expect(chipsetDaPlaca(placa('ASUS ROG STRIX B550-F', 'X570'), 'Intel')).toBe('X570');
    expect(notaPlaca(placa('PRIME B460M-A', 'B550'), { processador: 'Intel' })).toMatchObject({ selo: 'medida', nota: 5200 });
    expect(textoDaPlaca(placa('PRIME B460M-A', 'B550'), 'Intel', 'falta')).toEqual({ texto: 'Chipset B460', escolher: false });
  });

  it('o Select de chipset: só a marca do processador; sem marca, as duas (AMD primeiro) e o salvo fica', () => {
    expect(gruposDoSelectDeChipset('Intel').map((g) => g.marca)).toEqual(['Intel']);
    expect(gruposDoSelectDeChipset('AMD').map((g) => g.marca)).toEqual(['AMD']);
    const duas = gruposDoSelectDeChipset(null);
    expect(duas.map((g) => g.marca)).toEqual(['AMD', 'Intel']);
    expect(duas[0]?.chipsets).toEqual(chipsetsDaMarca('AMD'));
    expect(duas[1]?.chipsets).toEqual(chipsetsDaMarca('Intel'));
    expect(duas.flatMap((g) => g.chipsets)).toHaveLength(CHIPSETS.length);
    // O chipset salvo: sem marca, nunca descartado; com marca, só o da marca.
    expect(chipsetParaOSelect('Z790', null)).toBe('Z790');
    expect(chipsetParaOSelect('B550', null)).toBe('B550');
    expect(chipsetParaOSelect('Z790', 'Intel')).toBe('Z790');
    expect(chipsetParaOSelect('Z790', 'AMD')).toBeNull();
    expect(chipsetParaOSelect('W680', null)).toBeNull();
    expect(chipsetParaOSelect(null, null)).toBeNull();
  });
});
