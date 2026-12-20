/**
 * A base Blender versionada (`src/data/base/blender.json`), gerada pelo `scripts/gerar-base-blender.mjs`
 * do snapshot CC0 do Open Data (baixado à mão em 2026-12-10). Confere as regras que valem pra qualquer
 * snapshot: passa no validador, só tem peças da base de peças, as sem suporte estão no mapa, as âncoras
 * são as da regra e as 16 builds do ranking Blender têm referência.
 */
import { describe, expect, it } from 'vitest';
import dados from '../../data/base/blender.json';
import { BASE, cpuPorId, gpuPorId } from '../base';
import { DEFS_BUILDS, IDS_BUILDS_V130 } from '../builds';
import { validarBaseBlender } from './baseBlender';
import { DEFS_BUILDS_BLENDER, rankingBlender } from './buildsBlender';
import { TEXTO_IGPU_SEM_SUPORTE, TEXTO_POLARIS_SEM_SUPORTE, VERSAO_BLENDER, type BaseBlender } from './tipos';

const IDS_POLARIS = ['amd-radeon-rx-570', 'amd-radeon-rx-580', 'amd-radeon-rx-580-2048sp', 'amd-radeon-rx-590'];

function base(): BaseBlender {
  const v = validarBaseBlender(dados);
  if (!v.ok) throw new Error(v.erro);
  return v.base;
}

describe('base Blender versionada', () => {
  it('passa no validador, é do Blender 4.5.0 e diz de onde veio', () => {
    const b = base();
    expect(b.versaoBlender).toBe(VERSAO_BLENDER);
    expect(b.versao).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(b.snapshot.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect(b.snapshot.arquivo).not.toBe('');
  });

  it('só tem peças da base de peças, e as GPUs no backend do fabricante', () => {
    const b = base();
    for (const id of Object.keys(b.cpus)) expect(cpuPorId(id), id).not.toBeNull();
    const backend: Record<string, string> = { NVIDIA: 'OPTIX', AMD: 'HIP', Intel: 'ONEAPI' };
    for (const [id, ref] of Object.entries(b.gpus)) {
      const gpu = gpuPorId(id);
      expect(gpu, id).not.toBeNull();
      expect(ref.tipoDispositivo, id).toBe(backend[gpu?.fabricante ?? '']);
    }
  });

  it('as placas sem suporte no 4.5 estão no mapa (e não ganham referência); as outras têm referência', () => {
    const b = base();
    // As iGPUs AMD (Vega) estão no mapa; v1.0.0: as Intel não (a nota diz "só placa dedicada"); v1.1.0:
    // as AMD RDNA (AM5) também não.
    for (const i of BASE.igpus) {
      if (i.id.startsWith('intel-') || i.rdna) expect(b.semSuporteGpu[i.id], i.id).toBeUndefined();
      else expect(b.semSuporteGpu[i.id], i.id).toBe(TEXTO_IGPU_SEM_SUPORTE);
    }
    for (const id of IDS_POLARIS) {
      expect(b.semSuporteGpu[id], id).toBe(TEXTO_POLARIS_SEM_SUPORTE);
      expect(b.gpus[id], id).toBeUndefined();
    }
    // Toda placa dedicada com suporte tem pelo menos uma execução no Open Data.
    for (const g of BASE.gpus) if (!IDS_POLARIS.includes(g.id)) expect(b.gpus[g.id], g.id).toBeDefined();
  });

  it('âncoras pela regra: CPU de PC comum com fonte única de maior valor; GPU = RTX 5090', () => {
    const b = base();
    expect(b.ancoras.gpu.id).toBe('geforce-rtx-5090');
    const comuns = Object.entries(b.cpus).filter(([id, r]) => !cpuPorId(id)?.threadripper && r.selo === 'fonte-unica');
    const maior = comuns.reduce((a, c) => (c[1].valor > a[1].valor ? c : a));
    expect(b.ancoras.cpu).toEqual({ id: maior[0], valor: maior[1].valor });
  });

  it('peças que o Open Data não separa dividem a mesma referência', () => {
    const b = base();
    const a = b.gpus['amd-radeon-rx-9060-xt-16gb'];
    const c = b.gpus['amd-radeon-rx-9060-xt-8gb'];
    expect(a?.valor).toBe(c?.valor);
    expect(a?.compartilhadaCom).toEqual(['amd-radeon-rx-9060-xt-8gb']);
    expect(c?.compartilhadaCom).toEqual(['amd-radeon-rx-9060-xt-16gb']);
  });

  it('ranking Blender (builds-blender.json): as 16 builds entram, nenhuma fica de fora; Threadripper acima do topo', () => {
    const r = rankingBlender(base());
    expect(r.fora).toEqual([]);
    expect(r.builds.map((b) => b.id)).toEqual(DEFS_BUILDS_BLENDER.map((d) => d.id));
    // Mesma escada da Clássica sem as AM5 e Intel da 1.3.0: mesmo número de builds.
    expect(r.builds).toHaveLength(DEFS_BUILDS.filter((d) => !IDS_BUILDS_V130.has(d.id)).length);
    const tr = r.builds.find((b) => b.threadripper);
    expect(tr?.faixa).toBe('acima');
    expect(tr?.acimaDoTopo).toBe(true);
  });
});
