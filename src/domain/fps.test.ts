import { describe, expect, it } from 'vitest';
import { estimarFaixas, RESOLUCOES, type JogoFps } from './fps';

const jogo: JogoFps = { jogo: 'Teste', preset: 'Alto', base1080: [100, 120], fator1440: 0.7, fator4k: 0.4 };

describe('estimarFaixas', () => {
  it('gera uma faixa por resolução, na ordem 1080p, 1440p e 4K', () => {
    const faixas = estimarFaixas([jogo], 1);
    expect(faixas.map((f) => f.resolucao)).toEqual([...RESOLUCOES]);
    expect(faixas.every((f) => f.jogo === 'Teste' && f.preset === 'Alto')).toBe(true);
  });

  it('aplica o fator da configuração e o da resolução, de 5 em 5', () => {
    const [f1080, f1440, f4k] = estimarFaixas([jogo], 1.1);
    expect(f1080).toMatchObject({ min: 110, max: 130 }); // 110 e 132 → 130
    expect(f1440).toMatchObject({ min: 75, max: 90 }); // 77 → 75 e 92,4 → 90
    expect(f4k).toMatchObject({ min: 45, max: 55 }); // 44 → 45 e 52,8 → 55
  });

  it('abaixo de 20 FPS arredonda pra inteiro, nunca menos de 1', () => {
    const fraco: JogoFps = { ...jogo, base1080: [10, 12] };
    const [f1080, , f4k] = estimarFaixas([fraco], 0.5);
    expect(f1080).toMatchObject({ min: 5, max: 6 });
    expect(f4k?.min).toBe(2);
    expect(estimarFaixas([fraco], 0.01)[0]?.min).toBe(1);
  });

  it('o máximo é sempre maior que o mínimo', () => {
    const estreito: JogoFps = { ...jogo, base1080: [100, 101] };
    for (const f of estimarFaixas([estreito], 1)) expect(f.max).toBeGreaterThan(f.min);
  });
});
