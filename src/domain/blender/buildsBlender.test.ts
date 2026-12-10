import { describe, expect, it } from 'vitest';
import { BASE, type BaseDePecas } from '../base';
import { DEFS_BUILDS, faixaDaNota, specsDaBuild, type DefBuild } from '../builds';
import { calcularNotaGeral, NOTA_MAXIMA, ORDEM_NOTA, TEXTO_TEMPERATURA_REFERENCIA } from '../nota';
import { calcularBuildBlender, rankingBlender, textoFonteDasBuildsBlender, type BuildForaBlender } from './buildsBlender';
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
    'amd-ryzen-threadripper-pro-9985wx': { valor: 6400, amostra: 2, selo: 'estimativa', sistema: 'todos', nomeOpenData: 'AMD Ryzen Threadripper PRO 9985WX 64-Cores' },
    'amd-ryzen-5-5600': { valor: 400, amostra: 30, selo: 'fonte-unica', sistema: 'windows', nomeOpenData: 'AMD Ryzen 5 5600 6-Core Processor' },
    'amd-ryzen-7-5700x': { valor: 500, amostra: 30, selo: 'fonte-unica', sistema: 'windows', nomeOpenData: 'AMD Ryzen 7 5700X 8-Core Processor' },
    'amd-ryzen-3-3200g': { valor: 100, amostra: 4, selo: 'estimativa', sistema: 'todos', nomeOpenData: 'AMD Ryzen 3 3200G with Radeon Vega Graphics' },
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

function def(id: string): DefBuild {
  const d = DEFS_BUILDS.find((x) => x.id === id);
  if (!d) throw new Error(`sem a build ${id}`);
  return d;
}

function ehFora(b: ReturnType<typeof calcularBuildBlender>): b is BuildForaBlender {
  return 'motivo' in b;
}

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
  it('as builds com nota, na ordem do builds.json; as outras fora, com o motivo', () => {
    const r = rankingBlender(BB);
    expect(r.builds.map((b) => b.id)).toEqual(['medio-menos', 'topo', 'threadripper']);
    expect(r.fora).toHaveLength(DEFS_BUILDS.length - 3);
    expect(r.fora.map((f) => f.id)).toEqual(DEFS_BUILDS.map((d) => d.id).filter((id) => !['medio-menos', 'topo', 'threadripper'].includes(id)));
    expect(r.fora).toContainEqual({ id: 'entrada', nome: def('entrada').nome, motivo: TEXTO_POLARIS_SEM_SUPORTE });
    expect(r.fora).toContainEqual({ id: 'basico-integrado', nome: def('basico-integrado').nome, motivo: 'Vídeo integrado: sem suporte no Blender 4.5.' });
    expect(r.fora).toContainEqual({ id: 'medio', nome: def('medio').nome, motivo: 'Sem referência do Blender 4.5 para o Radeon RX 6750 XT.' });
    // RTX 3060 pela base, referência compartilhada com a de 8 GB.
    expect(r.builds[0]?.notas.find((n) => n.tipo === 'gpu')?.avisos).toEqual([
      'O Open Data junta este modelo com outro parecido: a média vale para os dois.',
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
