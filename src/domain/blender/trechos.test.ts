import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { lerHwinfo } from '../importar/hwinfo';
import type { TrechoBateria } from '../tipos';
import { juntarTrechosDoBlender, TRECHO_DO_ALVO, trechosDaBateriaBlender } from './trechos';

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
    expect(t).toEqual([{ teste: 'blender-cpu', inicio: 60, fim: 120, confianca: 'alta' }]);
  });

  it('v0.12.0: cada alvo tem o trecho com o nome dele (blender-cpu e blender-gpu)', () => {
    expect(TRECHO_DO_ALVO).toEqual({ cpu: 'blender-cpu', gpu: 'blender-gpu' });
  });

  it('render na CPU → blender-cpu; na GPU → blender-gpu; um trecho por alvo, do menor início ao maior fim', () => {
    const t = trechosDaBateriaBlender(INICIO, [
      { alvo: 'cpu', inicio: em(60), fim: em(120) },
      { alvo: 'cpu', inicio: em(121), fim: em(200) },
      { alvo: 'cpu', inicio: em(201), fim: em(290.25) },
      { alvo: 'gpu', inicio: em(300), fim: em(340) },
      { alvo: 'gpu', inicio: em(341), fim: em(380) },
    ]);
    expect(t).toEqual([
      { teste: 'blender-cpu', inicio: 60, fim: 290.3, confianca: 'alta' },
      { teste: 'blender-gpu', inicio: 300, fim: 380, confianca: 'alta' },
    ]);
  });

  it('menor início e maior fim, mesmo fora de ordem e com execuções sobrepostas', () => {
    const t = trechosDaBateriaBlender(INICIO, [
      { alvo: 'gpu', inicio: em(500), fim: em(510) },
      { alvo: 'gpu', inicio: em(400), fim: em(450) },
      { alvo: 'gpu', inicio: em(420), fim: em(430) },
    ]);
    expect(t).toEqual([{ teste: 'blender-gpu', inicio: 400, fim: 510, confianca: 'alta' }]);
  });

  it('arredonda a 0,1 s (com os milissegundos do Date)', () => {
    const t = trechosDaBateriaBlender(INICIO, [{ alvo: 'cpu', inicio: em(10.04), fim: em(20.06) }]);
    expect(t).toEqual([{ teste: 'blender-cpu', inicio: 10, fim: 20.1, confianca: 'alta' }]);
  });

  it('a conta usa os componentes do inicioLog (dia, mês e ano também)', () => {
    const t = trechosDaBateriaBlender('2026-12-09T23:59:00', [
      { alvo: 'cpu', inicio: new Date(2026, 11, 10, 0, 0, 30), fim: new Date(2026, 11, 10, 0, 1, 0) },
    ]);
    expect(t).toEqual([{ teste: 'blender-cpu', inicio: 90, fim: 120, confianca: 'alta' }]);
    const ano = trechosDaBateriaBlender('2025-12-31T23:59:59', [
      { alvo: 'gpu', inicio: new Date(2026, 0, 1, 0, 0, 1), fim: new Date(2026, 0, 1, 0, 0, 11) },
    ]);
    expect(ano).toEqual([{ teste: 'blender-gpu', inicio: 2, fim: 12, confianca: 'alta' }]);
  });

  it('início antes do log vira 0', () => {
    const t = trechosDaBateriaBlender(INICIO, [{ alvo: 'cpu', inicio: em(-30), fim: em(15) }]);
    expect(t).toEqual([{ teste: 'blender-cpu', inicio: 0, fim: 15, confianca: 'alta' }]);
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
      { teste: 'blender-cpu', inicio: 0, fim: 0.2, confianca: 'alta' },
    ]);
  });

  it('um alvo de fora não tira o outro', () => {
    const t = trechosDaBateriaBlender(INICIO, [
      { alvo: 'cpu', inicio: em(-100), fim: em(-50) },
      { alvo: 'gpu', inicio: em(10), fim: em(20) },
    ]);
    expect(t).toEqual([{ teste: 'blender-gpu', inicio: 10, fim: 20, confianca: 'alta' }]);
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
      { teste: 'blender-gpu', inicio: 100, fim: 200, confianca: 'alta' },
      { teste: 'blender-cpu', inicio: 300, fim: 400, confianca: 'alta' },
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
    expect(t).toEqual([{ teste: 'blender-gpu', inicio: 10, fim: 30, confianca: 'alta' }]);
  });
});

describe('trechosDaBateriaBlender com o lerHwinfo de verdade', () => {
  it('o leitor do HWiNFO aceita os trechos e tira os números da CPU do blender-cpu', () => {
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
    expect(trechos).toEqual([{ teste: 'blender-cpu', inicio: 27, fim: 147, confianca: 'alta' }]);
    const conferido = lerHwinfo(bytes, 'hwinfo-cpuz.csv', { trechos });
    if (!conferido.ok) throw new Error(conferido.erro);
    expect(conferido.detalhes.trechos).toEqual(trechos);
    // Os números da CPU passam a sair do trecho (de 27 a 147 s), não do log inteiro.
    expect(lido.valores.tempMaxCpu).toBe(79.9);
    expect(conferido.valores).toMatchObject({ tempMaxCpu: 79.5, tempMediaCpu: 79, pptMaxCpu: 110.1 });
    // Os avisos falam do Blender (a leitura vira a da bateria Blender pelos trechos dados).
    expect(conferido.avisos.join(' ')).not.toMatch(/CPU-Z|FurMark/);
  });

  it('achados na Blender + os das execuções (juntarTrechosDoBlender): os números saem das horas do app', () => {
    const bytes = new Uint8Array(
      fs.readFileSync(path.join(import.meta.dirname, '..', 'importar', 'fixtures', 'hwinfo-cpuz.csv')),
    );
    const achado = lerHwinfo(bytes, 'hwinfo-cpuz.csv', { bateria: 'blender' });
    if (!achado.ok) throw new Error(achado.erro);
    // Achado pelo uso da CPU: o log inteiro do CPU-Z, de 8 a 330 s.
    expect(achado.detalhes.trechos).toEqual([{ teste: 'blender-cpu', inicio: 8, fim: 330, confianca: 'baixa' }]);
    const doApp = trechosDaBateriaBlender(achado.detalhes.inicio, [
      { alvo: 'cpu', inicio: new Date(2026, 10, 17, 21, 27, 0), fim: new Date(2026, 10, 17, 21, 29, 0) },
    ]);
    const juntos = juntarTrechosDoBlender(achado.detalhes.trechos, doApp);
    expect(juntos).toEqual([{ teste: 'blender-cpu', inicio: 27, fim: 147, confianca: 'alta' }]);
    const conferido = lerHwinfo(bytes, 'hwinfo-cpuz.csv', { bateria: 'blender', trechos: juntos });
    expect(conferido.ok && conferido.valores).toMatchObject({ tempMaxCpu: 79.5, pptMaxCpu: 110.1 });
  });
});

describe('juntarTrechosDoBlender (v0.12.0)', () => {
  const t = (teste: TrechoBateria['teste'], inicio: number, fim: number, confianca: 'alta' | 'baixa' = 'baixa'): TrechoBateria => ({
    teste,
    inicio,
    fim,
    confianca,
  });
  const achados = [
    t('parado', 0, 50),
    t('blender-cpu', 60, 250),
    t('blender-gpu', 260, 330),
    t('crystaldiskmark', 400, 460),
  ];

  it('os do Blender achados saem e entram os das execuções; parado e CrystalDiskMark achados ficam; em ordem', () => {
    const doApp = [t('blender-gpu', 255, 335, 'alta'), t('blender-cpu', 58, 252, 'alta')];
    expect(juntarTrechosDoBlender(achados, doApp)).toEqual([
      t('parado', 0, 50),
      t('blender-cpu', 58, 252, 'alta'),
      t('blender-gpu', 255, 335, 'alta'),
      t('crystaldiskmark', 400, 460),
    ]);
  });

  it('o app rodou só um alvo: o outro achado também sai (o app não rodou nele)', () => {
    expect(juntarTrechosDoBlender(achados, [t('blender-cpu', 58, 252, 'alta')])).toEqual([
      t('parado', 0, 50),
      t('blender-cpu', 58, 252, 'alta'),
      t('crystaldiskmark', 400, 460),
    ]);
  });

  it('o parado das execuções troca o achado', () => {
    const doApp = [t('parado', 5, 55, 'alta'), t('blender-cpu', 58, 252, 'alta')];
    expect(juntarTrechosDoBlender(achados, doApp)).toEqual([
      t('parado', 5, 55, 'alta'),
      t('blender-cpu', 58, 252, 'alta'),
      t('crystaldiskmark', 400, 460),
    ]);
  });

  it('sem trecho do Blender das execuções, os achados ficam como estão', () => {
    expect(juntarTrechosDoBlender(achados, [])).toEqual(achados);
    expect(juntarTrechosDoBlender([], [t('blender-gpu', 10, 20, 'alta')])).toEqual([t('blender-gpu', 10, 20, 'alta')]);
  });
});
