import { describe, expect, it } from 'vitest';
import { IDS_TEMAS } from '../../domain/temas';
import { LOGOS_TEMA, logoDoTema } from './artes';

describe('LogoTema: a logo de cada tema (v0.10.0)', () => {
  it('Cerejeira, Mangá, Garagem e Natureza têm a própria logo; Padrão, Claro e OCCT ficam com o LogoAgua', () => {
    expect(logoDoTema('cerejeira')?.src).toMatch(/logo-sakura\.webp$/);
    expect(logoDoTema('manga')?.src).toMatch(/logo-manga\.webp$/);
    expect(logoDoTema('garagem')?.src).toMatch(/logo-garagem\.webp$/);
    expect(logoDoTema('natureza')?.src).toMatch(/logo-natureza\.webp$/);
    for (const tema of ['padrao', 'claro', 'occt'] as const) expect(logoDoTema(tema)).toBeNull();
  });

  it('cada tema com arte tem uma logo diferente, com o tamanho do arquivo', () => {
    const logos = IDS_TEMAS.map(logoDoTema).filter((l) => l !== null);
    expect(logos).toHaveLength(4);
    expect(new Set(logos.map((l) => l.src)).size).toBe(4);
    for (const l of Object.values(LOGOS_TEMA)) {
      expect(l.largura).toBe(256);
      expect(l.altura).toBeGreaterThan(200);
    }
  });
});
