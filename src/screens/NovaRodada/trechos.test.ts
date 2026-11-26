import { describe, expect, it } from 'vitest';
import type { TrechoBateria } from '../../domain/tipos';
import { emOrdemDosTestes, horaNoLog, moverBorda, segundosDoDia, tDaHora, trechoAMao } from './trechos';

const INICIO = '2026-11-26T21:15:00';

describe('trechos: hora do relógio × segundos do log', () => {
  it('lê a hora da 1ª linha do log', () => {
    expect(segundosDoDia(INICIO)).toBe(21 * 3600 + 15 * 60);
    expect(segundosDoDia('sem hora')).toBeNull();
    expect(segundosDoDia(undefined)).toBeNull();
  });

  it('mostra a hora do relógio, passando da meia-noite', () => {
    expect(horaNoLog(INICIO, 0)).toBe('21:15:00');
    expect(horaNoLog(INICIO, 65.4)).toBe('21:16:05');
    expect(horaNoLog(INICIO, 3 * 3600)).toBe('00:15:00');
  });

  it('hora digitada vira segundos; fora do log é null', () => {
    expect(tDaHora(INICIO, '21:20', 3600)).toBe(300);
    expect(tDaHora(INICIO, '21:20:30', 3600)).toBe(330);
    expect(tDaHora(INICIO, '23:00', 3600)).toBeNull();
    expect(tDaHora(INICIO, '25:00', 99999)).toBeNull();
    expect(tDaHora(INICIO, 'abc', 3600)).toBeNull();
    // Log que passa da meia-noite: 00:05 é do dia seguinte.
    expect(tDaHora(INICIO, '00:05', 4 * 3600)).toBe(2 * 3600 + 50 * 60);
  });
});

describe('trechos: ajuste', () => {
  const cpuz: TrechoBateria = { teste: 'cpuz', inicio: 100, fim: 400, confianca: 'baixa' };

  it('a borda não sai do log nem cruza a outra', () => {
    expect(moverBorda(cpuz, 'inicio', 50, 1000)).toMatchObject({ inicio: 50, fim: 400 });
    expect(moverBorda(cpuz, 'inicio', -20, 1000).inicio).toBe(0);
    expect(moverBorda(cpuz, 'inicio', 900, 1000).inicio).toBe(399);
    expect(moverBorda(cpuz, 'fim', 5000, 1000).fim).toBe(1000);
    expect(moverBorda(cpuz, 'fim', 10, 1000).fim).toBe(101);
  });

  it('trecho à mão cai no primeiro vão livre, com a confiança baixa', () => {
    const parado: TrechoBateria = { teste: 'parado', inicio: 0, fim: 60, confianca: 'alta' };
    const t = trechoAMao('furmark', [parado, cpuz], 1000);
    expect(t).toMatchObject({ teste: 'furmark', confianca: 'baixa' });
    expect(t.inicio).toBeGreaterThanOrEqual(400);
    expect(t.fim - t.inicio).toBeCloseTo(100);
    expect(trechoAMao('furmark', [], 1000)).toMatchObject({ inicio: 0, fim: 100 });
  });

  it('ordena na ordem da tela', () => {
    const cdm: TrechoBateria = { teste: 'crystaldiskmark', inicio: 10, fim: 20, confianca: 'alta' };
    const parado: TrechoBateria = { teste: 'parado', inicio: 500, fim: 560, confianca: 'alta' };
    expect(emOrdemDosTestes([cdm, cpuz, parado]).map((t) => t.teste)).toEqual(['parado', 'cpuz', 'crystaldiskmark']);
  });
});
