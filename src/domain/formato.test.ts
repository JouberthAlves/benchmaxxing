import { describe, expect, it } from 'vitest';
import { fmt, fmtData, fmtDataHora, fmtPct, fmtPosicao, lerNumero } from './formato';

describe('fmt', () => {
  it('usa ponto de milhar do pt-BR, sem casas', () => {
    expect(fmt(7482)).toBe('7.482');
    expect(fmt(10000)).toBe('10.000');
    expect(fmt(12.6)).toBe('13');
  });
});

describe('fmtPct', () => {
  it('põe sinal, uma casa e vírgula', () => {
    expect(fmtPct(6.1)).toBe('+6,1%');
    expect(fmtPct(-2)).toBe('−2,0%'); // sinal de menos tipográfico (U+2212)
  });

  it('valor que arredonda pra zero sai sem sinal', () => {
    expect(fmtPct(0.04)).toBe('0,0%');
    expect(fmtPct(-0.04)).toBe('0,0%');
  });
});

describe('fmtData e fmtPosicao', () => {
  it('formatam data ISO e posição no placar', () => {
    expect(fmtData('2026-11-16')).toBe('16/11');
    expect(fmtPosicao(8)).toBe('08');
    expect(fmtPosicao(15)).toBe('15');
  });
});

describe('lerNumero', () => {
  it('lê vírgula como decimal', () => {
    expect(lerNumero('631,2')).toBe(631.2);
    expect(lerNumero('6710')).toBe(6710);
  });

  it('vazio ou texto inválido dá null', () => {
    expect(lerNumero('')).toBeNull();
    expect(lerNumero('abc')).toBeNull();
  });
});

describe('datas das rodadas salvas (v0.7.0, com hora e fuso)', () => {
  it('fmtData ignora a hora; fmtDataHora mostra a hora local gravada', () => {
    expect(fmtData('2026-11-22T21:30:05-03:00')).toBe('22/11');
    expect(fmtDataHora('2026-11-22T21:30:05-03:00')).toBe('22/11/2026 às 21:30');
    expect(fmtDataHora('2026-11-16')).toBe('16/11/2026');
  });
});
