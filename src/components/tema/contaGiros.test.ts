import { describe, expect, it } from 'vitest';
import { anguloDaFracao, arco, fracaoDaNota, GIRO, marcas, pontoNoArco } from './contaGiros';

describe('conta-giros da Garagem (v0.10.0)', () => {
  it('arco de 240°, de 150° a 390°', () => {
    expect(GIRO.fim - GIRO.inicio).toBe(240);
    expect(anguloDaFracao(0)).toBe(150);
    expect(anguloDaFracao(1)).toBe(390);
    expect(anguloDaFracao(0.5)).toBe(270); // ponteiro pra cima na metade
    expect(pontoNoArco(270, 10)).toEqual({ x: GIRO.cx, y: GIRO.cy - 10 });
  });

  it('nota vira fração do arco; acima de 10.000 passa do fim; sem nota, no zero', () => {
    expect(fracaoDaNota(0)).toBe(0);
    expect(fracaoDaNota(7161)).toBeCloseTo(0.7161, 6);
    expect(fracaoDaNota(10000)).toBe(1);
    expect(fracaoDaNota(10001)).toBeGreaterThan(1);
    expect(fracaoDaNota(-5)).toBe(0);
    expect(fracaoDaNota(Number.NaN)).toBe(0);
  });

  it('marcas de 0 a 10, vermelhas nos últimos 20%, números nas pares', () => {
    const m = marcas();
    expect(m.map((x) => x.valor)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(m.filter((x) => x.vermelha).map((x) => x.valor)).toEqual([8, 9, 10]);
    expect(m.filter((x) => x.texto).map((x) => x.valor)).toEqual([0, 2, 4, 6, 8, 10]);
    expect(m.filter((x) => x.grande).map((x) => x.valor)).toEqual([0, 5, 10]);
  });

  it('o arco grande usa a flag de arco longo', () => {
    expect(arco(150, 390)).toMatch(/ 0 1 1 /);
    expect(arco(342, 390)).toMatch(/ 0 0 1 /);
  });
});
