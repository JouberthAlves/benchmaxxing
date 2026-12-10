/**
 * A base Blender versionada (`src/data/base/blender.json`), gerada pelo `scripts/gerar-base-blender.mjs`
 * do snapshot CC0 do Open Data (baixado à mão em 2026-12-10). Confere as regras que valem pra qualquer
 * snapshot: passa no validador, só tem peças da base de peças, as sem suporte estão no mapa, as âncoras
 * são as da regra e o ranking Blender põe cada build dentro ou fora com o motivo.
 */
import { describe, expect, it } from 'vitest';
import dados from '../../data/base/blender.json';
import { BASE, cpuPorId, gpuPorId } from '../base';
import { DEFS_BUILDS } from '../builds';
import { validarBaseBlender } from './baseBlender';
import { rankingBlender } from './buildsBlender';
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
    for (const i of BASE.igpus) expect(b.semSuporteGpu[i.id], i.id).toBe(TEXTO_IGPU_SEM_SUPORTE);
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

  it('ranking Blender: cada build dentro ou fora com motivo; vídeo integrado fora; Threadripper acima do topo', () => {
    const r = rankingBlender(base());
    expect(r.builds.length + r.fora.length).toBe(DEFS_BUILDS.length);
    for (const f of r.fora) expect(f.motivo, f.id).not.toBe('');
    for (const d of DEFS_BUILDS.filter((x) => x.igpu)) expect(r.fora.map((f) => f.id), d.id).toContain(d.id);
    const tr = r.builds.find((b) => b.threadripper);
    expect(tr?.faixa).toBe('acima');
    expect(tr?.acimaDoTopo).toBe(true);
  });
});
