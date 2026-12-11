import { describe, expect, it } from 'vitest';
import { valoresDoEstado, type EstadoTeste } from '../../domain/rodada';
import type { IdBateria, PontoSerie, TrechoBateria } from '../../domain/tipos';
import { etiquetaDoItem, resumoDoItem, testeDaVez } from './vez';

type E = EstadoTeste['estado'];

function estados(hwinfo: E, cpuz: E, furmark2: E, crystaldiskmark: E): Record<IdBateria, { estado: E }> {
  return {
    hwinfo: { estado: hwinfo },
    cpuz: { estado: cpuz },
    furmark2: { estado: furmark2 },
    crystaldiskmark: { estado: crystaldiskmark },
  };
}

const P = 'pendente';
const I = 'importado';
const D = 'digitado';

describe('testeDaVez', () => {
  it('é o primeiro pendente na ordem da bateria', () => {
    expect(testeDaVez(estados(P, P, P, P), false)).toBe('hwinfo');
    expect(testeDaVez(estados(I, P, P, P), false)).toBe('cpuz');
    expect(testeDaVez(estados(I, D, P, P), false)).toBe('furmark2');
    expect(testeDaVez(estados(I, D, I, P), false)).toBe('crystaldiskmark');
    // Fora de ordem: o primeiro que continua pendente.
    expect(testeDaVez(estados(I, P, I, I), false)).toBe('cpuz');
  });

  it('depois de "Marcar início da bateria", o HWiNFO fica em andamento e a vez passa pro seguinte', () => {
    expect(testeDaVez(estados(P, P, P, P), true)).toBe('cpuz');
    expect(testeDaVez(estados(P, D, P, P), true)).toBe('furmark2');
    expect(testeDaVez(estados(P, D, I, P), true)).toBe('crystaldiskmark');
  });

  it('com os outros três feitos, a vez volta pro HWiNFO (parar o log e soltar o CSV)', () => {
    expect(testeDaVez(estados(P, D, I, I), true)).toBe('hwinfo');
    expect(testeDaVez(estados(P, D, I, I), false)).toBe('hwinfo');
  });

  it('tudo feito: null', () => {
    expect(testeDaVez(estados(I, D, I, I), true)).toBeNull();
    expect(testeDaVez(estados(I, D, I, I), false)).toBeNull();
  });
});

describe('etiquetaDoItem', () => {
  it('agora, próximo, pendente e feito', () => {
    const e = estados(I, P, P, P);
    expect(etiquetaDoItem('hwinfo', e, false)).toBe('feito');
    expect(etiquetaDoItem('cpuz', e, false)).toBe('agora');
    expect(etiquetaDoItem('furmark2', e, false)).toBe('próximo');
    expect(etiquetaDoItem('crystaldiskmark', e, false)).toBe('pendente');
  });

  it('HWiNFO com o início marcado: em andamento; vira o próximo quando só falta o último teste', () => {
    const e = estados(P, P, P, P);
    expect(etiquetaDoItem('hwinfo', e, true)).toBe('em andamento');
    expect(etiquetaDoItem('cpuz', e, true)).toBe('agora');
    expect(etiquetaDoItem('furmark2', e, true)).toBe('próximo');
    const fim = estados(P, D, I, P);
    expect(etiquetaDoItem('crystaldiskmark', fim, true)).toBe('agora');
    expect(etiquetaDoItem('hwinfo', fim, true)).toBe('próximo');
    expect(etiquetaDoItem('hwinfo', estados(P, D, I, I), true)).toBe('agora');
  });

  it('sem o início marcado, o HWiNFO pendente é o da vez', () => {
    const e = estados(P, P, P, P);
    expect(etiquetaDoItem('hwinfo', e, false)).toBe('agora');
    expect(etiquetaDoItem('cpuz', e, false)).toBe('próximo');
  });
});

describe('vez na bateria Blender (v0.12.0)', () => {
  type EB = E | 'rodado';
  /** HWiNFO, Blender e CrystalDiskMark; o CPU-Z e o FurMark 2 pendentes não contam. */
  function blender(hwinfo: EB, item: EB, crystaldiskmark: EB) {
    return {
      hwinfo: { estado: hwinfo },
      blender: { estado: item },
      crystaldiskmark: { estado: crystaldiskmark },
      cpuz: { estado: P },
      furmark2: { estado: P },
    } as const;
  }

  it('a ordem é HWiNFO, Blender e CrystalDiskMark (sem CPU-Z nem FurMark 2)', () => {
    expect(testeDaVez(blender(P, P, P), false, 'blender')).toBe('hwinfo');
    expect(testeDaVez(blender(I, P, P), false, 'blender')).toBe('blender');
    expect(testeDaVez(blender(I, 'rodado', P), false, 'blender')).toBe('crystaldiskmark');
    expect(testeDaVez(blender(I, D, I), false, 'blender')).toBeNull();
    // Na Clássica, os mesmos estados: o CPU-Z pendente é o da vez.
    expect(testeDaVez(blender(I, 'rodado', P), false)).toBe('cpuz');
  });

  it('com o início marcado, o HWiNFO fica em andamento e volta a ser a vez no fim', () => {
    const e = blender(P, P, P);
    expect(etiquetaDoItem('hwinfo', e, true, 'blender')).toBe('em andamento');
    expect(etiquetaDoItem('blender', e, true, 'blender')).toBe('agora');
    expect(etiquetaDoItem('crystaldiskmark', e, true, 'blender')).toBe('próximo');
    const fim = blender(P, 'rodado', I);
    expect(etiquetaDoItem('hwinfo', fim, true, 'blender')).toBe('agora');
    expect(etiquetaDoItem('blender', fim, true, 'blender')).toBe('feito');
  });

  it('item sem estado conta como pendente', () => {
    expect(testeDaVez({ hwinfo: { estado: I } }, false, 'blender')).toBe('blender');
    expect(etiquetaDoItem('crystaldiskmark', { hwinfo: { estado: I } }, false, 'blender')).toBe('próximo');
  });
});

function serieDe(segundos: number): PontoSerie[] {
  const ponto = (t: number): PontoSerie => ({
    t,
    cpuUso: null,
    gpuUso: null,
    tempCpu: null,
    tempGpu: null,
    hotspot: null,
    pptCpu: null,
    potGpu: null,
    tempDiscoMax: null,
    estrangCpu: false,
  });
  return [ponto(0), ponto(segundos / 2), ponto(segundos)];
}

const TRECHOS: TrechoBateria[] = [
  { teste: 'parado', inicio: 0, fim: 60, confianca: 'alta' },
  { teste: 'cpuz', inicio: 60, fim: 700, confianca: 'alta' },
  { teste: 'furmark', inicio: 700, fim: 800, confianca: 'alta' },
  { teste: 'crystaldiskmark', inicio: 800, fim: 1000, confianca: 'baixa' },
];

describe('resumoDoItem', () => {
  it('CPU-Z: single e multi com uma casa', () => {
    expect(resumoDoItem('cpuz', { estado: D, valores: { single: '559,6', multi: '6049,1' } })).toBe(
      'single 559,6 · multi 6.049,1',
    );
  });

  it('FurMark 2: os pontos', () => {
    expect(resumoDoItem('furmark2', { estado: I, importados: { pontos: 11915, fpsMedio: 198.6 } })).toBe(
      '11.915 pontos',
    );
  });

  it('CrystalDiskMark: sequencial inteiro em MB/s e 4K com uma casa', () => {
    expect(
      resumoDoItem('crystaldiskmark', {
        estado: I,
        importados: { leituraSeq: 5786.03, escritaSeq: 5206.79, leitura4k: 50.41, escrita4k: 49.51 },
      }),
    ).toBe('5.786 / 5.207 MB/s · 4K 50,4 / 49,5');
  });

  it('HWiNFO: a duração do log em minutos e os trechos', () => {
    expect(
      resumoDoItem('hwinfo', { estado: I, importados: { tempMaxCpu: 85 }, serie: serieDe(32 * 60 + 10), trechos: TRECHOS }),
    ).toBe('log de 32 min · 4 trechos');
    expect(resumoDoItem('hwinfo', { estado: I, serie: serieDe(20), trechos: TRECHOS.slice(0, 1) })).toBe(
      'log de 1 min · 1 trecho',
    );
    // Digitado (sem log): as temperaturas máximas.
    expect(resumoDoItem('hwinfo', { estado: D, valores: { tempMaxCpu: '85', tempMaxGpu: '71,5' } })).toBe(
      'CPU 85 °C · GPU 71,5 °C',
    );
  });

  it('a correção feita à mão vale no lugar do lido; sem número nenhum, vazio', () => {
    expect(resumoDoItem('furmark2', { estado: I, importados: { pontos: 11915 }, valores: { pontos: '12000' } })).toBe(
      '12.000 pontos',
    );
    expect(resumoDoItem('crystaldiskmark', { estado: I, importados: { leituraSeq: 5786 } })).toBe('5.786 / — MB/s');
    expect(resumoDoItem('furmark2', { estado: I, importados: {} })).toBe('');
    expect(valoresDoEstado({ estado: I, importados: { a: 1 }, valores: { a: '2,5', b: 'x' } })).toEqual({ a: 2.5 });
  });
});
