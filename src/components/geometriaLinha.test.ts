import { describe, expect, it } from 'vitest';
import { afastarRotulos, escalaY, melhorPonto, pontosDaLinha, type AreaLinha } from './geometriaLinha';

const area: AreaLinha = { x0: 0, x1: 200, topo: 0, base: 100 };

describe('pontosDaLinha', () => {
  it('espalha as rodadas no eixo X e põe o valor na escala do eixo Y', () => {
    const { pontos, caminho } = pontosDaLinha([0, 50, 100], area, { min: 0, max: 100 });
    expect(pontos.map((p) => [p.x, p.y])).toEqual([
      [0, 100],
      [100, 50],
      [200, 0],
    ]);
    expect(caminho).toBe('M0.0,100.0L100.0,50.0L200.0,0.0');
  });

  it('ponto faltando: some do desenho, mas a linha liga os que existem, sem mudar o X dos outros', () => {
    const { pontos, caminho } = pontosDaLinha([10, null, 30, null], { ...area, x1: 300 }, { min: 0, max: 100 });
    expect(pontos.map((p) => p.indice)).toEqual([0, 2]);
    expect(pontos.map((p) => p.x)).toEqual([0, 200]);
    expect(caminho).toBe('M0.0,90.0L200.0,70.0');
  });

  it('1 ponto só: no meio do eixo X e sem linha', () => {
    const um = pontosDaLinha([7482], area, { min: 7000, max: 8000 });
    expect(um.pontos).toHaveLength(1);
    expect(um.pontos[0]).toMatchObject({ indice: 0, x: 100, valor: 7482 });
    expect(um.pontos[0]?.y).toBeCloseTo(51.8);
    expect(um.caminho).toBe('');
    // Várias rodadas, mas só uma com valor: o ponto fica na posição dela, sem linha.
    const soUm = pontosDaLinha([null, 74, null], area, { min: 70, max: 85 });
    expect(soUm.pontos.map((p) => p.x)).toEqual([100]);
    expect(soUm.caminho).toBe('');
    expect(pontosDaLinha([], area, { min: 0, max: 1 })).toEqual({ pontos: [], caminho: '' });
  });

  it('NaN e Infinity ficam de fora (como ponto faltando)', () => {
    const { pontos } = pontosDaLinha([Number.NaN, 10, Number.POSITIVE_INFINITY], area, { min: 0, max: 100 });
    expect(pontos.map((p) => p.indice)).toEqual([1]);
  });

  it('escala com min e max iguais não divide por zero', () => {
    const { pontos } = pontosDaLinha([5, 5], area, { min: 5, max: 5 });
    expect(pontos.every((p) => Number.isFinite(p.y))).toBe(true);
  });
});

describe('escalaY', () => {
  it('4 marcas redondas que cobrem as notas das rodadas de exemplo', () => {
    expect(escalaY([7051, 7482, 6990], 100, 10000)).toEqual({ min: 6750, max: 7500, marcas: [6750, 7000, 7250, 7500] });
  });

  it('temperaturas: passo mínimo de 5 °C, e de 10 quando 5 não cobre', () => {
    expect(escalaY([74, 75], 5).marcas).toEqual([70, 75, 80, 85]);
    expect(escalaY([86, 74, 75, 78, 75, 71], 5).marcas).toEqual([70, 80, 90, 100]);
  });

  it('não passa do teto quando dá pra caber embaixo dele', () => {
    const e = escalaY([9900, 10000], 100, 10000);
    expect(e.max).toBe(10000);
    expect(e.min).toBeLessThanOrEqual(9900);
  });

  it('o teto só puxa a escala pra baixo se o menor valor continua dentro dela', () => {
    const e = escalaY([5000, 9990], 100, 10000);
    expect(e.min).toBeLessThanOrEqual(5000);
    expect(e.max).toBeGreaterThanOrEqual(9990);
    expect(e.max).toBe(10000);
    const puxada = escalaY([6100, 9990], 100, 10000);
    expect(puxada).toEqual({ min: 4000, max: 10000, marcas: [4000, 6000, 8000, 10000] });
  });

  it('sem valores, ainda devolve 4 marcas', () => {
    expect(escalaY([], 5).marcas).toHaveLength(4);
  });
});

describe('melhorPonto', () => {
  const pontos = pontosDaLinha([86, 74, 75], area, { min: 70, max: 90 }).pontos;
  it('maior ou menor valor (temperatura: menor é melhor)', () => {
    expect(melhorPonto(pontos, 'menor')?.valor).toBe(74);
    expect(melhorPonto(pontos, 'maior')?.valor).toBe(86);
    expect(melhorPonto([], 'maior')).toBeUndefined();
  });

  it('no empate, o mais recente', () => {
    const iguais = pontosDaLinha([75, 80, 75], area, { min: 70, max: 90 }).pontos;
    expect(melhorPonto(iguais, 'menor')?.indice).toBe(2);
    const notas = pontosDaLinha([7000, 7400, 7400], area, { min: 6000, max: 8000 }).pontos;
    expect(melhorPonto(notas, 'maior')?.indice).toBe(2);
  });
});

describe('afastarRotulos', () => {
  it('valores iguais ou próximos se afastam em volta do meio; os longe ficam onde estão', () => {
    expect(afastarRotulos([100, 100], 12)).toEqual([94, 106]);
    // A ordem da entrada é mantida: quem estava acima continua acima.
    expect(afastarRotulos([105, 100], 12)).toEqual([108.5, 96.5]);
    expect(afastarRotulos([40, 120], 12)).toEqual([40, 120]);
    expect(afastarRotulos([50], 12)).toEqual([50]);
    expect(afastarRotulos([], 12)).toEqual([]);
  });

  it('três colados viram um grupo espalhado, sem sobrar sobreposição', () => {
    const ys = afastarRotulos([100, 101, 102], 12);
    const ordenados = [...ys].sort((a, b) => a - b);
    expect(ordenados[1]! - ordenados[0]!).toBeCloseTo(12);
    expect(ordenados[2]! - ordenados[1]!).toBeCloseTo(12);
    expect(ys[1]).toBeCloseTo(101);
  });
});
