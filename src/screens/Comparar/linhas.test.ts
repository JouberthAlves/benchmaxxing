import { describe, expect, it } from 'vitest';
import { BATERIA } from '../NovaRodada/bateria';
import { LINHAS, LINHAS_REAIS } from './linhas';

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

  it('com dados de exemplo, as mesmas linhas da v0.6.0 (com a nota geral no fim)', () => {
    expect(LINHAS.map((l) => l.rotulo)).toEqual([
      'Cinebench 2024 multi',
      'Cinebench 2024 single',
      'CPU-Z multi',
      'CPU-Z single',
      'FurMark 2 pontos',
      'CrystalDiskMark leitura seq.',
      'CrystalDiskMark escrita seq.',
      'Temperatura máx. CPU',
      'Temperatura máx. GPU',
      'Nota geral',
    ]);
  });
});
