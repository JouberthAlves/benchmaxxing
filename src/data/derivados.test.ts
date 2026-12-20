import { describe, expect, it } from 'vitest';
import { cpuPorId, discoPorId, gpuPorId } from '../domain/base';
import { BASE_BLENDER } from '../domain/blender/baseBlenderDados';
import { calcularBuildBlender, DEFS_BUILDS_BLENDER, rankingBlender } from '../domain/blender/buildsBlender';
import { notaDaRodadaBlender, notasDoPcBlender, TEXTO_GPU_SEM_SUPORTE } from '../domain/blender/notaBlender';
import { TEXTO_POLARIS_SEM_SUPORTE } from '../domain/blender/tipos';
import { BUILDS, DEFS_BUILDS, specsDaBuild } from '../domain/builds';
import { calcularNotaGeral, notaDaRodada, NOTA_MAXIMA, ORDEM_NOTA } from '../domain/nota';
import type { MedicaoJogo, NotaPeca, ResultadoBench, Rodada, SpecsPerfil } from '../domain/tipos';
import {
  CATEGORIAS_BARRAS,
  cyberpunkMedido,
  entradaFps,
  ID_SEU_PC,
  linhasPlacar,
  mediasDoPerfil,
  modeloDaNota,
  notaPelaBaseBlender,
  notasDasRodadas,
  placarDaBateria,
  posicaoSeuPc,
  primeiraRodada,
  rankingDaBateria,
  referenciasDoPerfil,
  resultadosDaBateria,
  rodadasDaBateria,
  selosDaNota,
  serieBarras,
  serieDasNotas,
  singleMedido,
  testesFaltandoNaBateria,
  titulosDosSelos,
  ultimaRodada,
  variacaoSobrePrimeira,
} from './derivados';
import { rodadasExemplo, specsExemplo } from './exemplo';

function rodada(id: string, data: string, extra: Partial<Rodada> = {}): Rodada {
  return {
    id,
    data,
    nome: `Rodada ${id}`,
    condicoes: { gabineteFechado: true, planoEnergia: '', versaoDriverGpu: '', perfilBios: '', programasFechados: true },
    resultados: [],
    completa: false,
    ...extra,
  };
}

function nota(extra: Partial<NotaPeca>): NotaPeca {
  return { tipo: 'cpu', nota: 5000, peso: 25, explicacao: '', selo: 'medida', detalhes: [], ...extra };
}

describe('primeira e última rodada (por data, não pela ordem da lista)', () => {
  const rodadas = [rodada('b', '2026-12-02'), rodada('c', '2026-12-05'), rodada('a', '2026-11-30')];

  it('a última vale para a nota do seu PC; a primeira é a base do "acima da primeira rodada"', () => {
    expect(ultimaRodada(rodadas)?.id).toBe('c');
    expect(primeiraRodada(rodadas)?.id).toBe('a');
    expect(ultimaRodada([])).toBeUndefined();
    expect(primeiraRodada([])).toBeUndefined();
  });
});

describe('notasDasRodadas', () => {
  it('nas rodadas de exemplo: a nota sai das contas (nada digitado), com as peças gravadas nelas', () => {
    const notas = notasDasRodadas(rodadasExemplo, specsExemplo);
    expect([...notas.keys()]).toEqual(rodadasExemplo.map((r) => r.id));
    for (const r of rodadasExemplo) {
      const n = notas.get(r.id);
      expect(n, r.id).toBeDefined();
      if (!n) continue;
      expect(n.avisoPecas).toBeNull();
      expect(n.pecas.map((p) => p.tipo)).toEqual(ORDEM_NOTA);
      expect(n.geral).toBe(calcularNotaGeral(n.pecas));
      expect(n.geral).toBeGreaterThan(0);
      expect(n.geral).toBeLessThan(NOTA_MAXIMA);
    }
  });

  it('as rodadas 1 e 2 de exemplo são completas; a 3 (sem FurMark 2) tem a GPU pela base e o aviso', () => {
    const notas = notasDasRodadas(rodadasExemplo, specsExemplo);
    expect(notas.get('r1')?.aviso).toBeNull();
    expect(notas.get('r2')?.aviso).toBeNull();
    const r3 = notas.get('r3');
    expect(r3?.pecas.find((p) => p.tipo === 'gpu')?.selo).toBe('estimativa');
    // Sem o FurMark 2, o log não tem a potência da placa de vídeo: a fonte também vai pela base.
    expect(r3?.pecas.find((p) => p.tipo === 'fonte')?.selo).toBe('pela-base');
    expect(r3?.aviso).toBe('Nota incompleta: faltou o FurMark 2 e o consumo do HWiNFO');
  });

  it('rodada de antes da 0.9.0 (sem peças): usa as do perfil, com o aviso', () => {
    const antiga = rodada('x', '2026-11-22', { resultados: rodadasExemplo[1]?.resultados ?? [] });
    const n = notasDasRodadas([antiga], specsExemplo).get('x');
    expect(n?.avisoPecas).toBe('Peças do perfil atual (esta rodada é de antes da 0.9.0)');
    expect(n?.specs).toBe(specsExemplo);
    expect(n?.geral).toBe(notaDaRodada({ ...antiga, pecas: specsExemplo }, specsExemplo).geral);
  });
});

describe('PC de exemplo', () => {
  it('CPU, GPU e o primeiro disco estão na base pelo baseId; a KODAK de 512 GB fica fora da base', () => {
    expect(cpuPorId(specsExemplo.cpu.baseId)?.nome).toBe(specsExemplo.cpu.nome);
    expect(gpuPorId(specsExemplo.gpu.baseId)?.nome).toBe(specsExemplo.gpu.nome);
    expect(discoPorId(specsExemplo.armazenamento[0]?.baseId)?.nome).toBe(specsExemplo.armazenamento[0]?.nome);
    expect(specsExemplo.armazenamento[1]?.baseId).toBeUndefined();
  });
});

describe('placar', () => {
  it('as 16 builds e o seu PC (17 linhas), da maior para a menor nota; a Threadripper no topo', () => {
    const linhas = linhasPlacar(BUILDS, 6000);
    expect(linhas).toHaveLength(23);
    for (let i = 1; i < linhas.length; i++) expect(linhas[i - 1]?.nota).toBeGreaterThanOrEqual(linhas[i]?.nota ?? 0);
    expect(linhas[0]?.acimaDoTopo).toBe(true);
    expect(linhas[0]?.build?.threadripper).toBe(true);
    const seu = linhas.find((l) => l.id === ID_SEU_PC);
    expect(seu).toMatchObject({ nome: 'Seu PC', nota: 6000, acimaDoTopo: false });
    expect(seu?.build).toBeUndefined();
    expect(posicaoSeuPc(linhas)).toBe(linhas.indexOf(seu as (typeof linhas)[number]) + 1);
  });

  it('sem nota do seu PC (nenhuma rodada): só as builds, sem posição', () => {
    const linhas = linhasPlacar(BUILDS, null);
    expect(linhas).toHaveLength(22);
    expect(posicaoSeuPc(linhas)).toBeNull();
  });

  it('empate com uma build: a build fica na frente', () => {
    const build = BUILDS[5];
    if (!build) throw new Error('builds sumiram');
    const linhas = linhasPlacar(BUILDS, build.nota);
    const i = linhas.findIndex((l) => l.id === build.id);
    expect(linhas[i + 1]?.id).toBe(ID_SEU_PC);
  });

  it('o seu PC acima de 10.000 também vira "+10.000"', () => {
    expect(linhasPlacar(BUILDS, 10500).find((l) => l.id === ID_SEU_PC)?.acimaDoTopo).toBe(true);
  });

  it('variação da última sobre a primeira, em %', () => {
    expect(variacaoSobrePrimeira(5300, 5000)).toBeCloseTo(6);
    expect(variacaoSobrePrimeira(4500, 5000)).toBeCloseTo(-10);
    expect(variacaoSobrePrimeira(null, 5000)).toBeNull();
    expect(variacaoSobrePrimeira(5000, null)).toBeNull();
    expect(variacaoSobrePrimeira(5000, 0)).toBeNull();
  });
});

describe('serieBarras', () => {
  it('a nota calculada de cada categoria e a geral; peça sem dado fica sem barra (null)', () => {
    const r = rodada('a', '2026-12-08', { pecas: specsExemplo });
    const n = notaDaRodada(r, specsExemplo);
    const s = serieBarras(r, n, 'cheia');
    expect(s.rotulo).toBe('Rodada a');
    expect(s.total).toBe(n.geral);
    expect(s.valores).toHaveLength(CATEGORIAS_BARRAS.length);
    // Sem nenhum teste: CPU, GPU e disco pela base; temperatura sem dado.
    const iTemp = CATEGORIAS_BARRAS.findIndex((c) => c.tipo === 'temperatura');
    expect(s.valores[iTemp]).toBeNull();
    const iCpu = CATEGORIAS_BARRAS.findIndex((c) => c.tipo === 'cpu');
    expect(s.valores[iCpu]).toBe(n.pecas.find((p) => p.tipo === 'cpu')?.nota);
  });
});

describe('selosDaNota', () => {
  it('medida e sem dado: nenhum selo', () => {
    expect(selosDaNota(nota({ selo: 'medida' }))).toEqual([]);
    expect(selosDaNota(nota({ selo: 'sem-dado' }))).toEqual([]);
  });

  it('numa rodada: "pela base" e o selo da métrica (fonte única ou estimativa)', () => {
    expect(selosDaNota(nota({ selo: 'pela-base' }))).toEqual(['pela-base']);
    expect(selosDaNota(nota({ selo: 'pela-base', seloBase: 'fonte-unica' }))).toEqual(['pela-base', 'fonte-unica']);
    expect(selosDaNota(nota({ selo: 'estimativa', seloBase: 'estimativa' }))).toEqual(['pela-base', 'estimativa']);
  });

  it('numa build: só o selo da métrica; a temperatura é "referência"', () => {
    expect(selosDaNota(nota({ selo: 'pela-base' }), { build: true })).toEqual([]);
    expect(selosDaNota(nota({ selo: 'pela-base', seloBase: 'fonte-unica' }), { build: true })).toEqual(['fonte-unica']);
    expect(selosDaNota(nota({ selo: 'estimativa' }), { build: true })).toEqual(['estimativa']);
    expect(selosDaNota(nota({ tipo: 'temperatura', selo: 'referencia' }), { build: true })).toEqual(['referencia']);
  });

  it('fonte: "pela base" pelo TDP/TBP, só "estimativa" na folga neutra, cada um com o title certo', () => {
    const tdp = nota({ tipo: 'fonte', selo: 'pela-base', origemBase: 'tdp' });
    expect(selosDaNota(tdp)).toEqual(['pela-base']);
    expect(selosDaNota(tdp, { build: true })).toEqual([]);
    expect(titulosDosSelos(tdp)).toEqual({ 'pela-base': 'Esta rodada não tem o consumo do HWiNFO; usei o TDP das peças na base' });
    const neutra = nota({ tipo: 'fonte', selo: 'estimativa', origemBase: 'folga-neutra' });
    expect(selosDaNota(neutra)).toEqual(['estimativa']);
    expect(titulosDosSelos(neutra)).toEqual({ estimativa: 'Consumo desconhecido: folga neutra de 0,80' });
  });

  it('disco pela classe: o title do "pela base" diz que é a média da classe', () => {
    const n = nota({ tipo: 'armazenamento', selo: 'pela-base', origemBase: 'classe' });
    expect(titulosDosSelos(n)['pela-base']).toBe('Esta rodada não mediu; usei a média da classe do disco');
    expect(titulosDosSelos(nota({ selo: 'pela-base' }))).toEqual({});
  });
});

describe('modeloDaNota', () => {
  it('o nome de cada peça nas peças da rodada; temperatura = o processador', () => {
    const modelo = (tipo: NotaPeca['tipo']) => modeloDaNota(nota({ tipo }), specsExemplo);
    expect(modelo('cpu')).toBe('Ryzen 7 5700X');
    expect(modelo('temperatura')).toBe('Ryzen 7 5700X');
    expect(modelo('gpu')).toBe('Radeon RX 9060 XT 16 GB');
    expect(modelo('armazenamento')).toBe('Kingston NV3 1 TB');
    expect(modelo('ram')).toBe('2×16 GB DDR4 3200 MHz');
    expect(modelo('fonte')).toBe('600 W · 80 Plus');
    expect(modelo('placa')).toBe('B550M-A PRO');
    const semNada: SpecsPerfil = { ...specsExemplo, placa: null, fonte: null, armazenamento: [] };
    expect(modeloDaNota(nota({ tipo: 'placa' }), semNada)).toBe('Não sei');
    expect(modeloDaNota(nota({ tipo: 'fonte' }), semNada)).toBe('Não sei');
    expect(modeloDaNota(nota({ tipo: 'armazenamento' }), semNada)).toBe('Nenhum disco');
  });
});

describe('mediasDoPerfil (Meu PC: linha da média da última rodada)', () => {
  const r2 = rodadasExemplo.find((r) => r.id === 'r2');
  if (!r2) throw new Error('rodada de exemplo sumiu');
  const n = notaDaRodada(r2, specsExemplo);

  it('as mesmas peças: CPU (single e multi), GPU e o disco testado', () => {
    const m = mediasDoPerfil(n, specsExemplo);
    expect(m.cpu?.map((x) => x.rotulo)).toEqual(['Single', 'Multi']);
    expect(m.gpu).toHaveLength(1);
    // v0.14.0: o disco em duas linhas, sequencial e 4K.
    expect(m.disco?.map((x) => x.rotulo)).toEqual(['Sequencial', '4K']);
  });

  it('peça trocada depois da rodada, ou fora da base: a linha some', () => {
    const outroCpu = cpuPorId('amd-ryzen-5-5600');
    if (!outroCpu) throw new Error('peça da base sumiu');
    const trocado: SpecsPerfil = {
      ...specsExemplo,
      cpu: { tipo: 'cpu', nome: outroCpu.nome, detalhes: {}, baseId: outroCpu.id },
      gpu: { tipo: 'gpu', nome: 'Placa que não existe', detalhes: {} },
    };
    const m = mediasDoPerfil(n, trocado);
    expect(m.cpu).toBeUndefined();
    expect(m.gpu).toBeUndefined();
    expect(m.disco).toHaveLength(2);
  });

  it('sem rodada: nada', () => {
    expect(mediasDoPerfil(undefined, specsExemplo)).toEqual({});
  });

  it('as rodadas de exemplo ficam perto da média da base: nenhuma peça "bem abaixo"', () => {
    for (const r of rodadasExemplo) {
      const nr = notaDaRodada(r, specsExemplo);
      const faixas = nr.pecas.flatMap((p) => p.medias ?? []).map((x) => x.faixa);
      expect(faixas).not.toContain('muito-abaixo');
    }
  });
});

describe('referenciasDoPerfil (similares de peça fora da base)', () => {
  const r2 = rodadasExemplo.find((r) => r.id === 'r2');
  if (!r2) throw new Error('rodada de exemplo sumiu');
  const n = notaDaRodada(r2, specsExemplo);

  it('o valor medido na última rodada: multi do CPU-Z, FurMark e 4K de leitura do primeiro disco', () => {
    const ref = referenciasDoPerfil(r2, n, n.specs);
    const valor = (bench: string, chave: string) => r2.resultados.find((x) => x.bench === bench)?.valores[chave];
    expect(ref).toEqual({
      cpu: valor('cpuz', 'multi'),
      gpu: valor('furmark2', 'pontos'),
      disco: valor('crystaldiskmark', 'leitura4k'),
    });
  });

  it('peça trocada depois da rodada: sem referência; sem rodada: nada', () => {
    const trocado: SpecsPerfil = { ...n.specs, gpu: { tipo: 'gpu', nome: 'Placa que não existe', detalhes: {} } };
    expect(referenciasDoPerfil(r2, n, trocado).gpu).toBeUndefined();
    expect(referenciasDoPerfil(undefined, undefined, n.specs)).toEqual({});
  });
});

describe('entrada do FPS estimado (v0.11.0)', () => {
  const cyberpunk = (extra: Partial<MedicaoJogo> = {}): MedicaoJogo => ({
    jogoId: 'cyberpunk-2077',
    nome: 'Cyberpunk 2077',
    origem: 'importado',
    resolucao: '1080p',
    preset: 'Alto',
    fpsMedio: 110,
    low1: 85,
    low01: 68,
    minimo: 61,
    presetDoArquivo: 'High',
    rayTracing: false,
    ...extra,
  });
  const comCpuz = (single: number) => [{ bench: 'cpuz' as const, origem: 'digitado' as const, valores: { single, multi: 5000 } }];
  /** Um processador que não está na base (Xeon; v1.0.0: os Core estão na base). */
  const pecasIntel: SpecsPerfil = { ...specsExemplo, cpu: { tipo: 'cpu', nome: 'Intel(R) Xeon(R) W-2295 CPU @ 3.00GHz', detalhes: {} } };

  it('PC de exemplo: a placa e o single da base, e o Cyberpunk mais recente (High sem ray tracing, a mesma placa)', () => {
    const e = entradaFps(rodadasExemplo, specsExemplo);
    expect(e.gpu?.id).toBe('amd-radeon-rx-9060-xt-16gb');
    expect(e.semPlacaDeVideo).toBe(false);
    expect(e.cpuSingle).toBe(cpuPorId('amd-ryzen-7-5700x')?.metricas.cpuzSingle?.valor);
    expect(e.cyberpunk).toEqual({ fps: 110, resolucao: '1080p', gpuId: 'amd-radeon-rx-9060-xt-16gb', elegivel: true });
  });

  it('Cyberpunk: o da rodada mais recente, com a placa da rodada (ou a de agora, numa rodada sem peças)', () => {
    const outraPlaca: SpecsPerfil = {
      ...specsExemplo,
      gpu: { tipo: 'gpu', nome: 'GeForce RTX 3060 12 GB', detalhes: {}, baseId: 'geforce-rtx-3060-12gb' },
    };
    const antiga = rodada('a', '2026-11-01', { pecas: specsExemplo, jogos: [cyberpunk({ fpsMedio: 90 })] });
    const nova = rodada('b', '2026-12-01', { pecas: outraPlaca, jogos: [cyberpunk({ rayTracing: true })] });
    expect(cyberpunkMedido([nova, antiga], specsExemplo)).toEqual({
      fps: 110,
      resolucao: '1080p',
      gpuId: 'geforce-rtx-3060-12gb',
      elegivel: false,
    });
    const semPecas = rodada('c', '2026-12-02', { jogos: [cyberpunk({ resolucao: '1440p' })] });
    expect(cyberpunkMedido([antiga, semPecas], specsExemplo)).toMatchObject({ resolucao: '1440p', gpuId: 'amd-radeon-rx-9060-xt-16gb' });
    expect(cyberpunkMedido([rodada('d', '2026-12-03')], specsExemplo)).toBeUndefined();
    expect(entradaFps([], specsExemplo).cyberpunk).toBeUndefined();
  });

  it('Cyberpunk digitado ou sem os campos do arquivo não serve de base', () => {
    const digitado = rodada('a', '2026-12-01', { pecas: specsExemplo, jogos: [cyberpunk({ origem: 'digitado' })] });
    expect(cyberpunkMedido([digitado], specsExemplo)?.elegivel).toBe(false);
    const semCampos = cyberpunk();
    delete semCampos.presetDoArquivo;
    delete semCampos.rayTracing;
    const velha = rodada('b', '2026-12-01', { pecas: specsExemplo, jogos: [semCampos] });
    expect(cyberpunkMedido([velha], specsExemplo)?.elegivel).toBe(false);
  });

  it('processador fora da base: o single medido na rodada mais recente com o mesmo processador', () => {
    const outroCpu = rodada('a', '2026-12-05', { pecas: specsExemplo, resultados: comCpuz(640) });
    const mesmo = rodada('b', '2026-12-01', { pecas: pecasIntel, resultados: comCpuz(700) });
    const maisVelho = rodada('c', '2026-11-01', { pecas: pecasIntel, resultados: comCpuz(690) });
    expect(singleMedido([maisVelho, outroCpu, mesmo], pecasIntel)).toBe(700);
    expect(entradaFps([maisVelho, outroCpu, mesmo], pecasIntel).cpuSingle).toBe(700);
    expect(singleMedido([outroCpu], pecasIntel)).toBeUndefined();
    expect('cpuSingle' in entradaFps([outroCpu], pecasIntel)).toBe(false);
  });

  it('vídeo integrado: sem placa de vídeo (a conta não estima)', () => {
    const apu: SpecsPerfil = {
      ...specsExemplo,
      cpu: { tipo: 'cpu', nome: 'Ryzen 5 5600G', detalhes: {}, baseId: 'amd-ryzen-5-5600g' },
      gpu: { tipo: 'gpu', nome: 'AMD Radeon(TM) Graphics', detalhes: {} },
    };
    const e = entradaFps([], apu);
    expect(e.semPlacaDeVideo).toBe(true);
    expect(e.gpu && 'cpu' in e.gpu).toBe(true);
  });
});

/* ------------------------------------------------------------------ */
/* v0.12.0: bateria Blender                                            */
/* ------------------------------------------------------------------ */

/** Resultados SINTÉTICOS de uma rodada da bateria Blender (perto das médias da base Blender). */
function resultadosBlender(cpu: number, gpu: number): ResultadoBench[] {
  return [
    { bench: 'hwinfo', origem: 'digitado', valores: { tempMaxCpu: 78, pptMaxCpu: 90, potMaxGpu: 150 } },
    { bench: 'blender-cpu', origem: 'importado', valores: { pontos: cpu } },
    { bench: 'blender-gpu', origem: 'importado', valores: { pontos: gpu } },
    {
      bench: 'crystaldiskmark',
      origem: 'digitado',
      valores: { leituraSeq: 5388, escritaSeq: 1154, leitura4k: 48, escrita4k: 158 },
    },
  ];
}

function rodadaBlender(id: string, data: string, cpu = 190.3, gpu = 1615.15): Rodada {
  return rodada(id, data, { bateria: 'blender', pecas: specsExemplo, completa: true, resultados: resultadosBlender(cpu, gpu) });
}

/** O PC de exemplo com a RX 580 (sem suporte no Blender 4.5). */
const comRx580: SpecsPerfil = {
  ...specsExemplo,
  gpu: { tipo: 'gpu', nome: 'Radeon RX 580', detalhes: { memória: '8 GB' }, baseId: 'amd-radeon-rx-580' },
};

describe('v0.12.0: a nota de cada rodada pela bateria dela', () => {
  it('Blender: a nota do Blender (base Blender); Clássica e rodada sem o campo: a de sempre', () => {
    const b = rodadaBlender('b', '2026-12-10');
    const [r1] = rodadasExemplo as [Rodada];
    expect(r1.bateria).toBeUndefined();
    const c = { ...r1, id: 'c', bateria: 'classica' as const };
    const notas = notasDasRodadas([r1, b, c], specsExemplo);
    expect(notas.get('b')).toEqual(notaDaRodadaBlender(b, specsExemplo, BASE_BLENDER));
    expect(notas.get('r1')).toEqual(notaDaRodada(r1, specsExemplo));
    expect(notas.get('c')).toEqual(notaDaRodada(c, specsExemplo));
    expect(notas.get('b')?.pecas.find((p) => p.tipo === 'cpu')?.explicacao).toMatch(
      /^Blender 4\.5\.0 desta rodada: 190,3 amostras por minuto/,
    );
    // A nota de sempre não lê o Blender: a da rodada Blender é outra.
    expect(notas.get('b')?.geral).not.toBe(notaDaRodada(b, specsExemplo).geral);
  });

  it('rodadasDaBateria: a Blender só as dela; a Clássica também as sem o campo (as de antes da 0.12.0)', () => {
    const b = rodadaBlender('b', '2026-12-10');
    const c = rodada('c', '2026-12-11', { bateria: 'classica' });
    const todas = [...rodadasExemplo, b, c];
    expect(rodadasDaBateria(todas, 'blender').map((r) => r.id)).toEqual(['b']);
    expect(rodadasDaBateria(todas, 'classica').map((r) => r.id)).toEqual(['r1', 'r2', 'r3', 'c']);
    expect(rodadasDaBateria([], 'blender')).toEqual([]);
  });
});

describe('v0.12.0: o placar de cada bateria', () => {
  it('Clássica: as builds da base de peças; Blender: as do builds-blender.json com a base Blender, calculadas uma vez', () => {
    expect(placarDaBateria('classica').builds).toBe(BUILDS);
    expect(placarDaBateria('classica').fora).toEqual([]);
    const blender = placarDaBateria('blender');
    expect(placarDaBateria('blender')).toBe(blender);
    const esperado = rankingBlender(BASE_BLENDER);
    expect(blender.builds.map((b) => [b.id, b.nota])).toEqual(esperado.builds.map((b) => [b.id, b.nota]));
    expect(blender.builds).toHaveLength(16);
    expect(blender.fora).toEqual([]);
    // As notas Blender são outras: as placas AMD caem (o "Alto mais", com a RX 7900 XTX, fica abaixo do "Alto").
    const nota = (id: string) => blender.builds.find((b) => b.id === id)?.nota ?? 0;
    expect(nota('alto-mais')).toBeLessThan(nota('alto'));
    expect(BUILDS.find((b) => b.id === 'alto-mais')?.nota).toBeGreaterThan(BUILDS.find((b) => b.id === 'alto')?.nota ?? 0);
  });

  it('o seu PC pela base Blender: as regras das builds (médias públicas e temperatura de referência)', () => {
    const n = notaPelaBaseBlender(specsExemplo);
    const comoBuild = notasDoPcBlender(specsExemplo, {}, BASE_BLENDER, { build: true });
    expect(n.pecas).toEqual(comoBuild);
    expect(n.geral).toBe(calcularNotaGeral(comoBuild));
    expect(n.geral).toBeGreaterThan(0);
    expect(n.acimaDoTopo).toBe(false);
    expect(n.pecas.find((p) => p.tipo === 'cpu')).toMatchObject({ selo: 'pela-base', seloBase: 'fonte-unica' });
    expect(n.pecas.find((p) => p.tipo === 'cpu')?.explicacao).toMatch(/^Média pública do Ryzen 7 5700X no Blender 4\.5\.0/);
    expect(n.pecas.find((p) => p.tipo === 'temperatura')?.selo).toBe('referencia');
  });

  it('placa sem suporte no Blender 4.5 (RX 580): sem nota de GPU pela base, com o motivo', () => {
    const gpu = notaPelaBaseBlender(comRx580).pecas.find((p) => p.tipo === 'gpu');
    expect(gpu?.selo).toBe('sem-dado');
    expect(gpu?.explicacao).toContain(TEXTO_POLARIS_SEM_SUPORTE);
    expect(gpu?.avisos).toEqual([TEXTO_GPU_SEM_SUPORTE]);
  });

  it('serieDasNotas: as barras de uma nota pela base (a temperatura de referência tem barra; sem dado, não)', () => {
    const pelaBase = notaPelaBaseBlender(comRx580);
    const s = serieDasNotas('Seu PC pela base', pelaBase, 'cheia');
    expect(s).toMatchObject({ rotulo: 'Seu PC pela base', estilo: 'cheia', total: pelaBase.geral });
    const i = (tipo: NotaPeca['tipo']) => CATEGORIAS_BARRAS.findIndex((c) => c.tipo === tipo);
    expect(s.valores[i('temperatura')]).toBe(5000);
    expect(s.valores[i('gpu')]).toBeNull();
    expect(s.valores[i('cpu')]).toBe(pelaBase.pecas.find((p) => p.tipo === 'cpu')?.nota);
  });
});

describe('v0.12.0: o Ranking de uma bateria', () => {
  const notasDe = (rodadas: readonly Rodada[]) => notasDasRodadas(rodadas, specsExemplo);

  it('Clássica (dados de exemplo): a última rodada no placar e a variação sobre a primeira', () => {
    const notas = notasDe(rodadasExemplo);
    const geral = (id: string) => notas.get(id)?.geral ?? null;
    const r = rankingDaBateria('classica', rodadasExemplo, notas, specsExemplo);
    expect(r.bateria).toBe('classica');
    expect(r.rodadas.map((x) => x.id)).toEqual(['r1', 'r2', 'r3']);
    expect(r.primeira?.id).toBe('r1');
    expect(r.ultima?.id).toBe('r3');
    expect(r.seuPc).toMatchObject({ geral: geral('r3'), pelaBase: false });
    expect(r.linhas).toEqual(linhasPlacar(BUILDS, geral('r3')));
    expect(r.posicao).toBe(posicaoSeuPc(r.linhas));
    expect(r.variacao).toBeCloseTo(variacaoSobrePrimeira(geral('r3'), geral('r1')) ?? Number.NaN);
    expect(r.fora).toEqual([]);
    expect(r.foraDoPlacar).toBeNull();
  });

  it('Blender sem rodada Blender (dados de exemplo, que são da Clássica): o PC de exemplo pela base, no placar Blender', () => {
    const r = rankingDaBateria('blender', rodadasExemplo, notasDe(rodadasExemplo), specsExemplo);
    const pelaBase = notaPelaBaseBlender(specsExemplo);
    expect(r.rodadas).toEqual([]);
    expect(r.primeira).toBeUndefined();
    expect(r.ultima).toBeUndefined();
    expect(r.seuPc).toEqual({ ...pelaBase, pelaBase: true });
    expect(r.linhas).toEqual(linhasPlacar(placarDaBateria('blender').builds, pelaBase.geral));
    expect(r.linhas).toHaveLength(17);
    expect(r.posicao).not.toBeNull();
    expect(r.variacao).toBeNull();
    expect(r.foraDoPlacar).toBeNull();
  });

  it('Blender sem nenhuma rodada: também pela base (as peças dadas); com `pelaBase: false` (lendo as rodadas), fora', () => {
    const r = rankingDaBateria('blender', [], new Map(), specsExemplo);
    expect(r.seuPc).toEqual({ ...notaPelaBaseBlender(specsExemplo), pelaBase: true });
    expect(r.foraDoPlacar).toBeNull();
    const lendo = rankingDaBateria('blender', [], new Map(), specsExemplo, { pelaBase: false });
    expect(lendo.seuPc).toBeNull();
    expect(lendo.linhas).toHaveLength(16);
    expect(lendo.posicao).toBeNull();
    // Lendo, nada é calculado pela base: o PC não está "fora" (ainda não se sabe).
    expect(lendo.foraDoPlacar).toBeNull();
    // Com rodada Blender, a opção não muda nada (a nota é a da rodada).
    const b = rodadaBlender('b', '2026-12-10');
    const notas = notasDe([b]);
    expect(rankingDaBateria('blender', [b], notas, specsExemplo, { pelaBase: false }).seuPc?.geral).toBe(notas.get('b')?.geral);
  });

  it('pela base sem a nota Blender da placa de vídeo (RX 580): fora do placar, como as builds, com o motivo', () => {
    const r = rankingDaBateria('blender', [], new Map(), comRx580);
    expect(r.seuPc).toBeNull();
    expect(r.posicao).toBeNull();
    expect(r.linhas).toHaveLength(16);
    expect(r.linhas.some((l) => l.id === ID_SEU_PC)).toBe(false);
    expect(r.foraDoPlacar).toContain(TEXTO_POLARIS_SEM_SUPORTE);
    // Sem a GPU, a nota reescalada não se compara com a das builds (passaria de builds bem mais rápidas).
    expect(r.linhas).toEqual(linhasPlacar(placarDaBateria('blender').builds, null));
  });

  it('pela base, a mesma regra das builds: fica fora quem o placar Blender deixaria fora (vídeo integrado, RX 500, peça sem referência)', () => {
    let fora = 0;
    for (const d of [...DEFS_BUILDS, ...DEFS_BUILDS_BLENDER]) {
      const comoBuild = calcularBuildBlender(d, BASE_BLENDER);
      const r = rankingDaBateria('blender', [], new Map(), specsDaBuild(d));
      if ('motivo' in comoBuild) {
        fora++;
        expect(r.seuPc, d.id).toBeNull();
        expect(r.foraDoPlacar, d.id).toMatch(/\S/);
      } else {
        expect(r.seuPc, d.id).toMatchObject({ geral: comoBuild.nota, pelaBase: true });
        expect(r.foraDoPlacar, d.id).toBeNull();
      }
    }
    // As 4 da Clássica que o placar Blender deixa fora (as 2 de vídeo integrado, a RX 580 e o Ryzen 3 1200) e as 6
    // AM5 e Intel da 1.3.0 (a base Blender não tem esses processadores).
    expect(fora).toBe(10);
  });

  it('com rodadas das duas baterias: cada placar só vê as dele (pela data); na Blender, a última Blender', () => {
    const b1 = rodadaBlender('b1', '2026-12-10', 170, 1500);
    const b2 = rodadaBlender('b2', '2026-12-12');
    const rodadas = [b2, ...rodadasExemplo, b1];
    const notas = notasDe(rodadas);
    const geral = (id: string) => notas.get(id)?.geral ?? 0;
    const r = rankingDaBateria('blender', rodadas, notas, specsExemplo);
    expect(r.rodadas.map((x) => x.id)).toEqual(['b1', 'b2']);
    expect(r.primeira?.id).toBe('b1');
    expect(r.ultima?.id).toBe('b2');
    expect(r.seuPc).toMatchObject({ geral: geral('b2'), pelaBase: false });
    expect(r.linhas).toEqual(linhasPlacar(placarDaBateria('blender').builds, geral('b2')));
    expect(geral('b2')).toBeGreaterThan(geral('b1'));
    expect(r.variacao).toBeCloseTo(((geral('b2') - geral('b1')) / geral('b1')) * 100);

    const c = rankingDaBateria('classica', rodadas, notas, specsExemplo);
    expect(c.rodadas.map((x) => x.id)).toEqual(['r1', 'r2', 'r3']);
    expect(c.seuPc?.geral).toBe(geral('r3'));
    expect(c.variacao).toBeCloseTo(variacaoSobrePrimeira(geral('r3'), geral('r1')) ?? Number.NaN);
  });

  it('Clássica só com rodadas Blender: o seu PC fica fora do placar (a Clássica não entra pela base)', () => {
    const b = rodadaBlender('b', '2026-12-10');
    const r = rankingDaBateria('classica', [b], notasDe([b]), specsExemplo);
    expect(r.rodadas).toEqual([]);
    expect(r.seuPc).toBeNull();
    expect(r.linhas).toHaveLength(22);
    expect(r.posicao).toBeNull();
    expect(r.variacao).toBeNull();
  });

  it('uma rodada Blender só: no placar, sem variação', () => {
    const b = rodadaBlender('b', '2026-12-10');
    const notas = notasDe([b, ...rodadasExemplo]);
    const r = rankingDaBateria('blender', [b, ...rodadasExemplo], notas, specsExemplo);
    expect(r.seuPc).toMatchObject({ geral: notas.get('b')?.geral, pelaBase: false });
    expect(r.variacao).toBeNull();
  });
});

describe('v0.12.0: os testes da bateria de cada rodada (Rodadas)', () => {
  it('os que faltam são os da bateria da rodada, na ordem em que rodam; sem o campo, os da Clássica', () => {
    const r3 = rodadasExemplo.find((r) => r.id === 'r3');
    if (!r3) throw new Error('rodada de exemplo sumiu');
    expect(testesFaltandoNaBateria(r3)).toEqual(['furmark2']);
    const b = rodadaBlender('b', '2026-12-10');
    expect(testesFaltandoNaBateria(b)).toEqual([]);
    const soCpu: Rodada = { ...b, resultados: b.resultados.filter((x) => x.bench === 'hwinfo' || x.bench === 'blender-cpu') };
    expect(testesFaltandoNaBateria(soCpu)).toEqual(['blender-gpu', 'crystaldiskmark']);
    expect(testesFaltandoNaBateria(rodada('v', '2026-12-01'))).toEqual(['hwinfo', 'cpuz', 'furmark2', 'crystaldiskmark']);
    expect(testesFaltandoNaBateria(rodada('v', '2026-12-01', { bateria: 'blender' }))).toEqual([
      'hwinfo',
      'blender-cpu',
      'blender-gpu',
      'crystaldiskmark',
    ]);
  });

  it('o Blender sem a pontuação (faltou uma cena, ou as cenas em dispositivos diferentes) também falta', () => {
    const b = rodadaBlender('b', '2026-12-10');
    const valoresDe = (bench: string, valores: Record<string, number>): Rodada => ({
      ...b,
      resultados: b.resultados.map((x) => (x.bench === bench ? { ...x, valores } : x)),
    });
    // Só monster e junkshop no processador (sem pontos); a placa com pontos 0.
    const semPontos = valoresDe('blender-cpu', { monster: 84.6, junkshop: 57.9 });
    expect(testesFaltandoNaBateria(semPontos)).toEqual(['blender-cpu']);
    expect(testesFaltandoNaBateria(valoresDe('blender-gpu', { pontos: 0 }))).toEqual(['blender-gpu']);
    // Os outros testes contam com o que tiverem (como na Clássica).
    expect(testesFaltandoNaBateria(valoresDe('hwinfo', {}))).toEqual([]);
  });

  it('os resultados da bateria: o Cinebench de uma rodada antiga fica de fora', () => {
    const antiga = rodada('a', '2026-11-01', {
      resultados: [
        { bench: 'cinebench2024', origem: 'digitado', valores: { multi: 842 } },
        { bench: 'cpuz', origem: 'digitado', valores: { multi: 6000 } },
      ],
    });
    expect(resultadosDaBateria(antiga).map((x) => x.bench)).toEqual(['cpuz']);
    const b = rodadaBlender('b', '2026-12-10');
    expect(resultadosDaBateria(b).map((x) => x.bench)).toEqual(['hwinfo', 'blender-cpu', 'blender-gpu', 'crystaldiskmark']);
  });
});
