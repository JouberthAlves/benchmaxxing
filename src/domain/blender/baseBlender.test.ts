import { describe, expect, it } from 'vitest';
import { referenciaCpu, referenciaGpu, textoFonteBlender, validarBaseBlender } from './baseBlender';
import { TEXTO_IGPU_SEM_SUPORTE, TEXTO_POLARIS_SEM_SUPORTE, type BaseBlender } from './tipos';

/**
 * Base Blender SINTÉTICA (valores inventados pra teste, não vêm do Open Data): os ids são peças reais
 * da base de peças.
 */
function baseSintetica(): BaseBlender {
  return {
    versao: '2026-12-10',
    versaoBlender: '4.5.0',
    snapshot: { arquivo: 'opendata-2026-12-10.jsonl', sha256: 'a'.repeat(64) },
    ancoras: { cpu: { id: 'topo-amd-ryzen-9-9950x3d2', valor: 1600 }, gpu: { id: 'geforce-rtx-5090', valor: 16000 } },
    cpus: {
      'topo-amd-ryzen-9-9950x3d2': { valor: 1600, amostra: 12, selo: 'fonte-unica', sistema: 'windows', nomeOpenData: 'AMD Ryzen 9 9950X3D2 16-Core Processor' },
      'amd-ryzen-7-5700x': { valor: 400, amostra: 5, selo: 'fonte-unica', sistema: 'windows', nomeOpenData: 'AMD Ryzen 7 5700X 8-Core Processor' },
      'amd-ryzen-3-3200g': { valor: 100, amostra: 4, selo: 'estimativa', sistema: 'linux', nomeOpenData: 'AMD Ryzen 3 3200G with Radeon Vega Graphics' },
    },
    gpus: {
      'geforce-rtx-5090': { valor: 16000, amostra: 200, selo: 'fonte-unica', sistema: 'windows', nomeOpenData: 'NVIDIA GeForce RTX 5090', tipoDispositivo: 'OPTIX' },
      'amd-radeon-rx-9060-xt-16gb': {
        valor: 4000,
        amostra: 1,
        selo: 'estimativa',
        sistema: 'windows',
        nomeOpenData: 'AMD Radeon RX 9060 XT',
        tipoDispositivo: 'HIP',
        compartilhadaCom: ['amd-radeon-rx-9060-xt-8gb'],
      },
    },
    semSuporteGpu: { 'radeon-vega-8-ryzen-3-3200g': TEXTO_IGPU_SEM_SUPORTE, 'amd-radeon-rx-580': TEXTO_POLARIS_SEM_SUPORTE },
  };
}

/** A base sintética com uma mudança (pra cada regra da validação ter um caso que quebra). */
function com(mudar: (b: Record<string, unknown>) => void): unknown {
  const b = JSON.parse(JSON.stringify(baseSintetica())) as Record<string, unknown>;
  mudar(b);
  return b;
}

type Obj = Record<string, Record<string, unknown>>;
const cpu5700x = (b: Record<string, unknown>) => (b.cpus as Obj)['amd-ryzen-7-5700x'] as Record<string, unknown>;
const gpu9060 = (b: Record<string, unknown>) => (b.gpus as Obj)['amd-radeon-rx-9060-xt-16gb'] as Record<string, unknown>;

function erroDe(dados: unknown): string | null {
  const r = validarBaseBlender(dados);
  return r.ok ? null : r.erro;
}

describe('validarBaseBlender', () => {
  it('base certa: ok, a mesma base', () => {
    const b = baseSintetica();
    const r = validarBaseBlender(b);
    expect(r).toEqual({ ok: true, base: b });
  });

  it('não é objeto', () => {
    for (const v of [null, undefined, 'base', 3, []]) expect(erroDe(v)).toBe('A base Blender não é um objeto.');
  });

  it('data do snapshot AAAA-MM-DD', () => {
    const erro = 'A base Blender não tem a data do snapshot (AAAA-MM-DD).';
    expect(erroDe(com((b) => (b.versao = '10/12/2026')))).toBe(erro);
    expect(erroDe(com((b) => (b.versao = '2026-12-10T00:00')))).toBe(erro);
    expect(erroDe(com((b) => delete b.versao))).toBe(erro);
  });

  it('versão do Blender tem de ser a 4.5.0', () => {
    expect(erroDe(com((b) => (b.versaoBlender = '5.2.0')))).toBe('A base Blender é do Blender 5.2.0; a bateria usa o 4.5.0.');
    // Sem a versão (ou sem ser texto): nada de "undefined" ou "[object Object]" na frase.
    const semVersao = 'A base Blender não diz a versão do Blender.';
    expect(erroDe(com((b) => delete b.versaoBlender))).toBe(semVersao);
    for (const v of [null, 450, { label: '4.5.0' }, '', '  ']) expect(erroDe(com((b) => (b.versaoBlender = v)))).toBe(semVersao);
  });

  it('snapshot com arquivo e SHA-256 em texto', () => {
    const erro = 'A base Blender não diz de que snapshot veio (arquivo e SHA-256).';
    expect(erroDe(com((b) => delete b.snapshot))).toBe(erro);
    expect(erroDe(com((b) => ((b.snapshot as Record<string, unknown>).arquivo = '')))).toBe(erro);
    expect(erroDe(com((b) => ((b.snapshot as Record<string, unknown>).sha256 = 42)))).toBe(erro);
  });

  it('listas de processadores e de placas de vídeo', () => {
    expect(erroDe(com((b) => (b.cpus = [])))).toBe('A base Blender não tem a lista de processadores.');
    expect(erroDe(com((b) => delete b.gpus))).toBe('A base Blender não tem a lista de placas de vídeo.');
  });

  it('referência: valor finito maior que 0', () => {
    const erro = 'Referência inválida do processador amd-ryzen-7-5700x: o valor tem de ser um número maior que 0.';
    for (const v of [0, -1, Number.NaN, Number.POSITIVE_INFINITY, '400']) {
      const b = baseSintetica();
      (b.cpus['amd-ryzen-7-5700x'] as unknown as Record<string, unknown>).valor = v;
      expect(erroDe(b)).toBe(erro);
    }
    expect(erroDe(com((b) => ((b.cpus as Obj)['amd-ryzen-7-5700x'] = null as unknown as Record<string, unknown>)))).toBe(
      'Referência inválida do processador amd-ryzen-7-5700x: não é um objeto.',
    );
  });

  it('referência: amostra inteira de 1 ou mais', () => {
    const erro = 'Referência inválida do processador amd-ryzen-7-5700x: a amostra tem de ser um inteiro de 1 ou mais.';
    for (const v of [0, 5.5, -5, '5']) expect(erroDe(com((b) => (cpu5700x(b).amostra = v)))).toBe(erro);
  });

  it('referência: selo coerente com a amostra (5 ou mais = fonte única; 1 a 4 = estimativa)', () => {
    expect(erroDe(com((b) => (cpu5700x(b).selo = 'estimativa')))).toBe(
      'Referência inválida do processador amd-ryzen-7-5700x: o selo não bate com a amostra (5 execuções).',
    );
    expect(erroDe(com((b) => Object.assign(cpu5700x(b), { amostra: 4 })))).toBe(
      'Referência inválida do processador amd-ryzen-7-5700x: o selo não bate com a amostra (4 execuções).',
    );
    expect(erroDe(com((b) => Object.assign(cpu5700x(b), { amostra: 4, selo: 'estimativa', sistema: 'windows' })))).toBeNull();
    expect(erroDe(com((b) => (gpu9060(b).selo = 'fonte-unica')))).toBe(
      'Referência inválida da placa de vídeo amd-radeon-rx-9060-xt-16gb: o selo não bate com a amostra (1 execução).',
    );
    expect(erroDe(com((b) => (cpu5700x(b).selo = 'firme')))).toMatch(/selo não bate/);
  });

  it('referência: sistema windows ou linux (todos, mac e outros: erro)', () => {
    const erro = 'Referência inválida do processador amd-ryzen-7-5700x: o sistema tem de ser windows ou linux.';
    // 'todos' era o sistema antigo (mistura de sistemas): não vale mais. Mac nunca entra.
    for (const v of ['todos', 'macos', 'darwin', 'Windows', 'LINUX', '', undefined, 1]) {
      expect(erroDe(com((b) => (cpu5700x(b).sistema = v))), String(v)).toBe(erro);
    }
    expect(erroDe(com((b) => (gpu9060(b).sistema = 'todos')))).toBe(
      'Referência inválida da placa de vídeo amd-radeon-rx-9060-xt-16gb: o sistema tem de ser windows ou linux.',
    );
    expect(erroDe(com((b) => (cpu5700x(b).sistema = 'linux')))).toBeNull();
    expect(erroDe(com((b) => (gpu9060(b).sistema = 'linux')))).toBeNull();
  });

  it('referência: qualquer amostra vale nos dois sistemas (sem o mínimo antigo de 5 pro Windows)', () => {
    for (const sistema of ['windows', 'linux']) {
      for (const amostra of [1, 4]) {
        expect(erroDe(com((b) => Object.assign(cpu5700x(b), { amostra, selo: 'estimativa', sistema }))), `${sistema} ${amostra}`).toBeNull();
        expect(erroDe(com((b) => Object.assign(gpu9060(b), { amostra, selo: 'estimativa', sistema }))), `${sistema} ${amostra}`).toBeNull();
      }
      for (const amostra of [5, 900]) {
        expect(erroDe(com((b) => Object.assign(cpu5700x(b), { amostra, selo: 'fonte-unica', sistema }))), `${sistema} ${amostra}`).toBeNull();
      }
    }
    // A base sintética já tem uma placa no Windows com 1 execução e um processador do Linux.
    const b = baseSintetica();
    expect(b.gpus['amd-radeon-rx-9060-xt-16gb']).toMatchObject({ sistema: 'windows', amostra: 1 });
    expect(b.cpus['amd-ryzen-3-3200g']).toMatchObject({ sistema: 'linux' });
    expect(erroDe(b)).toBeNull();
  });

  it('referência: nome no Open Data não vazio', () => {
    const erro = 'Referência inválida do processador amd-ryzen-7-5700x: falta o nome no Open Data.';
    for (const v of ['', '   ', undefined, 7]) expect(erroDe(com((b) => (cpu5700x(b).nomeOpenData = v)))).toBe(erro);
  });

  it('referência: compartilhadaCom só com textos', () => {
    const erro = 'Referência inválida da placa de vídeo amd-radeon-rx-9060-xt-16gb: compartilhadaCom tem de ser uma lista de textos.';
    expect(erroDe(com((b) => (gpu9060(b).compartilhadaCom = [1])))).toBe(erro);
    expect(erroDe(com((b) => (gpu9060(b).compartilhadaCom = 'amd-radeon-rx-9060-xt-8gb')))).toBe(erro);
    expect(erroDe(com((b) => (gpu9060(b).compartilhadaCom = [''])))).toBe(erro);
    expect(erroDe(com((b) => delete gpu9060(b).compartilhadaCom))).toBeNull();
  });

  it('GPU: tipo de dispositivo OPTIX, HIP ou ONEAPI (nunca CUDA); a CPU não precisa', () => {
    const erro = 'Referência inválida da placa de vídeo amd-radeon-rx-9060-xt-16gb: o tipo de dispositivo tem de ser OPTIX, HIP ou ONEAPI.';
    for (const v of ['CUDA', 'METAL', 'CPU', undefined]) expect(erroDe(com((b) => (gpu9060(b).tipoDispositivo = v)))).toBe(erro);
    for (const v of ['OPTIX', 'HIP', 'ONEAPI']) expect(erroDe(com((b) => (gpu9060(b).tipoDispositivo = v)))).toBeNull();
  });

  it('âncoras: existem nas listas com o mesmo valor', () => {
    expect(erroDe(com((b) => delete b.ancoras))).toBe('A base Blender não tem as âncoras.');
    expect(erroDe(com((b) => ((b.ancoras as Obj).cpu = { id: 'nao-existe', valor: 1600 })))).toBe(
      'A âncora de CPU (nao-existe) não está nos processadores da base Blender.',
    );
    // A âncora de GPU tem de estar nas GPUs, não nas CPUs.
    expect(erroDe(com((b) => ((b.ancoras as Obj).gpu = { id: 'amd-ryzen-7-5700x', valor: 400 })))).toBe(
      'A âncora de GPU (amd-ryzen-7-5700x) não está nas placas de vídeo da base Blender.',
    );
    expect(erroDe(com((b) => ((b.ancoras as Obj).cpu = { id: 'topo-amd-ryzen-9-9950x3d2', valor: 1601 })))).toBe(
      'A âncora de CPU (topo-amd-ryzen-9-9950x3d2) tem valor diferente da referência dela.',
    );
    expect(erroDe(com((b) => ((b.ancoras as Obj).gpu = { id: 'geforce-rtx-5090', valor: 15999 })))).toBe(
      'A âncora de GPU (geforce-rtx-5090) tem valor diferente da referência dela.',
    );
    expect(erroDe(com((b) => ((b.ancoras as Obj).gpu = { id: 'geforce-rtx-5090' })))).toBe(
      'A âncora de GPU da base Blender não tem id e valor.',
    );
    // "toString" e "__proto__" não são referências (nada de pegar o protótipo do objeto; sem o
    // Object.hasOwn, "__proto__" acharia o Object.prototype e cairia na mensagem do valor diferente).
    expect(erroDe(com((b) => ((b.ancoras as Obj).cpu = { id: 'toString', valor: 1 })))).toBe(
      'A âncora de CPU (toString) não está nos processadores da base Blender.',
    );
    expect(erroDe(com((b) => ((b.ancoras as Obj).cpu = { id: '__proto__', valor: 1 })))).toBe(
      'A âncora de CPU (__proto__) não está nos processadores da base Blender.',
    );
  });

  it('semSuporteGpu só com textos', () => {
    const erro = 'A lista de placas sem suporte (semSuporteGpu) tem de ter só textos.';
    expect(erroDe(com((b) => delete b.semSuporteGpu))).toBe(erro);
    expect(erroDe(com((b) => ((b.semSuporteGpu as Record<string, unknown>)['amd-radeon-rx-580'] = true)))).toBe(erro);
    expect(erroDe(com((b) => ((b.semSuporteGpu as Record<string, unknown>)['amd-radeon-rx-580'] = '')))).toBe(erro);
    // Lista (array) de textos não é o mapa id → motivo.
    expect(erroDe(com((b) => (b.semSuporteGpu = [TEXTO_POLARIS_SEM_SUPORTE])))).toBe(erro);
    expect(erroDe(com((b) => (b.semSuporteGpu = {})))).toBeNull();
  });

  it('diz o primeiro problema achado (versão do Blender, depois a data, depois as referências)', () => {
    const dados = com((b) => {
      b.versao = 'ontem';
      cpu5700x(b).valor = 0;
    });
    expect(erroDe(dados)).toBe('A base Blender não tem a data do snapshot (AAAA-MM-DD).');
    const duas = com((b) => {
      b.versao = 'x';
      b.versaoBlender = '5.2.0';
    });
    expect(erroDe(duas)).toBe('A base Blender é do Blender 5.2.0; a bateria usa o 4.5.0.');
  });
});

describe('referências e texto da fonte', () => {
  const b = baseSintetica();

  it('referência pelo id da base de peças; sem id ou fora da base: null', () => {
    expect(referenciaCpu(b, 'amd-ryzen-7-5700x')?.valor).toBe(400);
    expect(referenciaCpu(b, 'geforce-rtx-5090')).toBeNull();
    expect(referenciaCpu(b, undefined)).toBeNull();
    expect(referenciaCpu(b, 'toString')).toBeNull();
    expect(referenciaGpu(b, 'amd-radeon-rx-9060-xt-16gb')).toMatchObject({ valor: 4000, tipoDispositivo: 'HIP' });
    expect(referenciaGpu(b, 'amd-ryzen-7-5700x')).toBeNull();
    expect(referenciaGpu(b, '')).toBeNull();
    expect(referenciaGpu(b, 'constructor')).toBeNull();
  });

  it('textoFonteBlender', () => {
    expect(textoFonteBlender(b)).toBe('Blender 4.5.0 · Open Data de 2026-12-10 (CC0)');
    expect(textoFonteBlender({ ...b, versao: '2027-01-02' })).toBe('Blender 4.5.0 · Open Data de 2027-01-02 (CC0)');
  });
});
