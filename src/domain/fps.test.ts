import { describe, expect, it } from 'vitest';
import { gpuPorId, igpuPorId, type PecaBaseGpu, type PecaBaseIgpu } from './base';
import {
  arredondarFps,
  conferirMedido,
  DICA_ABAIXO,
  estimarFps,
  FAIXA_FPS,
  faixaParaMostrar,
  mediana,
  medianaPonderada,
  pesoFinal,
  processadorPodeSegurar,
  type CyberpunkMedido,
  type EntradaFps,
  type FpsEstimado,
  type ResultadoFps,
} from './fps';
import { DADOS_FPS, ehDadosFps, type BancadaFps, type DadosFps, type PublicadoFps } from './fpsDados';

/* ------------------------------------------------------------------ */
/* Dados de teste                                                      */
/* ------------------------------------------------------------------ */

function placa(id: string): PecaBaseGpu {
  return { id, nome: id, apelidos: [], metricas: {}, fabricante: 'NVIDIA' };
}

const IGPU: PecaBaseIgpu = { id: 'radeon-vega-7-ryzen-5-5600g', nome: 'Radeon Vega 7', apelidos: [], metricas: {}, cpu: 'Ryzen 5 5600G' };

function bancada(n: number, placas: number, peso: number): BancadaFps {
  return { url: `https://www.techspot.com/review/${n}-teste/`, site: 'TechSpot', data: '2025-01-01', placas, peso };
}

function pub(fps: number): PublicadoFps {
  return { fps, fontes: 1, sites: 1, presetDiferente: false, lista: [{ fonte: 0, fps }] };
}

const VALIDACAO = { casos: 100, erroMediano: 0.1, p80: 0.2, dentro: 0.8 };

/**
 * Jogo "jogo": 3 bancadas (pesos 1,5 com 10 placas, 2 e 3 com 3 placas); publicado nas placas a, b e
 * c, que também têm o Cyberpunk publicado (razão 2). A placa x tem só o índice interno (40 em 1080p,
 * 28 em 1440p); a y é forte (200) para bater no teto do CS2 (300 em 1080p).
 */
const D: DadosFps = {
  versao: '2026-12-09',
  referencia: 'a',
  jogos: [
    { id: 'jogo', nome: 'Jogo', preset: 'Alto' },
    { id: 'cyberpunk-2077', nome: 'Cyberpunk 2077', preset: 'Alto', ressalva: 'Mistura o patch 1.x com o 2.x.' },
    { id: 'counter-strike-2', nome: 'Counter-Strike 2', preset: 'Muito alto' },
    { id: 'minecraft', nome: 'Minecraft', preset: 'Java, 16 chunks, sem shaders' },
  ],
  indice: {
    '1080p': {
      a: { valor: 100, origem: 'toms' },
      b: { valor: 80, origem: 'toms' },
      c: { valor: 60, origem: 'toms' },
      x: { valor: 40, origem: 'interno' },
      y: { valor: 200, origem: 'interno', toms: 290 },
    },
    '1440p': { x: { valor: 28, origem: 'interno' } },
    '4K': {},
  },
  teto: { 'counter-strike-2': { '1080p': 300 } },
  validacao: { '1080p': VALIDACAO, '1440p': VALIDACAO, '4K': VALIDACAO },
  bancadas: {
    jogo: { '1080p': [bancada(1, 10, 1.5), bancada(2, 3, 2), bancada(3, 3, 3)] },
    'cyberpunk-2077': { '1080p': [bancada(4, 4, 0.8)] },
    'counter-strike-2': { '1080p': [bancada(5, 5, 3)] },
  },
  fontes: [
    { site: 'TechSpot', url: 'https://www.techspot.com/review/1-teste/', data: '2025-01-01', preset: 'High', presetDiferente: false },
    { site: 'ComputerBase', url: 'https://www.computerbase.de/artikel/teste/', data: '2024-01-01', preset: 'Ultra', presetDiferente: true },
  ],
  publicado: {
    jogo: {
      '1080p': {
        a: {
          fps: 150,
          fontes: 2,
          sites: 2,
          presetDiferente: true,
          lista: [
            { fonte: 0, fps: 140 },
            { fonte: 1, fps: 160 },
          ],
        },
        b: pub(120),
        c: pub(90),
      },
    },
    'cyberpunk-2077': { '1080p': { a: pub(75), b: pub(60), c: pub(45) } },
    'counter-strike-2': { '1080p': { a: pub(280) } },
  },
};

const entrada = (gpu: PecaBaseGpu | PecaBaseIgpu | null, extra: Partial<EntradaFps> = {}): EntradaFps => ({
  gpu,
  semPlacaDeVideo: false,
  ...extra,
});

const cyberpunk = (extra: Partial<CyberpunkMedido> = {}): CyberpunkMedido => ({
  fps: 50,
  resolucao: '1080p',
  gpuId: 'x',
  elegivel: true,
  ...extra,
});

function estimativa(r: ResultadoFps): FpsEstimado {
  if (r.tipo !== 'estimativa') throw new Error(`esperava estimativa, veio ${r.tipo}`);
  return r;
}

/* ------------------------------------------------------------------ */

describe('contas', () => {
  it('mediana, mediana ponderada e o peso final (mediana ponderada em logaritmo)', () => {
    expect(mediana([3, 1, 2])).toBe(2);
    expect(mediana([4, 1, 3, 2])).toBe(2.5);
    expect(mediana([])).toBeNaN();
    expect(medianaPonderada([{ valor: 1, peso: 10 }, { valor: 2, peso: 3 }, { valor: 3, peso: 3 }])).toBe(1);
    expect(medianaPonderada([{ valor: 3, peso: 1 }, { valor: 1, peso: 1 }])).toBe(2);
    expect(medianaPonderada([])).toBeNaN();
    expect(pesoFinal([bancada(1, 10, 1.5), bancada(2, 3, 2), bancada(3, 3, 3)])).toBeCloseTo(1.5, 12);
    // Pesos iguais: a mediana comum; com dois, a média geométrica.
    expect(pesoFinal([bancada(1, 3, 1.5), bancada(2, 3, 2), bancada(3, 3, 3)])).toBeCloseTo(2, 12);
    expect(pesoFinal([bancada(2, 3, 2), bancada(3, 3, 3)])).toBeCloseTo(Math.sqrt(6), 12);
  });

  it('os dados de teste têm a forma dos dados do FPS', () => {
    expect(ehDadosFps(D)).toBe(true);
  });
});

describe('estimarFps', () => {
  it('publicado vence: a mediana das fontes, a lista (site, data, preset) e o aviso de preset', () => {
    const r = estimarFps('jogo', '1080p', entrada(placa('a')), D);
    expect(r).toEqual({
      tipo: 'publicado',
      jogoId: 'jogo',
      resolucao: '1080p',
      avisoProcessador: false,
      fps: 150,
      fontes: 2,
      sites: 2,
      presetDiferente: true,
      lista: [
        { site: 'TechSpot', url: 'https://www.techspot.com/review/1-teste/', data: '2025-01-01', preset: 'High', presetDiferente: false, fps: 140 },
        { site: 'ComputerBase', url: 'https://www.computerbase.de/artikel/teste/', data: '2024-01-01', preset: 'Ultra', presetDiferente: true, fps: 160 },
      ],
    });
    // Mesmo com o Cyberpunk do usuário, o publicado vence.
    expect(estimarFps('jogo', '1080p', entrada(placa('a'), { cyberpunk: cyberpunk({ gpuId: 'a' }) }), D).tipo).toBe('publicado');
  });

  it('estimativa: peso final (mediana ponderada pelas placas) × índice, faixa ÷ 1,22 a × 1,22', () => {
    const r = estimativa(estimarFps('jogo', '1080p', entrada(placa('x')), D));
    expect(r.peso).toBeCloseTo(1.5, 12);
    expect(r.porIndice).toBeCloseTo(60, 10);
    expect(r.fps).toBeCloseTo(60, 10);
    expect(r.min).toBeCloseTo(60 / 1.22, 10);
    expect(r.max).toBeCloseTo(60 * 1.22, 10);
    expect(r.indice).toEqual({ valor: 40, origem: 'interno' });
    expect(r.bancadas).toHaveLength(3);
    expect(r).toMatchObject({ segunda: null, semSegunda: 'sem-medicao', teto: null, limitadoPeloTeto: false, validacao: VALIDACAO });
    expect(r).not.toHaveProperty('ressalva');
    expect(FAIXA_FPS).toBe(1.22);
  });

  it('segunda estimativa: Cyberpunk do usuário × mediana(jogo ÷ Cyberpunk), combinada pela média geométrica', () => {
    const r = estimativa(estimarFps('jogo', '1080p', entrada(placa('x'), { cyberpunk: cyberpunk() }), D));
    expect(r.segunda).toEqual({ fps: 100, cyberpunk: 50, razao: 2, placas: 3 });
    expect(r.semSegunda).toBeNull();
    expect(r.porIndice).toBeCloseTo(60, 10);
    expect(r.fps).toBeCloseTo(Math.sqrt(60 * 100), 10);
    expect(r.max).toBeCloseTo(Math.sqrt(6000) * 1.22, 10);
  });

  it('a segunda só entra com preset Alto sem ray tracing, na mesma placa, na mesma resolução e com 3 placas', () => {
    const sem = (c: CyberpunkMedido, dados = D, jogo = 'jogo') =>
      estimativa(estimarFps(jogo, '1080p', entrada(placa('x'), { cyberpunk: c }), dados));
    expect(sem(cyberpunk({ elegivel: false }))).toMatchObject({ segunda: null, semSegunda: 'nao-elegivel' });
    expect(sem(cyberpunk({ gpuId: 'a' }))).toMatchObject({ segunda: null, semSegunda: 'outra-placa' });
    expect(sem(cyberpunk({ resolucao: '1440p' }))).toMatchObject({ segunda: null, semSegunda: 'outra-resolucao' });
    expect(sem(cyberpunk({ fps: 0 }))).toMatchObject({ segunda: null, semSegunda: 'sem-medicao' });
    expect(sem(cyberpunk({ fps: Number.NaN })).semSegunda).toBe('sem-medicao');
    const duasPlacas: DadosFps = { ...D, publicado: { ...D.publicado, 'cyberpunk-2077': { '1080p': { a: pub(75), b: pub(60) } } } };
    expect(sem(cyberpunk(), duasPlacas)).toMatchObject({ segunda: null, semSegunda: 'poucas-placas' });
    // No próprio Cyberpunk não há segunda (o medido já aparece na coluna "Você mediu").
    const proprio = sem(cyberpunk(), D, 'cyberpunk-2077');
    expect(proprio).toMatchObject({ segunda: null, semSegunda: 'mesmo-jogo', ressalva: 'Mistura o patch 1.x com o 2.x.' });
    expect(proprio.fps).toBeCloseTo(32, 10);
    // Sem a segunda, o número é o do índice.
    expect(sem(cyberpunk({ elegivel: false })).fps).toBeCloseTo(60, 10);
  });

  it('teto: nos jogos com teto a estimativa não passa dele (limitadoPeloTeto); nos outros, não há teto', () => {
    const forte = estimativa(estimarFps('counter-strike-2', '1080p', entrada(placa('y')), D));
    expect(forte.porIndice).toBeCloseTo(600, 10);
    expect(forte).toMatchObject({ fps: 300, teto: 300, limitadoPeloTeto: true });
    expect(forte.min).toBeCloseTo(300 / 1.22, 10);
    // A faixa também para no teto (não vai a 300 × 1,22).
    expect(forte.max).toBe(300);
    const fraca = estimativa(estimarFps('counter-strike-2', '1080p', entrada(placa('x')), D));
    expect(fraca).toMatchObject({ teto: 300, limitadoPeloTeto: false });
    expect(fraca.fps).toBeCloseTo(120, 10);
    // Abaixo do teto, mas com o +22% passando dele: o número fica, a faixa para no teto.
    const tetoBaixo: DadosFps = { ...D, teto: { 'counter-strike-2': { '1080p': 130 } } };
    const perto = estimativa(estimarFps('counter-strike-2', '1080p', entrada(placa('x')), tetoBaixo));
    expect(perto).toMatchObject({ teto: 130, limitadoPeloTeto: false, max: 130 });
    expect(perto.fps).toBeCloseTo(120, 10);
    expect(perto.min).toBeCloseTo(120 / 1.22, 10);
    // O teto corta depois da segunda estimativa.
    const comSegunda = estimativa(
      estimarFps('jogo', '1080p', entrada(placa('y'), { cyberpunk: cyberpunk({ gpuId: 'y', fps: 1000 }) }), D),
    );
    expect(comSegunda).toMatchObject({ teto: null, limitadoPeloTeto: false });
    // Nos dados de verdade, só o CS2 e o PUBG têm teto, e só em 1080p e 1440p.
    expect(Object.keys(DADOS_FPS.teto).sort()).toEqual(['counter-strike-2', 'pubg-battlegrounds']);
    for (const t of Object.values(DADOS_FPS.teto)) expect(Object.keys(t)).toEqual(['1080p', '1440p']);
  });

  it('sem número: vídeo integrado, placa fora da base, placa sem índice, sem bancada, Minecraft e jogo adicionado', () => {
    const motivo = (jogo: string, e: EntradaFps, res: '1080p' | '1440p' | '4K' = '1080p') => {
      const r = estimarFps(jogo, res, e, D);
      return r.tipo === 'sem' ? r.motivo : r.tipo;
    };
    expect(motivo('jogo', entrada(null, { semPlacaDeVideo: true }))).toBe('video-integrado');
    expect(motivo('jogo', entrada(IGPU))).toBe('video-integrado');
    // A placa dedicada com o sinal de "sem placa de vídeo" também.
    expect(motivo('jogo', entrada(placa('a'), { semPlacaDeVideo: true }))).toBe('video-integrado');
    expect(motivo('jogo', entrada(null))).toBe('placa-fora-da-base');
    expect(motivo('jogo', entrada(placa('z')))).toBe('placa-sem-indice');
    expect(motivo('jogo', entrada(placa('x')), '1440p')).toBe('sem-bancada');
    expect(motivo('jogo', entrada(placa('x')), '4K')).toBe('placa-sem-indice');
    expect(motivo('minecraft', entrada(placa('a')))).toBe('minecraft');
    expect(motivo('elden-ring', entrada(placa('a')))).toBe('jogo-sem-pesquisa');
    // O jogo vem antes da placa.
    expect(motivo('elden-ring', entrada(IGPU))).toBe('jogo-sem-pesquisa');
    expect(motivo('minecraft', entrada(null, { semPlacaDeVideo: true }))).toBe('minecraft');
    expect(estimarFps('elden-ring', '4K', entrada(null), D)).toEqual({
      tipo: 'sem',
      jogoId: 'elden-ring',
      resolucao: '4K',
      motivo: 'jogo-sem-pesquisa',
    });
  });

  it('aviso do processador: jogos com teto, 1080p e 1440p, CPU-Z single abaixo de 560 (no publicado e na estimativa)', () => {
    const aviso = (jogo: string, gpu: string, cpuSingle?: number) => {
      const r = estimarFps(jogo, '1080p', entrada(placa(gpu), cpuSingle === undefined ? {} : { cpuSingle }), D);
      return r.tipo === 'sem' ? null : r.avisoProcessador;
    };
    expect(aviso('counter-strike-2', 'a', 500)).toBe(true); // publicado
    expect(aviso('counter-strike-2', 'x', 559)).toBe(true); // estimativa
    expect(aviso('counter-strike-2', 'x', 560)).toBe(false);
    expect(aviso('counter-strike-2', 'x')).toBe(false);
    expect(aviso('jogo', 'x', 400)).toBe(false);
    expect(processadorPodeSegurar('counter-strike-2', '1440p', 400, D)).toBe(false);
    expect(processadorPodeSegurar('counter-strike-2', '1080p', Number.NaN, D)).toBe(false);
    // Nos dados de verdade.
    expect(processadorPodeSegurar('pubg-battlegrounds', '1440p', 500)).toBe(true);
    expect(processadorPodeSegurar('counter-strike-2', '4K', 500)).toBe(false);
    expect(processadorPodeSegurar('fortnite', '1080p', 500)).toBe(false);
  });
});

describe('arredondamento pra mostrar', () => {
  it('abaixo de 20, uma casa; de 20 a 99, inteiro; de 100 pra cima, de 5 em 5 na faixa e inteiro no publicado', () => {
    expect(arredondarFps(12.34, 'faixa')).toBe(12.3);
    expect(arredondarFps(12.34, 'publicado')).toBe(12.3);
    expect(arredondarFps(19.96, 'faixa')).toBe(20);
    expect(arredondarFps(57.5, 'faixa')).toBe(58);
    expect(arredondarFps(99.4, 'publicado')).toBe(99);
    expect(arredondarFps(99.6, 'faixa')).toBe(100);
    expect(arredondarFps(157.4, 'faixa')).toBe(155);
    expect(arredondarFps(157.6, 'faixa')).toBe(160);
    expect(arredondarFps(157.4, 'publicado')).toBe(157);
    const r = estimativa(estimarFps('jogo', '1080p', entrada(placa('x'), { cyberpunk: cyberpunk() }), D));
    // 77,46 ÷ 1,22 = 63,49 e × 1,22 = 94,50.
    expect(faixaParaMostrar(r)).toEqual({ min: 63, max: 95 });
    const forte = estimativa(estimarFps('counter-strike-2', '1080p', entrada(placa('y')), D));
    // 300 ÷ 1,22 = 245,9, de 5 em 5; o máximo é o teto (300).
    expect(faixaParaMostrar(forte)).toEqual({ min: 245, max: 300 });
  });
});

describe('conferirMedido', () => {
  it('estimativa: dentro da faixa, acima ou abaixo (com a dica)', () => {
    const r = estimarFps('jogo', '1080p', entrada(placa('x')), D); // 60: 49,2 a 73,2
    expect(conferirMedido(r, 60)).toEqual({ situacao: 'dentro', texto: 'dentro do esperado' });
    expect(conferirMedido(r, 50)?.situacao).toBe('dentro');
    expect(conferirMedido(r, 80)).toEqual({ situacao: 'acima', texto: 'acima do esperado' });
    expect(conferirMedido(r, 40)).toEqual({ situacao: 'abaixo', texto: 'abaixo do esperado', dica: DICA_ABAIXO });
    expect(DICA_ABAIXO).toBe('Confira o preset, o ray tracing e o driver.');
  });

  it('estimativa: confere com os números da tela (o medido e a faixa arredondados), não com a conta crua', () => {
    // 77,46 FPS: a conta dá 63,49 a 94,50; a tela mostra 63 a 95 e o medido 94,6 como "95".
    const r = estimarFps('jogo', '1080p', entrada(placa('x'), { cyberpunk: cyberpunk() }), D);
    expect(conferirMedido(r, 94.6)?.situacao).toBe('dentro');
    expect(conferirMedido(r, 63.2)?.situacao).toBe('dentro');
    expect(conferirMedido(r, 95.6)?.situacao).toBe('acima');
    expect(conferirMedido(r, 62.4)?.situacao).toBe('abaixo');
    // Cortada pelo teto: a faixa vai até ele (245 a 300), e acima dele é "acima do esperado".
    const forte = estimarFps('counter-strike-2', '1080p', entrada(placa('y')), D);
    expect(conferirMedido(forte, 300)?.situacao).toBe('dentro');
    expect(conferirMedido(forte, 320)?.situacao).toBe('acima');
  });

  it('publicado: a ±22% (÷ 1,22 a × 1,22); sem número esperado ou medido inválido, null', () => {
    const r = estimarFps('jogo', '1080p', entrada(placa('a')), D); // 150: 122,95 a 183
    expect(conferirMedido(r, 180)?.situacao).toBe('dentro');
    expect(conferirMedido(r, 125)?.situacao).toBe('dentro');
    expect(conferirMedido(r, 190)?.situacao).toBe('acima');
    expect(conferirMedido(r, 120)?.situacao).toBe('abaixo');
    expect(conferirMedido(estimarFps('minecraft', '1080p', entrada(placa('a')), D), 100)).toBeNull();
    expect(conferirMedido(r, 0)).toBeNull();
    expect(conferirMedido(r, Number.NaN)).toBeNull();
  });
});

describe('com os dados de verdade (fps.json)', () => {
  const rx9060 = gpuPorId('amd-radeon-rx-9060-xt-16gb');
  const gtx1650 = gpuPorId('geforce-gtx-1650');

  it('a RX 9060 XT 16 GB do PC de exemplo: Cyberpunk e CS2 publicados em 1080p, Death Stranding estimado', () => {
    expect(rx9060).not.toBeNull();
    const cp = estimarFps('cyberpunk-2077', '1080p', entrada(rx9060));
    expect(cp).toMatchObject({ tipo: 'publicado', fps: 118 });
    expect(estimarFps('counter-strike-2', '1080p', entrada(rx9060))).toMatchObject({ tipo: 'publicado', fps: 209.7 });
    const ds = estimativa(estimarFps('death-stranding', '1080p', entrada(rx9060)));
    expect(ds.indice).toEqual({ valor: 98.3, origem: 'toms' });
    expect(ds.bancadas.length).toBeGreaterThanOrEqual(3);
    expect(ds.fps).toBeGreaterThan(ds.min);
    expect(ds.fps).toBeLessThan(ds.max);
    expect(ds.validacao).toEqual(DADOS_FPS.validacao['1080p']);
  });

  it('a GTX 1650 (fora da Tom): estimativa pelo índice interno em 1080p e sem índice em 4K', () => {
    expect(estimativa(estimarFps('fortnite', '1080p', entrada(gtx1650))).indice.origem).toBe('interno');
    expect(estimarFps('fortnite', '4K', entrada(gtx1650))).toMatchObject({ tipo: 'sem', motivo: 'placa-sem-indice' });
    expect(estimarFps('fortnite', '1080p', entrada(gtx1650))).toMatchObject({ ressalva: expect.stringContaining('Alto') });
  });

  it('RTX 4060, Death Stranding em 1440p: o medido dentro da faixa da tela ("86–130") fica dentro do esperado', () => {
    const r = estimativa(estimarFps('death-stranding', '1440p', entrada(gpuPorId('geforce-rtx-4060'))));
    expect(faixaParaMostrar(r)).toEqual({ min: 86, max: 130 });
    // A conta crua: 86,19 a 128,29 (o 129 e o 86,1 ficavam de fora).
    expect(r.max).toBeLessThan(129);
    expect(r.min).toBeGreaterThan(86.1);
    expect(conferirMedido(r, 129)?.situacao).toBe('dentro');
    expect(conferirMedido(r, 86.1)?.situacao).toBe('dentro');
    expect(conferirMedido(r, 131)?.situacao).toBe('acima');
    expect(conferirMedido(r, 85.4)?.situacao).toBe('abaixo');
  });

  it('vídeo integrado da base e Minecraft ficam sem número; nenhuma estimativa (nem a faixa) passa do teto', () => {
    expect(estimarFps('counter-strike-2', '1080p', entrada(igpuPorId('radeon-vega-7-ryzen-5-5600g')))).toMatchObject({
      motivo: 'video-integrado',
    });
    expect(estimarFps('minecraft', '1440p', entrada(rx9060))).toMatchObject({ tipo: 'sem', motivo: 'minecraft' });
    for (const [jogo, porResolucao] of Object.entries(DADOS_FPS.teto)) {
      for (const [res, teto] of Object.entries(porResolucao) as ['1080p' | '1440p', number][]) {
        for (const id of Object.keys(DADOS_FPS.indice[res])) {
          const r = estimarFps(jogo, res, entrada(gpuPorId(id)));
          if (r.tipo !== 'estimativa') continue;
          expect(r.fps).toBeLessThanOrEqual(teto);
          expect(r.max).toBeLessThanOrEqual(teto);
        }
      }
    }
    // A RTX 5090 e a 5080 batem no teto do CS2 em 1080p (489): a faixa vai até ele, não até 595.
    const teto = DADOS_FPS.teto['counter-strike-2']?.['1080p'];
    for (const id of ['geforce-rtx-5090', 'geforce-rtx-5080']) {
      expect(estimarFps('counter-strike-2', '1080p', entrada(gpuPorId(id)))).toMatchObject({ limitadoPeloTeto: true, fps: teto, max: teto });
    }
    // A RX 9070 fica abaixo do teto (424), mas o +22% passaria dele: a faixa para no teto também.
    expect(estimarFps('counter-strike-2', '1080p', entrada(gpuPorId('amd-radeon-rx-9070')))).toMatchObject({ limitadoPeloTeto: false, max: teto });
  });
});
