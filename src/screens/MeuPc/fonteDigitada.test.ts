import { describe, expect, it } from 'vitest';
import { anuncioDaPeca, fonteAoConfirmar } from './fonteDigitada';

const fonte600 = { watts: 600, certificacao: '80 Plus Gold' };

describe('fonteAoConfirmar (v0.13.0)', () => {
  it('número fora da faixa não grava: a fonte de antes fica', () => {
    expect(fonteAoConfirmar('2500', fonte600, '80 Plus')).toBeUndefined();
    expect(fonteAoConfirmar('50', fonte600, '80 Plus')).toBeUndefined();
    expect(fonteAoConfirmar('650,5', fonte600, '80 Plus')).toBeUndefined();
  });

  it('número válido grava com a certificação que já estava', () => {
    expect(fonteAoConfirmar('750', fonte600, '80 Plus')).toEqual({ watts: 750, certificacao: '80 Plus Gold' });
    expect(fonteAoConfirmar('750', null, '80 Plus Bronze')).toEqual({ watts: 750, certificacao: '80 Plus Bronze' });
  });

  it('vazio grava "Não sei"; sem mudança, não grava', () => {
    expect(fonteAoConfirmar('', fonte600, '80 Plus')).toBeNull();
    expect(fonteAoConfirmar('  ', null, '80 Plus')).toBeUndefined();
    expect(fonteAoConfirmar('600', fonte600, '80 Plus')).toBeUndefined();
  });
});

describe('anuncioDaPeca (v0.13.0)', () => {
  it('diz a peça e o nome novo', () => {
    expect(anuncioDaPeca('CPU', 'Ryzen 3 1200')).toBe('CPU: Ryzen 3 1200.');
  });
});
