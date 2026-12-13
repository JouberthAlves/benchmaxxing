import { describe, expect, it } from 'vitest';
import { conferirChaveDigitada, MAX_CHAVE, rotuloChaveSalva, TEXTO_O_QUE_VAI_IA, textoChaveSalva } from './chaveIa';

describe('conferirChaveDigitada (v0.14.0)', () => {
  it('aceita a chave, sem os espaços das pontas', () => {
    expect(conferirChaveDigitada('  sk-ant-api03-abc_DEF-123\n')).toEqual({ ok: true, chave: 'sk-ant-api03-abc_DEF-123' });
  });

  it('recusa vazio, espaço no meio, longa demais e o que não é chave da Anthropic', () => {
    expect(conferirChaveDigitada('   ').ok).toBe(false);
    expect(conferirChaveDigitada('sk-ant-api03 abc').ok).toBe(false);
    expect(conferirChaveDigitada(`sk-ant-${'a'.repeat(MAX_CHAVE)}`).ok).toBe(false);
    const outra = conferirChaveDigitada('sk-proj-abc123');
    expect(outra).toEqual({ ok: false, erro: expect.stringContaining('sk-ant-') });
  });
});

describe('textos da chave (v0.14.0)', () => {
  it('"Chave salva, termina em ••••abcd" e o rótulo sem os pontos', () => {
    expect(textoChaveSalva({ final: 'abcd' })).toBe('Chave salva, termina em ••••abcd');
    expect(rotuloChaveSalva({ final: 'abcd' })).toBe('Chave salva, termina em abcd');
    expect(textoChaveSalva({ final: null })).toBe('Chave salva.');
  });

  it('o texto do que vai diz o que nunca vai', () => {
    expect(TEXTO_O_QUE_VAI_IA).toMatch(/nome de usuário, pasta ou número de série/);
  });
});
