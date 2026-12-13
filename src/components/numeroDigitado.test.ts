import { describe, expect, it } from 'vitest';
import { CENAS_BLENDER } from '../domain/blender/tipos';
import { lerNumero } from '../domain/formato';
import { problemaDoDigitado, type DigitadoBlender } from '../screens/NovaRodada/blender';
import {
  contarDigitos,
  erroDoNumero,
  invalidosTudoOuNada,
  limparNumero,
  MAX_DIGITOS,
  teclaNumeroBloqueada,
  textoColado,
} from './numeroDigitado';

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

  // v0.13.0: o CPU-Z e o CrystalDiskMark mostram "559.6" e "5786.03": não pode virar 5596 e 578603.
  it('o ponto sozinho é a vírgula decimal', () => {
    expect(limparNumero('559.6')).toBe('559.6');
    expect(lerNumero(limparNumero('559.6'))).toBe(559.6);
    expect(lerNumero(limparNumero('5786.03'))).toBe(5786.03);
    expect(limparNumero('559.')).toBe('559.');
    expect(lerNumero(limparNumero('559.'))).toBe(559);
  });

  it('com vírgula ou com mais de um ponto, os pontos são de milhar', () => {
    expect(limparNumero('1.234.567')).toBe('1234567');
    expect(limparNumero('6.710,')).toBe('6710,');
    // Digitado tecla a tecla em pt-BR: "6.710" e depois a vírgula.
    expect(lerNumero(limparNumero(`${limparNumero('6.710')},5`))).toBe(6710.5);
  });
});

describe('textoColado', () => {
  it('aceita número com ponto decimal, com vírgula ou com milhar bem agrupado', () => {
    expect(textoColado(' 559.6 ')).toBe('559.6');
    expect(textoColado('631,2')).toBe('631,2');
    expect(limparNumero(textoColado('1.234,5') ?? '')).toBe('1234,5');
    expect(limparNumero(textoColado('1.234.567') ?? '')).toBe('1234567');
  });

  it('ignora o que não é número inteiro', () => {
    expect(textoColado('12a,3,4')).toBeNull();
    expect(textoColado('1.2.3')).toBeNull();
    expect(textoColado('-5')).toBeNull();
    expect(textoColado('1e5')).toBeNull();
  });
});

describe('teclaNumeroBloqueada (v0.13.0: a tecla no CampoNumero)', () => {
  /** Como o aoTeclar do CampoNumero: o valor sem a seleção [inicio, fim). */
  const bloqueia = (tecla: string, valor: string, inicio = valor.length, fim = inicio) =>
    teclaNumeroBloqueada(tecla, valor.slice(0, inicio) + valor.slice(fim));

  it('um segundo ponto não entra: "559.6" fica "559.6", não vira 5596', () => {
    expect(bloqueia('.', '559.6')).toBe(true);
    expect(bloqueia('.', '12.55', 2)).toBe(true);
  });

  it('ponto depois de vírgula não entra; vírgula depois de ponto entra ("1.234,5")', () => {
    expect(bloqueia('.', '559,6')).toBe(true);
    expect(bloqueia(',', '1.234')).toBe(false);
    expect(bloqueia(',', '12,5')).toBe(true);
  });

  it('o primeiro ponto entra, e o que substitui a seleção com o ponto também', () => {
    expect(bloqueia('.', '559')).toBe(false);
    expect(bloqueia('.', '559.6', 3, 5)).toBe(false);
    expect(bloqueia('.', '559.6', 4, 5)).toBe(true);
  });

  it('letra não entra; dígito só até o limite, a não ser sobre a seleção', () => {
    expect(bloqueia('a', '12')).toBe(true);
    expect(bloqueia('5', '1234567')).toBe(true);
    expect(bloqueia('5', '1234567', 0, 1)).toBe(false);
    expect(bloqueia('5', '123')).toBe(false);
  });
});

describe('contarDigitos', () => {
  it('conta só os dígitos', () => {
    expect(contarDigitos('6.710,5')).toBe(5);
    expect(contarDigitos('')).toBe(0);
  });
});

describe('erroDoNumero', () => {
  it('vazio e exigido pede pra preencher; vazio opcional está bom', () => {
    expect(erroDoNumero('', true)).toBe('Preencha este campo.');
    expect(erroDoNumero('  ', true)).toBe('Preencha este campo.');
    expect(erroDoNumero('', false)).toBeUndefined();
  });

  it('a vírgula ou o ponto sozinho não é número', () => {
    expect(erroDoNumero(',', true)).toBe('Digite um número.');
    expect(erroDoNumero('.', false)).toBe('Digite um número.');
    expect(erroDoNumero('559.6', true)).toBeUndefined();
  });
});

describe('invalidosTudoOuNada', () => {
  it('tudo vazio: o primeiro campo', () => {
    expect(invalidosTudoOuNada([['', '', ''], ['', '', '']])).toEqual([[0, 0]]);
  });

  it('grupo pela metade: as cenas vazias dele', () => {
    expect(invalidosTudoOuNada([['10', '', '5'], ['', '', '']])).toEqual([[0, 1]]);
    expect(invalidosTudoOuNada([['', '', ''], ['', '3', '']])).toEqual([
      [1, 0],
      [1, 2],
    ]);
  });

  it('o que não é número, ou é 0, primeiro', () => {
    expect(invalidosTudoOuNada([['', ',', '5'], ['', '', '']])).toEqual([[0, 1]]);
    expect(invalidosTudoOuNada([['1', '2', '3'], ['0', '2', '3']])).toEqual([[1, 0]]);
  });

  it('um grupo inteiro e o outro em branco pode salvar', () => {
    expect(invalidosTudoOuNada([['', '', ''], ['84.6', '40', '41,5']])).toEqual([]);
    expect(invalidosTudoOuNada([['1', '2', '3'], ['4', '5', '6']])).toEqual([]);
  });
});

describe('invalidosTudoOuNada e o problemaDoDigitado do Blender', () => {
  it('marca campo só quando o Blender recusa salvar', () => {
    const casos: string[][][] = [
      [['', '', ''], ['', '', '']],
      [['1', '2', '3'], ['', '', '']],
      [['1', '', '3'], ['', '', '']],
      [['1', '2', '3'], ['4', ',', '6']],
      [['0', '2', '3'], ['', '', '']],
      [['', '', ''], ['4.5', '5', '6']],
    ];
    for (const grupos of casos) {
      const v: DigitadoBlender = {
        cpu: Object.fromEntries(CENAS_BLENDER.map((c, i) => [c, grupos[0]?.[i] ?? ''])),
        gpu: Object.fromEntries(CENAS_BLENDER.map((c, i) => [c, grupos[1]?.[i] ?? ''])),
      };
      expect(invalidosTudoOuNada(grupos).length > 0).toBe(problemaDoDigitado(v) !== null);
    }
  });
});
