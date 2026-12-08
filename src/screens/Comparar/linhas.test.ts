import { describe, expect, it } from 'vitest';
import { BATERIA } from '../NovaRodada/bateria';
import { LINHAS, LINHAS_REAIS, linhaNotaGeral, linhasReaisPara } from './linhas';

describe('linhas do Comparar', () => {
  it('com dados reais, todo campo que a bateria pede pra digitar tem a sua linha (com a unidade)', () => {
    for (const item of BATERIA) {
      for (const campo of item.campos) {
        const l = LINHAS_REAIS.find((x) => x.campo?.bench === item.id && x.campo.chave === campo.chave);
        expect(l, `${item.id}.${campo.chave}`).toBeDefined();
        expect(l?.unidade).toBe(campo.unidade);
      }
    }
    expect(LINHAS_REAIS.some((l) => l.unidade === '')).toBe(false);
  });

  it('temperaturas: menor é melhor; o valor sai do resultado da rodada', () => {
    expect(LINHAS_REAIS.filter((l) => l.menorMelhor).map((l) => l.campo?.chave)).toEqual(['tempMaxCpu', 'tempMaxGpu']);
    const fps = LINHAS_REAIS.find((l) => l.campo?.chave === 'fpsMedio');
    const rodada = {
      id: 'x',
      data: '2026-11-22T21:30:00-03:00',
      nome: 'Rodada 1',
      condicoes: { gabineteFechado: true, planoEnergia: '', versaoDriverGpu: '', perfilBios: '', programasFechados: true },
      resultados: [{ bench: 'furmark2' as const, origem: 'digitado' as const, valores: { pontos: 9000, fpsMedio: 150 } }],
      completa: false,
      jogos: [],
    };
    expect(fps?.valor(rodada)).toBe(150);
  });

  it('Cinebench (fora da bateria desde a 0.8.0): só aparece pra rodada antiga que tem', () => {
    const base = {
      id: 'x',
      data: '2026-11-22T21:30:00-03:00',
      nome: 'Rodada 1',
      condicoes: { gabineteFechado: true, planoEnergia: '', versaoDriverGpu: '', perfilBios: '', programasFechados: true },
      completa: false,
    };
    const nova = { ...base, resultados: [{ bench: 'cpuz' as const, origem: 'digitado' as const, valores: { multi: 6040 } }] };
    const antiga = {
      ...base,
      resultados: [{ bench: 'cinebench2024' as const, origem: 'digitado' as const, valores: { multi: 842 } }],
    };
    expect(linhasReaisPara([nova, undefined])).toBe(LINHAS_REAIS);
    expect(LINHAS_REAIS.some((l) => l.campo?.bench === 'cinebench2024')).toBe(false);
    const comAntiga = linhasReaisPara([nova, antiga]);
    expect(comAntiga.slice(0, 2).map((l) => l.rotulo)).toEqual(['Cinebench 2024 multi', 'Cinebench 2024 single']);
    expect(comAntiga[0]?.valor(antiga)).toBe(842);
  });

  it('com dados de exemplo, as linhas da v0.6.0 sem o Cinebench (a nota geral entra à parte, no fim)', () => {
    expect(LINHAS.map((l) => l.rotulo)).toEqual([
      'CPU-Z multi',
      'CPU-Z single',
      'FurMark 2 pontos',
      'CrystalDiskMark leitura seq.',
      'CrystalDiskMark escrita seq.',
      'Temperatura máx. CPU',
      'Temperatura máx. GPU',
    ]);
    expect([...LINHAS, ...LINHAS_REAIS].some((l) => l.rotulo === 'Nota geral')).toBe(false);
  });

  it('v0.9.0: "Nota geral" recebe a nota calculada (sem unidade e sem campo de bench)', () => {
    const notas = new Map([['a', 6123]]);
    const l = linhaNotaGeral((r) => notas.get(r.id) ?? null);
    const rodada = {
      id: 'a',
      data: '2026-12-08T21:30:00-03:00',
      nome: 'Rodada 1',
      condicoes: { gabineteFechado: true, planoEnergia: '', versaoDriverGpu: '', perfilBios: '', programasFechados: true },
      resultados: [],
      completa: false,
    };
    expect(l).toMatchObject({ rotulo: 'Nota geral', unidade: '' });
    expect(l.campo).toBeUndefined();
    expect(l.valor(rodada)).toBe(6123);
    expect(l.valor({ ...rodada, id: 'b' })).toBeNull();
  });
});
