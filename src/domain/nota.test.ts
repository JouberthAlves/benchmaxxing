import { describe, expect, it } from 'vitest';
import { calcularNotaGeral, NOTA_MAXIMA, ORDEM_NOTA, PESOS } from './nota';

describe('PESOS', () => {
  it('somam 100 e cobrem todos os itens da ordem', () => {
    expect(Object.values(PESOS).reduce((a, b) => a + b, 0)).toBe(100);
    expect([...ORDEM_NOTA].sort()).toEqual(Object.keys(PESOS).sort());
  });
});

describe('calcularNotaGeral', () => {
  it('faz a média ponderada pelos pesos', () => {
    // (25 × 8000 + 75 × 4000) ÷ 100 = 5000
    expect(
      calcularNotaGeral([
        { nota: 8000, peso: 25 },
        { nota: 4000, peso: 75 },
      ]),
    ).toBe(5000);
  });

  it('arredonda pro inteiro mais perto', () => {
    // (1 × 1 + 2 × 2) ÷ 3 = 1,67 → 2
    expect(
      calcularNotaGeral([
        { nota: 1, peso: 1 },
        { nota: 2, peso: 2 },
      ]),
    ).toBe(2);
  });

  it('limita cada nota de 0 a 10.000 antes da média', () => {
    expect(
      calcularNotaGeral([
        { nota: 20000, peso: 1 },
        { nota: -5000, peso: 1 },
      ]),
    ).toBe(NOTA_MAXIMA / 2);
  });

  it('devolve 0 sem itens ou com peso total zero', () => {
    expect(calcularNotaGeral([])).toBe(0);
    expect(calcularNotaGeral([{ nota: 9000, peso: 0 }])).toBe(0);
  });

  it('com os pesos de hoje, só a GPU no máximo dá 30% da escala', () => {
    const notas = ORDEM_NOTA.map((t) => ({ nota: t === 'gpu' ? NOTA_MAXIMA : 0, peso: PESOS[t] }));
    expect(calcularNotaGeral(notas)).toBe(3000);
  });
});
