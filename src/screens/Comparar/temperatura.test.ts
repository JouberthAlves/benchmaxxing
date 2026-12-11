import { describe, expect, it } from 'vitest';
import { duracaoDoEixo, passoMarcasX } from '../../components/eixoTempo';
import type { Rodada } from '../../domain/tipos';
import { alinhamento, faixasDaRodada, logDoHwinfo, minutosDoLog, serieDaRodada } from './temperatura';

const base: Rodada = {
  id: '0f8e2c1a-1111-4222-8333-944455556666',
  data: '2026-11-26T21:00:00-03:00',
  nome: 'Rodada 1',
  condicoes: { gabineteFechado: true, planoEnergia: '', versaoDriverGpu: '', perfilBios: '', programasFechados: true },
  completa: false,
  resultados: [],
};

const ponto = (t: number, tempCpu: number | null) => ({
  t,
  cpuUso: 5,
  gpuUso: 1,
  tempCpu,
  tempGpu: 38,
  hotspot: 40,
  pptCpu: 30,
  potGpu: 12,
  tempDiscoMax: 40,
  estrangCpu: false,
});

const comLog: Rodada = {
  ...base,
  resultados: [
    {
      bench: 'hwinfo',
      origem: 'importado',
      valores: {},
      serie: [ponto(0, 45), ponto(60, null), ponto(120, 79), ponto(660, 50)],
      trechos: [
        { teste: 'parado', inicio: 0, fim: 60, confianca: 'alta' },
        { teste: 'crystaldiskmark', inicio: 300, fim: 420, confianca: 'baixa' },
      ],
    },
  ],
};

describe('temperatura real no Comparar', () => {
  it('a série da CPU com o minuto de cada ponto (sem os pontos sem valor)', () => {
    expect(serieDaRodada(comLog, 'Rodada 1', 'cheia')).toEqual({
      rotulo: 'Rodada 1',
      estilo: 'cheia',
      valores: [45, 79, 50],
      minutos: [0, 2, 11],
    });
    expect(serieDaRodada(base, 'Rodada 1', 'cheia')).toBeNull();
    // HWiNFO digitado (sem série): sem log.
    expect(logDoHwinfo({ ...base, resultados: [{ bench: 'hwinfo', origem: 'digitado', valores: { tempMaxCpu: 80 } }] })).toBeNull();
  });

  it('faixas por teste, em minutos, e a duração do eixo até uma marca', () => {
    expect(faixasDaRodada(comLog)).toEqual([
      { nome: 'Parado', inicio: 0, fim: 1 },
      { nome: 'CrystalDiskMark', curto: 'CDM', inicio: 5, fim: 7 },
    ]);
    expect(minutosDoLog([comLog, base])).toBe(11);
    expect(duracaoDoEixo(11)).toBe(12);
    expect(passoMarcasX(30)).toBe(5);
    expect(passoMarcasX(180)).toBe(30);
    expect(duracaoDoEixo(0)).toBe(1);
  });
});

describe('duas rodadas com log: curvas alinhadas por um teste em comum', () => {
  const comTrechos = (trechos: { teste: 'parado' | 'cpuz' | 'furmark'; inicio: number; fim: number }[], ultimo: number): Rodada => ({
    ...base,
    resultados: [
      {
        bench: 'hwinfo',
        origem: 'importado',
        valores: {},
        serie: [ponto(0, 45), ponto(ultimo, 50)],
        trechos: trechos.map((t) => ({ ...t, confianca: 'baixa' as const })),
      },
    ],
  });

  it('pelo início do CPU-Z: a que começou o CPU-Z mais cedo no log vai pra frente', () => {
    const a = comTrechos([{ teste: 'cpuz', inicio: 120, fim: 720 }], 1200);
    const b = comTrechos([{ teste: 'cpuz', inicio: 420, fim: 1020 }], 1500); // log ligado 5 min antes
    const { deslocamentosS, teste } = alinhamento([a, b]);
    expect(teste).toBe('cpuz');
    expect(deslocamentosS).toEqual([300, 0]);
    expect(faixasDaRodada(a, 300)).toEqual([{ nome: 'CPU-Z', inicio: 7, fim: 17 }]);
    expect(serieDaRodada(a, 'A', 'tracejada', 300)?.minutos).toEqual([5, 25]);
    expect(minutosDoLog([a, b], deslocamentosS)).toBe(25);
  });

  it('sem CPU-Z em comum, o próximo teste em comum; sem nenhum, sem deslocamento', () => {
    const a = comTrechos([{ teste: 'furmark', inicio: 60, fim: 120 }], 600);
    const b = comTrechos([{ teste: 'cpuz', inicio: 30, fim: 90 }, { teste: 'furmark', inicio: 200, fim: 260 }], 600);
    expect(alinhamento([a, b])).toEqual({ deslocamentosS: [140, 0], teste: 'furmark' });
    const c = comTrechos([{ teste: 'parado', inicio: 0, fim: 60 }], 600);
    expect(alinhamento([b, c])).toEqual({ deslocamentosS: [0, 0], teste: null });
    expect(alinhamento([a])).toEqual({ deslocamentosS: [0], teste: null });
  });
});

describe('v0.12.0: alinhamento com a bateria Blender', () => {
  type Teste = 'parado' | 'cpuz' | 'furmark' | 'crystaldiskmark' | 'blender-cpu' | 'blender-gpu';
  const comTrechos = (trechos: { teste: Teste; inicio: number; fim: number }[]): Rodada => ({
    ...base,
    resultados: [
      {
        bench: 'hwinfo',
        origem: 'importado',
        valores: {},
        serie: [ponto(0, 45), ponto(1800, 50)],
        trechos: trechos.map((t) => ({ ...t, confianca: 'alta' as const })),
      },
    ],
  });

  it('duas rodadas Blender: pelo render no processador; sem ele em comum, pelo da placa de vídeo', () => {
    const a = comTrechos([
      { teste: 'blender-cpu', inicio: 60, fim: 600 },
      { teste: 'blender-gpu', inicio: 600, fim: 900 },
    ]);
    const b = comTrechos([
      { teste: 'blender-cpu', inicio: 240, fim: 780 },
      { teste: 'blender-gpu', inicio: 780, fim: 1080 },
    ]);
    expect(alinhamento([a, b])).toEqual({ deslocamentosS: [180, 0], teste: 'blender-cpu' });
    const soGpu = comTrechos([{ teste: 'blender-gpu', inicio: 100, fim: 400 }]);
    expect(alinhamento([a, soGpu])).toEqual({ deslocamentosS: [0, 500], teste: 'blender-gpu' });
    expect(faixasDaRodada(soGpu)).toEqual([{ nome: 'Blender na placa de vídeo', curto: 'Blender GPU', inicio: 100 / 60, fim: 400 / 60 }]);
  });

  it('Clássica × Blender: o primeiro teste que as duas têm (o CrystalDiskMark)', () => {
    const classica = comTrechos([
      { teste: 'cpuz', inicio: 60, fim: 660 },
      { teste: 'crystaldiskmark', inicio: 1200, fim: 1320 },
    ]);
    const blender = comTrechos([
      { teste: 'blender-cpu', inicio: 30, fim: 600 },
      { teste: 'crystaldiskmark', inicio: 1000, fim: 1120 },
    ]);
    expect(alinhamento([classica, blender])).toEqual({ deslocamentosS: [0, 200], teste: 'crystaldiskmark' });
  });
});
