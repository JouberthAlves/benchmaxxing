import { describe, expect, it } from 'vitest';
import { BASE, cpuPorId, discoPorId, gpuPorId, igpuPorId } from './base';
import { BUILDS, DEFS_BUILDS, faixaDaNota, specsDaBuild, textoFonteDasBuilds } from './builds';
import { NOTA_MAXIMA, ORDEM_NOTA } from './nota';

describe('builds do ranking (builds.json)', () => {
  it('15 builds de PC comum e a Threadripper', () => {
    expect(DEFS_BUILDS).toHaveLength(16);
    expect(BUILDS.filter((b) => b.threadripper).map((b) => b.id)).toEqual(['threadripper']);
  });

  it('todo id existe na base', () => {
    for (const d of DEFS_BUILDS) {
      expect(cpuPorId(d.cpu), d.cpu).not.toBeNull();
      expect(discoPorId(d.disco), d.disco).not.toBeNull();
      if (d.gpu) expect(gpuPorId(d.gpu), d.gpu).not.toBeNull();
      if (d.igpu) expect(igpuPorId(d.igpu), d.igpu).not.toBeNull();
      expect(discoPorId(d.disco)?.classeMedia).toBeUndefined();
    }
  });

  it('a ordem por nota é a da lista (crescente)', () => {
    const notas = BUILDS.map((b) => b.nota);
    expect(notas).toEqual([...notas].sort((a, b) => a - b));
    expect(new Set(notas).size).toBe(notas.length);
  });

  it('a Threadripper passa de 10.000 ("acima"); a "Topo" fica entre 9.000 e 10.000', () => {
    const tr = BUILDS.find((b) => b.id === 'threadripper');
    expect(tr?.nota).toBeGreaterThan(NOTA_MAXIMA);
    expect(tr?.acimaDoTopo).toBe(true);
    expect(tr?.faixa).toBe('acima');
    const topo = BUILDS.find((b) => b.id === 'topo');
    expect(topo?.nota).toBeGreaterThan(9000);
    expect(topo?.nota).toBeLessThan(10000);
    expect(topo?.faixa).toBe('topo');
  });

  it('cada build tem as 7 notas; temperatura de referência (5.000); nenhuma peça sem dado', () => {
    for (const b of BUILDS) {
      expect(b.notas.map((n) => n.tipo)).toEqual(ORDEM_NOTA);
      expect(b.notas.find((n) => n.tipo === 'temperatura')).toMatchObject({ nota: 5000, selo: 'referencia' });
      expect(b.notas.some((n) => n.selo === 'sem-dado'), b.id).toBe(false);
    }
  });

  it('a build de vídeo integrado usa a iGPU (grupo de 2 pentes) e a fonte sem a parte da placa de vídeo', () => {
    const basico = BUILDS.find((b) => b.id === 'basico-integrado');
    expect(basico?.specs.gpu.baseId).toBe('radeon-vega-8-ryzen-3-3200g');
    expect(basico?.notas.find((n) => n.tipo === 'gpu')?.explicacao).toContain('Vídeo integrado');
    expect(basico?.notas.find((n) => n.tipo === 'fonte')?.explicacao).toContain('com o vídeo integrado');
  });

  it('faixa pela nota', () => {
    expect([3999, 4000, 5999, 6000, 7499, 7500, 8999, 9000].map((n) => faixaDaNota(n))).toEqual([
      'entrada',
      'médio',
      'médio',
      'alto',
      'alto',
      'entusiasta',
      'entusiasta',
      'topo',
    ]);
    expect(faixaDaNota(12000, true)).toBe('acima');
  });

  it('as peças da build no formato do perfil, com o baseId; o texto da fonte das notas', () => {
    const topo = DEFS_BUILDS.find((d) => d.id === 'topo');
    const specs = topo ? specsDaBuild(topo) : null;
    expect(specs?.cpu.baseId).toBe('topo-amd-ryzen-9-9950x3d2');
    expect(specs?.armazenamento[0]?.baseId).toBe('samsung-9100-pro-1tb');
    expect(specs?.ram).toEqual({ gb: 64, mhz: 6000, modulos: 2, ddr: 'DDR5' });
    expect(specs?.placa?.detalhes.chipset).toBe('X870E');
    expect(textoFonteDasBuilds()).toBe(`Notas calculadas da base de peças (versão ${BASE.versao})`);
  });

  it('id que não existe na base: erro', () => {
    const primeira = DEFS_BUILDS[0];
    if (!primeira) throw new Error('sem builds');
    expect(() => specsDaBuild({ ...primeira, cpu: 'nao-existe' })).toThrow(/nao-existe/);
  });
});
