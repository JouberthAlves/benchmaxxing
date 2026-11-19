import { describe, expect, it } from 'vitest';
import { contarDigitos, limparNumero, MAX_DIGITOS } from './numeroDigitado';

describe('limparNumero', () => {
  it('deixa só dígitos e a primeira vírgula', () => {
    expect(limparNumero('631,2')).toBe('631,2');
    expect(limparNumero('6.710,5 pts')).toBe('6710,5');
    expect(limparNumero('1,2,3')).toBe('1,23');
  });

  it(`corta em ${MAX_DIGITOS} dígitos, sem contar a vírgula`, () => {
    expect(limparNumero('123456789')).toBe('1234567');
    expect(limparNumero('12345,6789')).toBe('12345,67');
  });

  it('texto sem número fica vazio', () => {
    expect(limparNumero('abc')).toBe('');
  });
});

describe('contarDigitos', () => {
  it('conta só os dígitos', () => {
    expect(contarDigitos('6.710,5')).toBe(5);
    expect(contarDigitos('')).toBe(0);
  });
});
