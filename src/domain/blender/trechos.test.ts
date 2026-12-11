import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { lerHwinfo } from '../importar/hwinfo';
import { trechosDaBateriaBlender } from './trechos';

/**
 * Horas SINTÉTICAS (o app ainda não roda o launcher; a conferência é no PC de casa). Os `Date` são
 * montados com componentes locais, como o app grava, então os testes passam em qualquer fuso. Em UTC
 * (o runner do CI) a conta local e a do instante UTC dão o mesmo número: quem garante que a conta usa
 * os componentes locais é o teste que força o fuso de Tóquio, logo abaixo.
 */
const INICIO = '2026-12-10T14:00:00';
/** 10/12/2026 14:00:00 local + `s` segundos (com fração). */
const em = (s: number) => new Date(2026, 11, 10, 14, 0, 0, Math.round(s * 1000));

describe('trechosDaBateriaBlender', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('conta pelos componentes locais do Date, em qualquer fuso (o CI roda em UTC)', () => {
    vi.stubEnv('TZ', 'Asia/Tokyo');
    const t = trechosDaBateriaBlender('2026-12-10T14:00:00', [
      { alvo: 'cpu', inicio: new Date(2026, 11, 10, 14, 1, 0), fim: new Date(2026, 11, 10, 14, 2, 0) },
    ]);
    expect(t).toEqual([{ teste: 'cpuz', inicio: 60, fim: 120, confianca: 'alta' }]);
  });

  it('render na CPU → cpuz; na GPU → furmark; um trecho por alvo, do menor início ao maior fim', () => {
    const t = trechosDaBateriaBlender(INICIO, [
      { alvo: 'cpu', inicio: em(60), fim: em(120) },
      { alvo: 'cpu', inicio: em(121), fim: em(200) },
      { alvo: 'cpu', inicio: em(201), fim: em(290.25) },
      { alvo: 'gpu', inicio: em(300), fim: em(340) },
      { alvo: 'gpu', inicio: em(341), fim: em(380) },
    ]);
    expect(t).toEqual([
      { teste: 'cpuz', inicio: 60, fim: 290.3, confianca: 'alta' },
      { teste: 'furmark', inicio: 300, fim: 380, confianca: 'alta' },
    ]);
  });

  it('menor início e maior fim, mesmo fora de ordem e com execuções sobrepostas', () => {
    const t = trechosDaBateriaBlender(INICIO, [
      { alvo: 'gpu', inicio: em(500), fim: em(510) },
      { alvo: 'gpu', inicio: em(400), fim: em(450) },
      { alvo: 'gpu', inicio: em(420), fim: em(430) },
    ]);
    expect(t).toEqual([{ teste: 'furmark', inicio: 400, fim: 510, confianca: 'alta' }]);
  });

  it('arredonda a 0,1 s (com os milissegundos do Date)', () => {
    const t = trechosDaBateriaBlender(INICIO, [{ alvo: 'cpu', inicio: em(10.04), fim: em(20.06) }]);
    expect(t).toEqual([{ teste: 'cpuz', inicio: 10, fim: 20.1, confianca: 'alta' }]);
  });

  it('a conta usa os componentes do inicioLog (dia, mês e ano também)', () => {
    const t = trechosDaBateriaBlender('2026-12-09T23:59:00', [
      { alvo: 'cpu', inicio: new Date(2026, 11, 10, 0, 0, 30), fim: new Date(2026, 11, 10, 0, 1, 0) },
    ]);
    expect(t).toEqual([{ teste: 'cpuz', inicio: 90, fim: 120, confianca: 'alta' }]);
    const ano = trechosDaBateriaBlender('2025-12-31T23:59:59', [
      { alvo: 'gpu', inicio: new Date(2026, 0, 1, 0, 0, 1), fim: new Date(2026, 0, 1, 0, 0, 11) },
    ]);
    expect(ano).toEqual([{ teste: 'furmark', inicio: 2, fim: 12, confianca: 'alta' }]);
  });

  it('início antes do log vira 0', () => {
    const t = trechosDaBateriaBlender(INICIO, [{ alvo: 'cpu', inicio: em(-30), fim: em(15) }]);
    expect(t).toEqual([{ teste: 'cpuz', inicio: 0, fim: 15, confianca: 'alta' }]);
  });

  it('fim ≤ 0 ou fim ≤ início: fica de fora', () => {
    expect(trechosDaBateriaBlender(INICIO, [{ alvo: 'cpu', inicio: em(-60), fim: em(-1) }])).toEqual([]);
    expect(trechosDaBateriaBlender(INICIO, [{ alvo: 'cpu', inicio: em(-60), fim: em(0) }])).toEqual([]);
    expect(trechosDaBateriaBlender(INICIO, [{ alvo: 'gpu', inicio: em(50), fim: em(50) }])).toEqual([]);
    expect(trechosDaBateriaBlender(INICIO, [{ alvo: 'gpu', inicio: em(50), fim: em(40) }])).toEqual([]);
    // Iguais depois de arredondar a 0,1 s.
    expect(trechosDaBateriaBlender(INICIO, [{ alvo: 'gpu', inicio: em(50.01), fim: em(50.04) }])).toEqual([]);
  });

  it('fim um pouco depois do 0: fica (início vira 0)', () => {
    expect(trechosDaBateriaBlender(INICIO, [{ alvo: 'cpu', inicio: em(-60), fim: em(0.2) }])).toEqual([
      { teste: 'cpuz', inicio: 0, fim: 0.2, confianca: 'alta' },
    ]);
  });

  it('um alvo de fora não tira o outro', () => {
    const t = trechosDaBateriaBlender(INICIO, [
      { alvo: 'cpu', inicio: em(-100), fim: em(-50) },
      { alvo: 'gpu', inicio: em(10), fim: em(20) },
    ]);
    expect(t).toEqual([{ teste: 'furmark', inicio: 10, fim: 20, confianca: 'alta' }]);
  });

  it('parado vira o trecho parado; saída em ordem de início', () => {
    const t = trechosDaBateriaBlender(
      INICIO,
      [
        { alvo: 'gpu', inicio: em(100), fim: em(200) },
        { alvo: 'cpu', inicio: em(300), fim: em(400) },
      ],
      { inicio: em(5), fim: em(65) },
    );
    expect(t).toEqual([
      { teste: 'parado', inicio: 5, fim: 65, confianca: 'alta' },
      { teste: 'furmark', inicio: 100, fim: 200, confianca: 'alta' },
      { teste: 'cpuz', inicio: 300, fim: 400, confianca: 'alta' },
    ]);
  });

  it('parado segue as mesmas regras (fora do log ou vazio sai; início negativo vira 0)', () => {
    expect(trechosDaBateriaBlender(INICIO, [], { inicio: em(-20), fim: em(-5) })).toEqual([]);
    expect(trechosDaBateriaBlender(INICIO, [], { inicio: em(30), fim: em(30) })).toEqual([]);
    expect(trechosDaBateriaBlender(INICIO, [], { inicio: em(-20), fim: em(40) })).toEqual([
      { teste: 'parado', inicio: 0, fim: 40, confianca: 'alta' },
    ]);
  });

  it('sem execuções nem parado: nada', () => {
    expect(trechosDaBateriaBlender(INICIO, [])).toEqual([]);
  });

  it('inicioLog inválido → []', () => {
    const exec = [{ alvo: 'cpu' as const, inicio: em(10), fim: em(20) }];
    const ruins = [
      '',
      '2026-12-10',
      '2026-12-10 14:00:00',
      '2026-12-10T14:00',
      '10.12.2026,14:00:00',
      '2026-02-30T10:00:00',
      '2026-12-10T24:00:00',
      '2026-13-01T10:00:00',
      '2026-12-10T14:00:00Z',
    ];
    for (const ruim of ruins) {
      expect(trechosDaBateriaBlender(ruim, exec, { inicio: em(0), fim: em(5) })).toEqual([]);
    }
  });

  it('Date inválido não vira trecho nem estraga o outro', () => {
    const t = trechosDaBateriaBlender(INICIO, [
      { alvo: 'cpu', inicio: new Date(Number.NaN), fim: new Date(Number.NaN) },
      { alvo: 'gpu', inicio: em(10), fim: em(20) },
      { alvo: 'gpu', inicio: new Date(Number.NaN), fim: em(30) },
    ]);
    expect(t).toEqual([{ teste: 'furmark', inicio: 10, fim: 30, confianca: 'alta' }]);
  });
});

describe('trechosDaBateriaBlender com o lerHwinfo de verdade', () => {
  it('o leitor do HWiNFO aceita os trechos e tira o cpuz deles', () => {
    // Log real do CPU-Z (fixture do hwinfo.test.ts), começando em 17/11/2026 21:26:33.
    const bytes = new Uint8Array(
      fs.readFileSync(path.join(import.meta.dirname, '..', 'importar', 'fixtures', 'hwinfo-cpuz.csv')),
    );
    const lido = lerHwinfo(bytes, 'hwinfo-cpuz.csv');
    if (!lido.ok) throw new Error(lido.erro);
    expect(lido.detalhes.inicio).toBe('2026-11-17T21:26:33');

    const trechos = trechosDaBateriaBlender(lido.detalhes.inicio, [
      { alvo: 'cpu', inicio: new Date(2026, 10, 17, 21, 27, 0), fim: new Date(2026, 10, 17, 21, 29, 0) },
    ]);
    expect(trechos).toEqual([{ teste: 'cpuz', inicio: 27, fim: 147, confianca: 'alta' }]);
    const conferido = lerHwinfo(bytes, 'hwinfo-cpuz.csv', { trechos });
    if (!conferido.ok) throw new Error(conferido.erro);
    expect(conferido.detalhes.trechos).toEqual(trechos);
    // Os números da CPU passam a sair do trecho (de 27 a 147 s), não do log inteiro.
    expect(lido.valores.tempMaxCpu).toBe(79.9);
    expect(conferido.valores).toMatchObject({ tempMaxCpu: 79.5, tempMediaCpu: 79, pptMaxCpu: 110.1 });
  });
});
