import { describe, expect, it, vi } from 'vitest';
import { BASE, cpuPorId, discoPorId, gpuPorId, type BaseDePecas } from '../base';
import { DEFS_BUILDS, faixaDaNota, IDS_BUILDS_V130, specsDaBuild, type DefBuild } from '../builds';
import { calcularNotaGeral, NOTA_MAXIMA, ORDEM_NOTA, TEXTO_TEMPERATURA_REFERENCIA } from '../nota';
import {
  calcularBuildBlender,
  DEFS_BUILDS_BLENDER,
  ehDefBuildBlender,
  rankingBlender,
  textoFonteDasBuildsBlender,
  type BuildForaBlender,
} from './buildsBlender';
import { notasDoPcBlender } from './notaBlender';
import { TEXTO_IGPU_SEM_SUPORTE, TEXTO_POLARIS_SEM_SUPORTE, type BaseBlender } from './tipos';

/**
 * Base Blender SINTÉTICA (valores inventados pra teste, não vêm do Open Data), com ids reais da base
 * de peças e das builds do builds.json. Âncoras: CPU 1.600 e GPU 16.000.
 */
const BB: BaseBlender = {
  versao: '2026-12-10',
  versaoBlender: '4.5.0',
  snapshot: { arquivo: 'opendata-2026-12-10.jsonl', sha256: 'b'.repeat(64) },
  ancoras: { cpu: { id: 'topo-amd-ryzen-9-9950x3d2', valor: 1600 }, gpu: { id: 'geforce-rtx-5090', valor: 16000 } },
  cpus: {
    'topo-amd-ryzen-9-9950x3d2': { valor: 1600, amostra: 12, selo: 'fonte-unica', sistema: 'windows', nomeOpenData: 'AMD Ryzen 9 9950X3D2 16-Core Processor' },
    'amd-ryzen-threadripper-pro-9985wx': { valor: 6400, amostra: 2, selo: 'estimativa', sistema: 'windows', nomeOpenData: 'AMD Ryzen Threadripper PRO 9985WX 64-Cores' },
    'amd-ryzen-5-5600': { valor: 400, amostra: 30, selo: 'fonte-unica', sistema: 'windows', nomeOpenData: 'AMD Ryzen 5 5600 6-Core Processor' },
    'amd-ryzen-7-5700x': { valor: 500, amostra: 30, selo: 'fonte-unica', sistema: 'windows', nomeOpenData: 'AMD Ryzen 7 5700X 8-Core Processor' },
    'amd-ryzen-3-3200g': { valor: 100, amostra: 4, selo: 'estimativa', sistema: 'linux', nomeOpenData: 'AMD Ryzen 3 3200G with Radeon Vega Graphics' },
  },
  gpus: {
    'geforce-rtx-5090': { valor: 16000, amostra: 200, selo: 'fonte-unica', sistema: 'windows', nomeOpenData: 'NVIDIA GeForce RTX 5090', tipoDispositivo: 'OPTIX' },
    'geforce-rtx-3060-12gb': {
      valor: 4000,
      amostra: 50,
      selo: 'fonte-unica',
      sistema: 'windows',
      nomeOpenData: 'NVIDIA GeForce RTX 3060',
      tipoDispositivo: 'OPTIX',
      compartilhadaCom: ['geforce-rtx-3060-8gb'],
    },
    // Referência que nunca pode ser usada: a RX 580 está em semSuporteGpu.
    'amd-radeon-rx-580': { valor: 900, amostra: 9, selo: 'fonte-unica', sistema: 'windows', nomeOpenData: 'AMD Radeon RX 580', tipoDispositivo: 'HIP' },
  },
  semSuporteGpu: { 'radeon-vega-8-ryzen-3-3200g': TEXTO_IGPU_SEM_SUPORTE, 'amd-radeon-rx-580': TEXTO_POLARIS_SEM_SUPORTE },
};

/** Uma build da lista Clássica (builds.json): a que tem vídeo integrado e RX 580, pra testar a proteção. */
function def(id: string): DefBuild {
  const d = DEFS_BUILDS.find((x) => x.id === id);
  if (!d) throw new Error(`sem a build ${id}`);
  return d;
}

/** Uma build da lista Blender (builds-blender.json). */
function defBlender(id: string): DefBuild {
  const d = DEFS_BUILDS_BLENDER.find((x) => x.id === id);
  if (!d) throw new Error(`sem a build Blender ${id}`);
  return d;
}

function ehFora(b: ReturnType<typeof calcularBuildBlender>): b is BuildForaBlender {
  return 'motivo' in b;
}

const IDS_POLARIS = ['amd-radeon-rx-570', 'amd-radeon-rx-580', 'amd-radeon-rx-580-2048sp', 'amd-radeon-rx-590'];

describe('DEFS_BUILDS_BLENDER (builds-blender.json)', () => {
  it('16 builds, ids únicos, nenhuma com vídeo integrado nem placa RX 500', () => {
    expect(DEFS_BUILDS_BLENDER).toHaveLength(16);
    expect(new Set(DEFS_BUILDS_BLENDER.map((d) => d.id)).size).toBe(16);
    for (const d of DEFS_BUILDS_BLENDER) {
      expect(d.igpu, d.id).toBeUndefined();
      expect(d.gpu, d.id).toBeTruthy();
      expect(IDS_POLARIS, d.id).not.toContain(d.gpu);
    }
  });

  it('todo id existe na base de peças (CPU, placa de vídeo e disco) e as specs saem sem erro', () => {
    for (const d of DEFS_BUILDS_BLENDER) {
      expect(cpuPorId(d.cpu), `${d.id} cpu ${d.cpu}`).not.toBeNull();
      expect(gpuPorId(d.gpu), `${d.id} gpu ${d.gpu ?? ''}`).not.toBeNull();
      expect(discoPorId(d.disco), `${d.id} disco ${d.disco}`).not.toBeNull();
      expect(() => specsDaBuild(d), d.id).not.toThrow();
      // Placa de vídeo dedicada (não a iGPU da base).
      expect(specsDaBuild(d).gpu.nome, d.id).toBe(gpuPorId(d.gpu)?.nome);
    }
  });

  it('a escada da Clássica com as 4 trocas da decisão 3 (o resto igual, na mesma ordem)', () => {
    // As AM5 e Intel da 1.3.0 não entram no placar Blender (a base Blender não tem esses processadores).
    const classicas = DEFS_BUILDS.filter((d) => !IDS_BUILDS_V130.has(d.id));
    expect(classicas).toHaveLength(16);
    const trocas = new Map<number, Partial<DefBuild>>([
      // Básico (RX 6400) no lugar do vídeo integrado (o mesmo 3200G).
      [0, { id: 'basico-rx-6400', nome: 'Básico (RX 6400)', cpu: 'amd-ryzen-3-3200g', gpu: 'amd-radeon-rx-6400' }],
      // Básico com placa: Ryzen 3 2200G no lugar do 1200 (a mesma GTX 1050 Ti).
      [1, { id: 'basico-placa', nome: 'Básico com placa', cpu: 'amd-ryzen-3-2200g', gpu: 'geforce-gtx-1050-ti' }],
      // Entrada (GTX 1650) no lugar do 5600G com integrado (o mesmo 5600G).
      [2, { id: 'entrada-gtx-1650', nome: 'Entrada (GTX 1650)', cpu: 'amd-ryzen-5-5600g', gpu: 'geforce-gtx-1650' }],
      // Entrada com RX 5500 XT no lugar da RX 580 (o mesmo 2600).
      [4, { id: 'entrada', nome: 'Entrada', cpu: 'amd-ryzen-5-2600', gpu: 'amd-radeon-rx-5500-xt' }],
    ]);
    expect(DEFS_BUILDS[0]).toMatchObject({ id: 'basico-integrado', cpu: 'amd-ryzen-3-3200g' });
    expect(DEFS_BUILDS[1]).toMatchObject({ id: 'basico-placa', cpu: 'amd-ryzen-3-1200' });
    expect(DEFS_BUILDS[2]).toMatchObject({ id: 'entrada-integrado', cpu: 'amd-ryzen-5-5600g' });
    expect(DEFS_BUILDS[4]).toMatchObject({ id: 'entrada', gpu: 'amd-radeon-rx-580' });
    DEFS_BUILDS_BLENDER.forEach((d, i) => {
      const classica = classicas[i];
      const troca = trocas.get(i);
      if (troca) {
        expect(d, `troca ${i}`).toMatchObject(troca);
        // Nas trocas 1 e 4 só a peça trocada muda (o nome e o id ficam os da Clássica).
        if (i === 1 || i === 4) expect({ ...d, cpu: classica?.cpu, gpu: classica?.gpu }, `troca ${i}`).toEqual(classica);
        expect(d, `troca ${i}`).not.toEqual(classica);
        // Disco, RAM, placa-mãe e fonte ficam os da Clássica.
        expect({ disco: d.disco, ram: d.ram, placa: d.placa, fonte: d.fonte }, `troca ${i}`).toEqual({
          disco: classica?.disco,
          ram: classica?.ram,
          placa: classica?.placa,
          fonte: classica?.fonte,
        });
      } else {
        expect(d, `igual ${i}`).toEqual(classica);
      }
    });
  });

  it('a conferência da forma (a mesma do builds.ts)', () => {
    const certa = DEFS_BUILDS_BLENDER[0] as unknown as Record<string, unknown>;
    expect(DEFS_BUILDS_BLENDER.every(ehDefBuildBlender)).toBe(true);
    expect(DEFS_BUILDS.every(ehDefBuildBlender)).toBe(true);
    const ruins: unknown[] = [
      null,
      [],
      { ...certa, id: '' },
      { ...certa, nome: undefined },
      { ...certa, cpu: 3 },
      { ...certa, disco: '' },
      { ...certa, gpu: undefined }, // sem placa e sem iGPU
      { ...certa, igpu: 'radeon-vega-8-ryzen-3-3200g' }, // as duas
      { ...certa, gpu: '' },
      { ...certa, ram: { gb: 8, mts: 2666, pentes: 1, ddr: 'DDR3' } },
      { ...certa, ram: { gb: '8', mts: 2666, pentes: 1, ddr: 'DDR4' } },
      { ...certa, ram: { gb: 8, mts: '2666', pentes: 1, ddr: 'DDR4' } },
      { ...certa, ram: { gb: 8, mts: 2666, pentes: null, ddr: 'DDR4' } },
      { ...certa, placa: { nome: 'A320', chipset: 'X999' } },
      { ...certa, placa: { nome: '', chipset: 'A320' } },
      { ...certa, fonte: { watts: 400 } },
      { ...certa, fonte: { watts: Number.NaN, selo: '80 Plus' } },
    ];
    for (const r of ruins) expect(ehDefBuildBlender(r), JSON.stringify(r)).toBe(false);
    const { gpu, ...semGpu } = certa;
    expect(gpu).toBe('amd-radeon-rx-6400');
    expect(ehDefBuildBlender({ ...semGpu, igpu: 'radeon-vega-8-ryzen-3-3200g' })).toBe(true);
    expect(ehDefBuildBlender({ ...semGpu, igpu: '' })).toBe(false);
  });

  it('lista fora da forma: o módulo não carrega (conferência na carga)', async () => {
    vi.resetModules();
    vi.doMock('../../data/builds-blender.json', () => ({ default: [{ id: 'x' }] }));
    try {
      await expect(import('./buildsBlender')).rejects.toThrow('src/data/builds-blender.json não tem a forma das builds.');
    } finally {
      vi.doUnmock('../../data/builds-blender.json');
      vi.resetModules();
    }
  });
});

describe('calcularBuildBlender', () => {
  it('build com referência: as notas da bateria Blender com os valores da base e temperatura de referência', () => {
    const d = def('topo');
    const b = calcularBuildBlender(d, BB);
    if (ehFora(b)) throw new Error(b.motivo);
    const notas = notasDoPcBlender(specsDaBuild(d), {}, BB, { build: true });
    expect(b.notas).toEqual(notas);
    expect(b.notas.map((n) => n.tipo)).toEqual(ORDEM_NOTA);
    expect(b.nota).toBe(calcularNotaGeral(notas));
    expect(b.specs).toEqual(specsDaBuild(d));
    expect(b).toMatchObject({ id: 'topo', nome: d.nome, threadripper: false, acimaDoTopo: false, faixa: faixaDaNota(b.nota) });
    const t = Object.fromEntries(b.notas.map((n) => [n.tipo, n]));
    expect(t.cpu).toMatchObject({ nota: 10000, selo: 'pela-base' });
    expect(t.gpu).toMatchObject({ nota: 10000, selo: 'pela-base' });
    expect(t.cpu?.explicacao).not.toContain('a rodada não tem');
    expect(t.temperatura).toMatchObject({ nota: 5000, selo: 'referencia', explicacao: TEXTO_TEMPERATURA_REFERENCIA });
    expect(b.notas.some((n) => n.selo === 'sem-dado')).toBe(false);
  });

  it('a Threadripper passa do topo: faixa "acima"', () => {
    const b = calcularBuildBlender(def('threadripper'), BB);
    if (ehFora(b)) throw new Error(b.motivo);
    expect(b.threadripper).toBe(true);
    expect(b.nota).toBeGreaterThan(NOTA_MAXIMA);
    expect(b.acimaDoTopo).toBe(true);
    expect(b.faixa).toBe('acima');
  });

  it('vídeo integrado fica fora, mesmo com o processador na base Blender', () => {
    expect(calcularBuildBlender(def('basico-integrado'), BB)).toEqual({
      id: 'basico-integrado',
      nome: def('basico-integrado').nome,
      motivo: 'Vídeo integrado: sem suporte no Blender 4.5.',
    });
    // A Vega 7 do 5600G não está no mapa de sem suporte: fica fora do mesmo jeito.
    expect(calcularBuildBlender(def('entrada-integrado'), BB)).toMatchObject({ motivo: 'Vídeo integrado: sem suporte no Blender 4.5.' });
  });

  it('placa em semSuporteGpu: o motivo do mapa (antes de olhar a referência do processador e da placa)', () => {
    // Ryzen 5 2600 sem referência e RX 580 com referência: vale o motivo da placa.
    expect(calcularBuildBlender(def('entrada'), BB)).toEqual({ id: 'entrada', nome: def('entrada').nome, motivo: TEXTO_POLARIS_SEM_SUPORTE });
    const outroMotivo = { ...BB, semSuporteGpu: { 'amd-radeon-rx-580': 'Motivo inventado.' } };
    expect(calcularBuildBlender(def('entrada'), outroMotivo)).toMatchObject({ motivo: 'Motivo inventado.' });
  });

  it('CPU ou placa sem referência: fora, com o nome da peça (o processador primeiro)', () => {
    expect(calcularBuildBlender(def('medio'), BB)).toEqual({
      id: 'medio',
      nome: def('medio').nome,
      motivo: 'Sem referência do Blender 4.5 para o Radeon RX 6750 XT.',
    });
    // Ryzen 3 1200 e GTX 1050 Ti, os dois sem referência.
    expect(calcularBuildBlender(def('basico-placa'), BB)).toMatchObject({ motivo: 'Sem referência do Blender 4.5 para o Ryzen 3 1200.' });
    const semCpu = { ...BB, cpus: { ...BB.cpus } };
    delete semCpu.cpus['amd-ryzen-5-5600'];
    expect(calcularBuildBlender(def('medio-menos'), semCpu)).toMatchObject({ motivo: 'Sem referência do Blender 4.5 para o Ryzen 5 5600.' });
    const semGpu = { ...BB, gpus: { ...BB.gpus } };
    delete semGpu.gpus['geforce-rtx-3060-12gb'];
    expect(calcularBuildBlender(def('medio-menos'), semGpu)).toMatchObject({
      motivo: 'Sem referência do Blender 4.5 para o GeForce RTX 3060 12 GB.',
    });
  });

  it('usa a base de peças passada, não a BASE', () => {
    // Base de peças injetada (nome inventado) nas specs, no nome do motivo e nas notas.
    const base: BaseDePecas = {
      ...BASE,
      cpus: BASE.cpus.map((c) => (c.id === 'topo-amd-ryzen-9-9950x3d2' ? { ...c, nome: 'CPU Injetada' } : c)),
    };
    const b = calcularBuildBlender(def('topo'), BB, base);
    if (ehFora(b)) throw new Error(b.motivo);
    expect(b.specs.cpu.nome).toBe('CPU Injetada');
    expect(b.notas[0]?.explicacao).toContain('Média pública do CPU Injetada');
    expect(calcularBuildBlender(def('topo'), { ...BB, cpus: {} }, base)).toMatchObject({
      motivo: 'Sem referência do Blender 4.5 para o CPU Injetada.',
    });
  });

  it('id que não existe na base de peças: erro', () => {
    expect(() => calcularBuildBlender({ ...def('topo'), cpu: 'nao-existe' }, BB)).toThrow(/nao-existe/);
  });
});

describe('rankingBlender', () => {
  it('por padrão, a lista do builds-blender.json: com nota na ordem da lista; as outras fora, com o motivo', () => {
    const r = rankingBlender(BB);
    expect(r).toEqual(rankingBlender(BB, BASE, DEFS_BUILDS_BLENDER));
    expect(r.builds.map((b) => b.id)).toEqual(['medio-menos', 'topo', 'threadripper']);
    expect(r.fora).toHaveLength(DEFS_BUILDS_BLENDER.length - 3);
    expect(r.fora.map((f) => f.id)).toEqual(
      DEFS_BUILDS_BLENDER.map((d) => d.id).filter((id) => !['medio-menos', 'topo', 'threadripper'].includes(id)),
    );
    // As builds trocadas estão na lista; as da Clássica que saíram, não.
    expect(r.fora.map((f) => f.id)).toContain('basico-rx-6400');
    expect(r.fora.map((f) => f.id)).not.toContain('basico-integrado');
    expect(r.fora).toContainEqual({ id: 'basico-rx-6400', nome: 'Básico (RX 6400)', motivo: 'Sem referência do Blender 4.5 para o Radeon RX 6400.' });
    expect(r.fora).toContainEqual({ id: 'entrada', nome: defBlender('entrada').nome, motivo: 'Sem referência do Blender 4.5 para o Ryzen 5 2600.' });
    expect(r.fora).toContainEqual({ id: 'medio', nome: defBlender('medio').nome, motivo: 'Sem referência do Blender 4.5 para o Radeon RX 6750 XT.' });
    // Nenhuma fora por vídeo integrado nem por placa sem suporte.
    for (const f of r.fora) {
      expect(f.motivo, f.id).not.toBe('Vídeo integrado: sem suporte no Blender 4.5.');
      expect(f.motivo, f.id).not.toBe(TEXTO_POLARIS_SEM_SUPORTE);
    }
    // RTX 3060 pela base, referência compartilhada com a de 8 GB.
    expect(r.builds[0]?.notas.find((n) => n.tipo === 'gpu')?.avisos).toEqual([
      'O Open Data junta este modelo com outro parecido: a média vale para os dois.',
    ]);
  });

  it('com referência pra todas as peças, nenhuma build Blender fica fora (a Clássica perderia 4)', () => {
    const completa: BaseBlender = { ...BB, cpus: { ...BB.cpus }, gpus: { ...BB.gpus } };
    for (const d of [...DEFS_BUILDS_BLENDER, ...DEFS_BUILDS]) {
      completa.cpus[d.cpu] ??= { valor: 300, amostra: 10, selo: 'fonte-unica', sistema: 'windows', nomeOpenData: d.cpu };
      if (d.gpu && !(d.gpu in completa.gpus)) {
        completa.gpus[d.gpu] = { valor: 3000, amostra: 10, selo: 'fonte-unica', sistema: 'windows', nomeOpenData: d.gpu, tipoDispositivo: 'HIP' };
      }
    }
    const r = rankingBlender(completa);
    expect(r.fora).toEqual([]);
    expect(r.builds.map((b) => b.id)).toEqual(DEFS_BUILDS_BLENDER.map((d) => d.id));
    // A proteção continua valendo pra outra lista: os 3 de vídeo integrado (o AM5 é da 1.3.0) e a RX 580 ficam fora.
    const classica = rankingBlender(completa, BASE, DEFS_BUILDS);
    expect(classica.fora).toEqual([
      { id: 'basico-integrado', nome: def('basico-integrado').nome, motivo: 'Vídeo integrado: sem suporte no Blender 4.5.' },
      { id: 'entrada-integrado', nome: def('entrada-integrado').nome, motivo: 'Vídeo integrado: sem suporte no Blender 4.5.' },
      { id: 'entrada', nome: def('entrada').nome, motivo: TEXTO_POLARIS_SEM_SUPORTE },
      { id: 'am5-integrado', nome: def('am5-integrado').nome, motivo: 'Vídeo integrado: sem suporte no Blender 4.5.' },
    ]);
  });

  it('a ordem é a da lista dada, não a da nota', () => {
    const defs = [def('threadripper'), def('medio'), def('topo'), def('medio-menos')];
    const r = rankingBlender(BB, BASE, defs);
    expect(r.builds.map((b) => b.id)).toEqual(['threadripper', 'topo', 'medio-menos']);
    expect(r.fora.map((f) => f.id)).toEqual(['medio']);
    expect(rankingBlender(BB, BASE, [])).toEqual({ builds: [], fora: [] });
  });
});

describe('textoFonteDasBuildsBlender', () => {
  it('a data do snapshot', () => {
    expect(textoFonteDasBuildsBlender(BB)).toBe('Notas calculadas da base Blender (Open Data de 2026-12-10)');
    expect(textoFonteDasBuildsBlender({ ...BB, versao: '2027-03-01' })).toBe('Notas calculadas da base Blender (Open Data de 2027-03-01)');
  });
});
