import { describe, expect, it } from 'vitest';
import { iniciaisCompletas, limparIniciais } from './iniciais';

describe('limparIniciais', () => {
  it('deixa só A–Z em maiúsculas, no máximo 3', () => {
    expect(limparIniciais('j1b@a')).toBe('JBA');
    expect(limparIniciais('abcdef')).toBe('ABC');
    expect(limparIniciais('  x ')).toBe('X');
  });

  it('tira o acento em vez de apagar a letra', () => {
    expect(limparIniciais('ção')).toBe('CAO');
    expect(limparIniciais('Ébê')).toBe('EBE');
  });

  it('devolve vazio quando não sobra letra', () => {
    expect(limparIniciais('123 !?')).toBe('');
  });
});

describe('iniciaisCompletas', () => {
  it('só aceita exatamente 3 letras maiúsculas', () => {
    expect(iniciaisCompletas('JBA')).toBe(true);
    expect(iniciaisCompletas('JB')).toBe(false);
    expect(iniciaisCompletas('jba')).toBe(false);
    expect(iniciaisCompletas('JBAA')).toBe(false);
  });
});
