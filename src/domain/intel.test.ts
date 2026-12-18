/**
 * v1.0.0: processadores Intel na base de peças (spec "v1.0.0: processadores Intel na base"). Confere o
 * base.json versionado: a forma de cada Intel, as medianas e os selos que saíram das fontes verificadas,
 * o casamento com os nomes reais do Windows, o CPU sem CPU-Z, a iGPU Intel, os avisos com o TjMax da
 * Intel e os candidatos de upgrade pelo soquete.
 */
import { describe, expect, it } from 'vitest';
import { specsExemplo } from '../data/exemplo';
import {
  acharCpu,
  acharIgpu,
  BASE,
  cpuPorId,
  cpusDaBase,
  ehNomeDeIgpu,
  gpusDaBase,
  igpuPorId,
  metricaPrincipal,
  soqueteTrocavel,
  type PecaBaseCpu,
} from './base';
import { entradaDosAvisos } from './avisos/entrada';
import { sinalLimiteCpu } from './avisos/sinais';
import { textoIgpuDaBase, suporteGpuBlender } from './blender/suporte';
import { TEXTO_IGPU_FORA_DA_BASE, TEXTO_IGPU_SEM_SUPORTE } from './blender/tipos';
import { AVISO_ONZE_EM_PLACA_400, candidatosDeUpgrade } from './ia/candidatos';
import {
  avisoNotaIncompleta,
  notaCpu,
  notaGpu,
  notaPlaca,
  notasDoPc,
  notaTemperatura,
  pecasNaBase,
  marcaDoProcessador,
  processadorIntel,
  TEXTO_CHIPSET_OUTRA_MARCA,
  TEXTO_CHIPSET_SEM_NOTA,
  TEXTO_SEM_CHIPSET,
} from './nota';
import { buscarNaBase, detalheDaPecaBase, pecasSimilares } from './pecas';
import type { Peca, Rodada, SpecsPerfil } from './tipos';

const intel = BASE.cpus.filter((c) => c.id.startsWith('intel-'));
const igpusIntel = BASE.igpus.filter((i) => i.id.startsWith('intel-'));

function cpu(id: string): PecaBaseCpu {
  const c = cpuPorId(id);
  if (!c) throw new Error(`${id} não está na base`);
  return c;
}

/** O PC de exemplo com outro processador (e, se pedido, só o vídeo integrado). */
function pcCom(nomeCpu: string, baseId?: string, nomeGpu?: string): SpecsPerfil {
  return {
    ...specsExemplo,
    cpu: { tipo: 'cpu', nome: nomeCpu, detalhes: {}, ...(baseId ? { baseId } : {}) },
    ...(nomeGpu ? { gpu: { tipo: 'gpu' as const, nome: nomeGpu, detalhes: {} } } : {}),
  };
}

describe('v1.0.0: os Intel no base.json versionado', () => {
  // v1.1.0: o validador do CPU-Z entra nos LGA1851 (68 com single e multi, 72 com algum) e o 285K ganha FurMark.
  it('337 processadores (os 339 da pesquisa menos os 2 sem ficha), 68 com single e multi; 258 iGPUs, 71 com FurMark', () => {
    expect(intel).toHaveLength(337);
    expect(intel.filter((c) => c.metricas.cpuzSingle && c.metricas.cpuzMulti)).toHaveLength(68);
    expect(intel.filter((c) => Object.keys(c.metricas).length > 0)).toHaveLength(72);
    expect(igpusIntel).toHaveLength(258);
    expect(igpusIntel.filter((i) => i.metricas.furmark)).toHaveLength(71);
    // v1.1.0: os 93 Ryzen de antes e os 93 AM5 novos.
    expect(BASE.cpus.filter((c) => !c.id.startsWith('intel-'))).toHaveLength(186);
    expect(intel.some((c) => c.nome === 'Core i3-7120' || c.nome === 'Core i3-7320T')).toBe(false);
  });

  it('a forma de cada Intel: id, nome, apelidos do Windows, soquete, núcleos P+E, TjMax e TDP, iGPU do próprio CPU', () => {
    const soquetes = new Set(['LGA1151', 'LGA1151 v2', 'LGA1200', 'LGA1700', 'LGA1851', 'LGA2066', 'LGA2011-v3', '']);
    for (const c of intel) {
      expect(c.id, c.nome).toBe(`intel-${c.nome.toLowerCase().replace(/^intel /, '').replace(/[^a-z0-9]+/g, '-')}`);
      expect(c.nome, c.id).toMatch(/^(Core|Pentium|Celeron|Intel Processor) /);
      expect(c.apelidos.length, c.id).toBeGreaterThan(0);
      expect(soquetes.has(c.soquete) || c.soquete.startsWith('FCBGA'), `${c.id}: ${c.soquete}`).toBe(true);
      expect(c.nucleos, c.id).toBeGreaterThan(0);
      expect(c.threads, c.id).toBeGreaterThanOrEqual(c.nucleos);
      if (c.tjmaxC !== undefined) expect([80, 82, 84, 85, 86, 88, 90, 92, 94, 95, 98, 99, 100, 102, 105]).toContain(c.tjmaxC);
      if (c.tdpW !== undefined) expect(c.tdpW, c.id).toBeGreaterThan(0);
      expect(c.threadripper).toBeUndefined();
      if (c.igpuId) {
        const i = igpuPorId(c.igpuId);
        expect(i?.cpu, c.id).toBe(c.nome);
        expect(i?.apelidos[0], c.id).toMatch(/^Intel\(R\) /);
        expect(ehNomeDeIgpu(i?.apelidos[0] ?? ''), c.id).toBe(true);
      }
      // Selo pela regra da base: 3+ fontes firme, 1 fonte única, 2 estimativa.
      for (const m of Object.values(c.metricas)) {
        expect(m.selo, c.id).toBe(m.fontes >= 3 ? 'firme' : m.fontes === 1 ? 'fonte-unica' : 'estimativa');
      }
    }
    // Toda iGPU Intel é de um CPU Intel da base, com o FurMark como estimativa (como as da AMD).
    for (const i of igpusIntel) {
      expect(intel.some((c) => c.igpuId === i.id), i.id).toBe(true);
      if (i.metricas.furmark) expect(i.metricas.furmark).toMatchObject({ selo: 'estimativa', fontes: 1 });
    }
  });

  it('os ajustes dos verificadores: TDP dos Kaby Lake-G, TjMax 88 do G5400T, LGA1151 v2 na 8ª/9ª, 6ª geração sem TjMax', () => {
    expect(cpu('intel-core-i7-8705g').tdpW).toBe(65);
    expect(cpu('intel-core-i5-8305g').tdpW).toBe(65);
    expect(cpu('intel-core-i7-8709g').tdpW).toBe(100);
    expect(cpu('intel-core-i7-8706g').tdpW).toBeUndefined();
    expect(cpu('intel-pentium-gold-g5400t').tjmaxC).toBe(88);
    expect(cpu('intel-core-i7-8700k').soquete).toBe('LGA1151 v2');
    expect(cpu('intel-core-i7-7700k').soquete).toBe('LGA1151');
    expect(cpu('intel-core-i7-6700k').tjmaxC).toBeUndefined();
    expect(cpu('intel-core-i5-6585r').soquete).toBe('');
    expect(cpu('intel-core-i9-14900k')).toMatchObject({ nucleos: 24, threads: 32, tjmaxC: 100, tdpW: 125, soquete: 'LGA1700' });
    expect(cpu('intel-core-ultra-9-285k')).toMatchObject({ nucleos: 24, threads: 24, tjmaxC: 105, soquete: 'LGA1851' });
    expect(cpu('intel-core-i9-12900ks').tjmaxC).toBe(90);
  });

  it('medianas e selos das fontes verificadas (bloqueado não conta; mesmo veículo conta uma vez)', () => {
    const m = (id: string) => cpu(id).metricas;
    // smartPC사랑 bloqueado: LanOC + AUTOBUY (as contas do verificador intel-8-9).
    expect(m('intel-core-i7-8700k')).toEqual({
      cpuzSingle: { valor: 522.45, selo: 'estimativa', fontes: 2 },
      cpuzMulti: { valor: 3864.7, selo: 'estimativa', fontes: 2 },
    });
    // KOCPC nova + LanOC + Comptoir: 3 fontes.
    expect(m('intel-core-i9-9900k').cpuzSingle).toEqual({ valor: 574.4, selo: 'firme', fontes: 3 });
    expect(m('intel-core-i9-9900k').cpuzMulti).toEqual({ valor: 5713, selo: 'firme', fontes: 3 });
    // AUTOBUY, LanOC e o Comptoir novo.
    expect(m('intel-core-i5-13600k').cpuzSingle).toMatchObject({ selo: 'firme', fontes: 3 });
    // O LanOC dos 14ª ("stock não confirmado") fica fora: só o Comptoir.
    expect(m('intel-core-i9-14900k').cpuzSingle).toEqual({ valor: 908, selo: 'fonte-unica', fontes: 1 });
    // A referência da CPUID conta uma vez; AUTOBUY e PChome com memória acima da especificação, não.
    // v1.1.0: mais o CPU-Z Validator (890 e 18375), uma fonte.
    expect(m('intel-core-ultra-9-285k').cpuzSingle).toEqual({ valor: 894, selo: 'estimativa', fontes: 2 });
    expect(m('intel-core-ultra-9-285k').cpuzMulti).toEqual({ valor: 18615, selo: 'estimativa', fontes: 2 });
    // IT之家 + as duas capturas do fórum ZOL (pessoas diferentes) + a OFweek; v1.1.0: + o validador (V3).
    expect(m('intel-core-ultra-5-250k-plus').cpuzSingle).toEqual({ valor: 844, selo: 'firme', fontes: 5 });
    expect(m('intel-core-ultra-5-250k-plus').cpuzMulti).toMatchObject({ valor: 13728.7, selo: 'firme', fontes: 3 });
    // O CPU-Z Validator é uma fonte (os envios são a amostra), como na base AMD; a CPUID é outra.
    expect(m('intel-core-i5-6400').cpuzSingle).toEqual({ valor: 348, selo: 'fonte-unica', fontes: 1, amostra: 3 });
    expect(m('intel-core-i7-6700k').cpuzSingle).toEqual({ valor: 443, selo: 'estimativa', fontes: 2, amostra: 3 });
    // O i7-10700 só tinha o PDF bloqueado: fica sem CPU-Z.
    expect(m('intel-core-i7-10700')).toEqual({});
    // Envio de Linux/Mesa do i5-8500 excluído: a mediana do FurMark vai de 309,5 para 291.
    expect(igpuPorId(cpu('intel-core-i5-8500').igpuId)?.metricas.furmark).toEqual({ valor: 291, selo: 'estimativa', fontes: 1, amostra: 5 });
  });

  it('as âncoras continuam as dos Ryzen (o single do 14900K e o multi do 270K Plus passam delas)', () => {
    expect(BASE.ancoras.cpuzSingle).toEqual({ id: 'topo-amd-ryzen-9-9950x3d', valor: 869 });
    expect(BASE.ancoras.cpuzMulti).toEqual({ id: 'topo-amd-ryzen-9-9950x3d2', valor: 17182 });
    const topo = notaCpu({ cpu: cpu('intel-core-ultra-7-270k-plus'), modelo: 'x', build: true });
    expect(topo.nota).toBeGreaterThan(10000);
  });
});

describe('v1.0.0: casamento dos nomes reais do Windows e do CPU-Z', () => {
  it.each([
    ['Intel(R) Core(TM) i7-8700K CPU @ 3.70GHz', 'intel-core-i7-8700k'],
    ['Intel(R) Core(TM) Ultra 7 265K', 'intel-core-ultra-7-265k'],
    ['Intel(R) Core(TM) Ultra 7 265KF', 'intel-core-ultra-7-265kf'],
    ['Intel(R) Core(TM) Ultra 7 270K Plus', 'intel-core-ultra-7-270k-plus'],
    ['12th Gen Intel(R) Core(TM) i5-12400F', 'intel-core-i5-12400f'],
    ['12th Gen Intel(R) Core(TM) i5-12400', 'intel-core-i5-12400'],
    ['13th Gen Intel(R) Core(TM) i9-13900K', 'intel-core-i9-13900k'],
    ['Intel(R) Core(TM) i9-14900K', 'intel-core-i9-14900k'],
    ['11th Gen Intel(R) Core(TM) i9-11900K @ 3.50GHz', 'intel-core-i9-11900k'],
    ['Intel(R) Core(TM) i5-10400F CPU @ 2.90GHz', 'intel-core-i5-10400f'],
    ['Intel(R) Core(TM) i5-6500 CPU @ 3.20GHz', 'intel-core-i5-6500'],
    ['Intel(R) Core(TM) i9-10980XE CPU @ 3.00GHz', 'intel-core-i9-10980xe'],
    ['Intel(R) Pentium(R) CPU G4560 @ 3.50GHz', 'intel-pentium-g4560'],
    ['Intel(R) Pentium(R) Gold G5400 CPU @ 3.70GHz', 'intel-pentium-gold-g5400'],
    ['Intel(R) Celeron(R) N5095 @ 2.00GHz', 'intel-celeron-n5095'],
    ['Intel(R) Celeron(R) J4125 CPU @ 2.00GHz', 'intel-celeron-j4125'],
    ['Intel(R) 300', 'intel-processor-300'],
    ['Intel(R) Core(TM) 5 120F', 'intel-core-5-120f'],
    ['Intel® Core™ i5-6585R CPU @ 2.80GHz', 'intel-core-i5-6585r'],
    // O Windows às vezes deixa espaços no fim e duplos no meio.
    ['Intel(R) Core(TM) i7-8700  CPU @ 3.20GHz   ', 'intel-core-i7-8700'],
    // O nome que o CPU-Z e o HWiNFO mostram.
    ['Intel Core i5-12400F', 'intel-core-i5-12400f'],
    ['Intel Core Ultra 5 245K', 'intel-core-ultra-5-245k'],
  ])('%s → %s', (lido, id) => {
    expect(acharCpu(lido)?.id).toBe(id);
  });

  it('todo nome do Windows da pesquisa casa com a própria peça', () => {
    for (const c of intel) for (const a of c.apelidos) expect(acharCpu(a)?.id, a).toBe(c.id);
  });

  it('o sufixo é outro modelo (F, K, KF, T, Plus); fora da base e os Ryzen continuam como antes', () => {
    expect(acharCpu('12th Gen Intel(R) Core(TM) i5-12400T')?.id).toBe('intel-core-i5-12400t');
    expect(acharCpu('Intel(R) Core(TM) i7-8700K CPU @ 3.70GHz')?.id).not.toBe('intel-core-i7-8700');
    expect(acharCpu('Intel(R) Core(TM) Ultra 7 270K')).toBeNull();
    expect(acharCpu('Intel(R) Core(TM) Ultra 5 250KF Plus')?.id).toBe('intel-core-ultra-5-250kf-plus');
    expect(acharCpu('Intel(R) Xeon(R) W-2295 CPU @ 3.00GHz')).toBeNull();
    expect(acharCpu('Intel(R) Core(TM) i7-1165G7 @ 2.80GHz')).toBeNull();
    expect(acharCpu('AMD Ryzen 7 5700X 8-Core Processor')?.id).toBe('amd-ryzen-7-5700x');
    expect(acharCpu('AMD Ryzen 5 5600X 6-Core Processor')?.id).toBe('amd-ryzen-5-5600x');
  });

  it('a busca do Meu PC acha com ou sem hífen', () => {
    const ids = (t: string) => buscarNaBase(cpusDaBase(), t).map((c) => c.id);
    expect(ids('i5 12400f')).toEqual(['intel-core-i5-12400f']);
    expect(ids('i5-12400F')).toEqual(['intel-core-i5-12400f']);
    expect(ids('Ultra 7 265K')).toContain('intel-core-ultra-7-265k');
    expect(ids('LGA1151 v2').length).toBeGreaterThan(30);
    expect(buscarNaBase(gpusDaBase(), 'uhd graphics 770').length).toBeGreaterThan(10);
  });
});

describe('v1.0.0: processador sem CPU-Z na base', () => {
  const semCpuZ = cpu('intel-core-i5-12400');

  it('a nota usa o que a rodada mediu, sem a linha "vs média"; sem medição, sem dado (sem quebrar)', () => {
    expect(semCpuZ.metricas).toEqual({});
    const medida = notaCpu({ single: 700, multi: 5100, cpu: semCpuZ, modelo: semCpuZ.nome });
    expect(medida.selo).toBe('medida');
    expect(medida.nota).toBeGreaterThan(0);
    expect(medida.medias).toBeUndefined();
    const sem = notaCpu({ cpu: semCpuZ, modelo: semCpuZ.nome });
    expect(sem.selo).toBe('sem-dado');
    expect(sem.explicacao).toBe('Falta o single e o multi do CPU-Z: a rodada não tem e a base não tem do Core i5-12400.');
    // Com a métrica, a linha aparece.
    const comMedia = notaCpu({ single: 700, multi: 5100, cpu: cpu('intel-core-i5-12400f'), modelo: 'x' });
    expect(comMedia.medias?.map((l) => l.rotulo)).toEqual(['Single', 'Multi']);
  });

  it('"desempenho parecido": não entra na lista; como peça atual, a referência é o valor medido', () => {
    expect(metricaPrincipal(semCpuZ)).toBeNull();
    const similares = pecasSimilares(cpusDaBase(), semCpuZ.id, 5000);
    expect(similares).toHaveLength(3);
    expect(similares.every((c) => metricaPrincipal(c) !== null)).toBe(true);
    expect(pecasSimilares(cpusDaBase(), semCpuZ.id)).toEqual([]);
  });

  it('o texto da busca com e sem soquete na ficha', () => {
    expect(detalheDaPecaBase(semCpuZ)).toBe('6 núcleos, 12 threads · LGA1700');
    expect(detalheDaPecaBase(cpu('intel-core-i5-6585r'))).toBe('4 núcleos, 4 threads');
  });
});

describe('v1.0.0: iGPU Intel', () => {
  it('o nome do Windows é vídeo integrado; a placa Arc não é', () => {
    for (const nome of ['Intel(R) UHD Graphics 770', 'Intel(R) HD Graphics 530', 'Intel(R) Iris(R) Pro Graphics 580', 'Intel(R) UHD Graphics', 'Intel(R) Graphics', 'Intel(R) Arc(TM) Graphics']) {
      expect(ehNomeDeIgpu(nome), nome).toBe(true);
    }
    expect(ehNomeDeIgpu('Intel(R) Graphics 2 GB')).toBe(true);
    expect(ehNomeDeIgpu('Intel(R) Arc(TM) A770 Graphics')).toBe(false);
    expect(ehNomeDeIgpu('Intel(R) Arc(TM) A770 Graphics 16 GB')).toBe(false);
    expect(ehNomeDeIgpu('Intel(R) Arc(TM) B580 Graphics')).toBe(false);
  });

  it('a iGPU vem pelo CPU; PC sem placa de vídeo usa ela, com a linha da média quando há FurMark', () => {
    const igpu = acharIgpu('12th Gen Intel(R) Core(TM) i5-12400');
    expect(igpu).toMatchObject({ id: 'intel-uhd-graphics-730-core-i5-12400', cpu: 'Core i5-12400' });
    const naBase = pecasNaBase(pcCom('12th Gen Intel(R) Core(TM) i5-12400', undefined, 'Intel(R) UHD Graphics 730'));
    expect(naBase).toMatchObject({ semPlacaDeVideo: true, gpu: { id: 'intel-uhd-graphics-730-core-i5-12400' } });
    const nota = notaGpu({ pontos: 540, gpu: igpu, modelo: 'Intel(R) UHD Graphics 730', pentes: 2 });
    expect(nota.selo).toBe('medida');
    // 540 contra a média de 558 do GPU Magick: −3%, "média estimada" (selo estimativa).
    expect(nota.medias?.[0]).toMatchObject({ rotulo: 'FurMark', texto: '3% abaixo da média (média estimada)' });
    // Pela base (sem o FurMark na rodada): estimativa.
    expect(notaGpu({ gpu: igpu, modelo: 'x' }).selo).toBe('estimativa');
  });

  // v1.1.0: o 285K ganhou FurMark (1 envio); o 265K continua sem.
  it('iGPU sem FurMark na base: nota só com a medição, sem a linha da média e sem quebrar', () => {
    const igpu = acharIgpu('Intel(R) Core(TM) Ultra 7 265K');
    expect(igpu).toMatchObject({ id: 'intel-graphics-core-ultra-7-265k', metricas: {} });
    const medida = notaGpu({ pontos: 1300, gpu: igpu, modelo: 'Intel(R) Graphics', pentes: 1 });
    expect(medida.selo).toBe('medida');
    expect(medida.medias).toBeUndefined();
    expect(notaGpu({ gpu: igpu, modelo: 'Intel(R) Graphics' }).selo).toBe('sem-dado');
  });

  it('a origem pela base: Intel sem "com 2 pentes" (a média não separa por pentes); AMD com', () => {
    const intelIgpu = acharIgpu('Intel(R) Core(TM) i5-8400 CPU @ 2.80GHz');
    const pelaBase = notaGpu({ gpu: intelIgpu, modelo: 'Intel(R) UHD Graphics 630', build: true });
    expect(pelaBase.explicacao).toContain('Core i5-8400), sem separar por pentes: ');
    expect(pelaBase.explicacao).not.toContain('com 2 pentes');
    const vega = igpuPorId('radeon-vega-7-ryzen-5-5600g');
    expect(notaGpu({ gpu: vega, modelo: 'AMD Radeon(TM) Graphics', build: true }).explicacao).toContain('com 2 pentes');
  });

  it('Blender: a iGPU Intel fica "só placa dedicada"; a Vega da AMD continua sem suporte', () => {
    const intelIgpu = igpuPorId('intel-uhd-graphics-770-core-i5-13500');
    const vega = igpuPorId('radeon-vega-7-ryzen-5-5600g');
    expect(intelIgpu && textoIgpuDaBase(intelIgpu)).toBe(TEXTO_IGPU_FORA_DA_BASE);
    expect(vega && textoIgpuDaBase(vega)).toBe(TEXTO_IGPU_SEM_SUPORTE);
    expect(suporteGpuBlender(intelIgpu, 'Intel(R) UHD Graphics 770', {})).toEqual({ suportada: false, motivo: TEXTO_IGPU_FORA_DA_BASE });
  });
});

describe('v1.0.0: TjMax da Intel (temperatura e avisos)', () => {
  let n = 0;
  function rodada(tempMaxCpu: number, pecas: SpecsPerfil): Rodada {
    n += 1;
    return {
      id: `intel-${n}`,
      data: '2026-12-13T21:00:00-03:00',
      nome: `Rodada ${n}`,
      condicoes: {
        gabineteFechado: true,
        planoEnergia: 'Equilibrado',
        versaoDriverGpu: 'x',
        perfilBios: 'Padrão',
        ambienteC: 24,
        programasFechados: true,
      },
      resultados: [{ bench: 'hwinfo', origem: 'importado', valores: { tempMaxCpu } }],
      completa: false,
      mudancas: { tipo: 'nada' },
      pecas,
    };
  }

  it('o limite é 100 °C (12ª a 14ª) e 105 °C (Core Ultra), não os 95 °C padrão', () => {
    const i5 = pcCom('12th Gen Intel(R) Core(TM) i5-12400F');
    const ultra = pcCom('Intel(R) Core(TM) Ultra 9 285K');
    expect(entradaDosAvisos(rodada(97, i5), [], i5).tjmaxC).toBe(100);
    expect(entradaDosAvisos(rodada(97, ultra), [], ultra).tjmaxC).toBe(105);
    // 97 °C: no limite num i5 (3 °C de folga, grave, classe C); perto num Ultra (8 °C de folga, média).
    expect(sinalLimiteCpu(rodada(97, i5), 100, 'Core i5-12400F')).toMatchObject([{ id: 'cpu-no-limite', classe: 'C', gravidade: 'grave' }]);
    expect(sinalLimiteCpu(rodada(97, ultra), 105, 'Core Ultra 9 285K')).toMatchObject([{ id: 'cpu-perto-limite', classe: 'B', gravidade: 'media' }]);
    // 92 °C num Ultra: 13 °C de folga, sem aviso (com o padrão de 95 °C seria grave).
    expect(sinalLimiteCpu(rodada(92, ultra), 105, 'Core Ultra 9 285K')).toEqual([]);
  });

  it('a nota de temperatura usa o TjMax do modelo; a 6ª geração (só TCASE na ficha) usa 95 °C com o aviso', () => {
    const t = notaTemperatura({ pico: 85, cpu: cpu('intel-core-i5-12400f') });
    expect(t.explicacao).toBe('Pico de 85 °C no stress; o limite do Core i5-12400F é 100 °C (15 °C de folga).');
    expect(t.nota).toBe(7500);
    expect(t.avisos).toBeUndefined();
    expect(notaTemperatura({ pico: 85, cpu: cpu('intel-core-i7-6700k') }).avisos).toEqual(['Limite do processador não confirmado (usei 95 °C)']);
  });
});

describe('v1.0.0: candidatos de upgrade pelo soquete', () => {
  const doCpu = (id: string) => {
    const c = cpu(id);
    return candidatosDeUpgrade({ specs: pcCom(c.nome, c.id) }).filter((x) => x.tipo === 'cpu');
  };

  it('LGA1700: só LGA1700 com CPU-Z, de nota maior, com o soquete no motivo', () => {
    const lista = doCpu('intel-core-i5-12400f');
    expect(lista.length).toBeGreaterThan(0);
    for (const c of lista) {
      expect(cpu(c.id).soquete).toBe('LGA1700');
      expect(c.motivo).toContain('Mesmo soquete (LGA1700)');
    }
  });

  it('LGA1151 v2 (8ª/9ª) não mistura com LGA1151 (6ª/7ª)', () => {
    const v2 = doCpu('intel-core-i5-8400');
    expect(v2.length).toBeGreaterThan(0);
    for (const c of v2) expect(cpu(c.id).soquete).toBe('LGA1151 v2');
    const v1 = doCpu('intel-core-i5-6500');
    expect(v1.length).toBeGreaterThan(0);
    for (const c of v1) expect(cpu(c.id).soquete).toBe('LGA1151');
  });

  it('LGA1200: a 11ª geração para quem tem 10ª vai com o aviso da placa H410/B460; a 10ª e quem tem 11ª, sem', () => {
    const dez = doCpu('intel-core-i5-10400');
    expect(dez.length).toBeGreaterThan(0);
    for (const c of dez) {
      expect(cpu(c.id).soquete).toBe('LGA1200');
      if (/-11\d{3}/.test(c.nome)) expect(c.motivo).toContain(AVISO_ONZE_EM_PLACA_400);
      else expect(c.motivo).not.toContain(AVISO_ONZE_EM_PLACA_400);
    }
    expect(dez.some((c) => /-11\d{3}/.test(c.nome))).toBe(true);
    for (const c of doCpu('intel-core-i5-11400')) expect(c.motivo).not.toContain(AVISO_ONZE_EM_PLACA_400);
  });

  it('placa de vídeo para iGPU sem FurMark na base: sem "contra 0" nem "+∞%"', () => {
    const specs: SpecsPerfil = {
      ...pcCom('Intel(R) Core(TM) Ultra 7 265K', undefined, 'Intel(R) Graphics 2 GB'),
      fonte: { watts: 500, certificacao: 'Bronze' },
    };
    expect(pecasNaBase(specs).gpu?.metricas.furmark).toBeUndefined();
    const gpus = candidatosDeUpgrade({ specs }).filter((c) => c.tipo === 'gpu');
    expect(gpus.length).toBeGreaterThan(0);
    for (const c of gpus) {
      expect(c.motivo).not.toMatch(/contra 0|∞/);
      expect(c.motivo).toContain('(hoje o PC usa o vídeo integrado)');
    }
  });

  it('AM4 continua só AM4; soldado (BGA), sem soquete na ficha ou sem CPU-Z na base: sem candidato', () => {
    for (const c of doCpu('amd-ryzen-5-3600')) expect(cpu(c.id).soquete).toBe('AM4');
    expect(soqueteTrocavel('FCBGA1090')).toBe(false);
    expect(soqueteTrocavel('')).toBe(false);
    expect(soqueteTrocavel('LGA1700')).toBe(true);
    expect(doCpu('intel-celeron-j4125')).toEqual([]);
    expect(doCpu('intel-core-i5-6585r')).toEqual([]);
    expect(doCpu('intel-core-i5-12400')).toEqual([]);
  });
});

describe('v1.1.0: placa-mãe num PC Intel', () => {
  const placa = (nome: string, chipset?: string): Peca => ({ tipo: 'placa', nome, detalhes: chipset ? { chipset } : {} });
  const notaDaPlaca = (cpu: string, p: Peca) => notasDoPc({ ...pcCom(cpu), placa: p }, {}, { build: true }).find((x) => x.tipo === 'placa');

  it('chipset Intel da tabela dá nota (Z790 = 9.200, B460 = 5.200), pelo nome ou pelo escolhido', () => {
    expect(notaDaPlaca('Intel(R) Core(TM) i5-13600K', placa('ASUS PRIME Z790-P WIFI'))).toMatchObject({ selo: 'medida', nota: 9200 });
    expect(notaDaPlaca('Intel(R) Core(TM) i5-10400 CPU @ 2.90GHz', placa('PRIME B460M-A'))).toMatchObject({ nota: 5200 });
    expect(notaDaPlaca('Intel(R) Core(TM) Ultra 9 285K', placa('Placa OEM', 'Z890'))).toMatchObject({ nota: 9700 });
  });

  it('chipset AMD num PC Intel (e Intel num PC AMD) fica sem nota, com o texto da outra marca', () => {
    for (const p of [placa('MSI B550M-A PRO'), placa('Dell 0K240Y', 'B550')]) {
      const n = notaDaPlaca('Intel(R) Core(TM) i5-10400 CPU @ 2.90GHz', p);
      expect(n).toMatchObject({ selo: 'sem-dado', explicacao: TEXTO_CHIPSET_OUTRA_MARCA, nota: 0 });
    }
    // O nome diz um chipset da marca do processador: ele vale no lugar do salvo da outra marca.
    expect(notaDaPlaca('Intel(R) Core(TM) i5-10400 CPU @ 2.90GHz', placa('PRIME B460M-A', 'B550'))).toMatchObject({
      selo: 'medida',
      nota: 5200,
    });
    expect(notaDaPlaca('AMD Ryzen 7 5700X 8-Core Processor', placa('ASUS PRIME Z790-P'))).toMatchObject({
      selo: 'sem-dado',
      explicacao: TEXTO_CHIPSET_OUTRA_MARCA,
    });
    const s = { ...pcCom('Intel(R) Core(TM) i5-10400 CPU @ 2.90GHz'), placa: placa('MSI B550M-A PRO') };
    expect(avisoNotaIncompleta(notasDoPc(s, {}, { build: true }))).toContain('o chipset certo da placa');
    // Sem a marca do processador, vale a tabela inteira (como antes da 1.1.0 para os AMD).
    expect(notaPlaca(placa('MSI B550M-A PRO')).nota).toBe(8200);
    expect(notaPlaca(placa('ASUS PRIME Z790-P')).nota).toBe(9200);
    expect(notaPlaca(placa('Placa genérica')).explicacao).toBe(TEXTO_SEM_CHIPSET);
  });

  it('W680 (e os outros W/Q) fica sem nota, com o texto de estação de trabalho', () => {
    for (const nome of ['ASUS Pro WS W680-ACE', 'Fujitsu D3644-B Q370', 'Supermicro X13SAE W680', 'Placa W880']) {
      const n = notaDaPlaca('Intel(R) Core(TM) i9-14900K', placa(nome));
      expect(n, nome).toMatchObject({ selo: 'sem-dado', explicacao: TEXTO_CHIPSET_SEM_NOTA, nota: 0 });
    }
    const s = { ...pcCom('Intel(R) Core(TM) i9-14900K'), placa: placa('ASUS Pro WS W680-ACE') };
    expect(avisoNotaIncompleta(notasDoPc(s, {}, { build: true }))).toContain('estação de trabalho');
  });

  it('a marca do processador: Intel, AMD, ou null quando o nome não diz', () => {
    expect(marcaDoProcessador({ nome: 'Core i5-10400', baseId: 'intel-core-i5-10400' })).toBe('Intel');
    expect(marcaDoProcessador({ nome: 'AMD Ryzen 7 9800X3D 8-Core Processor' })).toBe('AMD');
    expect(marcaDoProcessador({ nome: 'AMD Ryzen 5 1600AF Six-Core Processor' })).toBe('AMD');
    expect(marcaDoProcessador({ nome: 'Processador genérico' })).toBeNull();
    expect(marcaDoProcessador(null)).toBeNull();
  });

  it('processadorIntel: pelo id da base ou, fora dela, pelo nome lido', () => {
    expect(processadorIntel({ nome: 'Core i5-10400', baseId: 'intel-core-i5-10400' })).toBe(true);
    expect(processadorIntel({ nome: 'Intel(R) Core(TM) i5-10400 CPU @ 2.90GHz' })).toBe(true);
    expect(processadorIntel({ nome: 'Intel(R) Xeon(R) W-2295 CPU @ 3.00GHz' })).toBe(true);
    expect(processadorIntel({ nome: 'AMD Ryzen 7 5700X 8-Core Processor' })).toBe(false);
    expect(processadorIntel(specsExemplo.cpu)).toBe(false);
    expect(processadorIntel(null)).toBe(false);
  });
});
