import { describe, expect, it } from 'vitest';
import { rotuloAbrirPasta, rotuloVerNota, textoExcluirRodada } from './textos';

describe('textos da lista de rodadas (v0.13.0)', () => {
  it('o nome acessível começa com o texto visível do botão (WCAG 2.5.3)', () => {
    expect(rotuloVerNota('Rodada 3 · driver novo')).toMatch(/^Ver nota /);
    expect(rotuloAbrirPasta('Rodada 3 · driver novo')).toMatch(/^Abrir pasta /);
    expect(rotuloVerNota('Rodada 3')).toContain('Rodada 3');
  });

  it('a pasta dos originais só aparece no texto do desktop', () => {
    expect(textoExcluirRodada(true)).toContain('pasta');
    expect(textoExcluirRodada(false)).not.toContain('pasta');
    expect(textoExcluirRodada(false)).toBe('Não dá pra desfazer.');
  });
});
