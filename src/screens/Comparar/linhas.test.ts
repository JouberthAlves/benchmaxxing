import { describe, expect, it } from 'vitest';
import { AVISO_BATERIAS_DIFERENTES } from '../../domain/blender/resultado';
import type { Rodada } from '../../domain/tipos';
import { BATERIA } from '../NovaRodada/bateria';
import {
  avisoDasBaterias,
  comPorcentagem,
  LINHAS,
  LINHAS_CINEBENCH,
  LINHAS_REAIS,
  LINHAS_REAIS_BLENDER,
  LINHAS_REAIS_MISTAS,
  linhaNotaGeral,
  linhasReaisPara,
  PECAS_DA_BATERIA,
  UNIDADE_BLENDER,
  type LinhaComparacao,
} from './linhas';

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

/* ------------------------------------------------------------------ */
/* v0.12.0: bateria Blender                                            */
/* ------------------------------------------------------------------ */

describe('linhas do Comparar com a bateria Blender (v0.12.0)', () => {
  const comum = {
    data: '2026-12-10T21:30:00-03:00',
    nome: 'Rodada',
    condicoes: { gabineteFechado: true, planoEnergia: '', versaoDriverGpu: '', perfilBios: '', programasFechados: true },
    completa: true,
  };
  const hwinfo = { bench: 'hwinfo' as const, origem: 'digitado' as const, valores: { tempMaxCpu: 74 } };
  const cdm = { bench: 'crystaldiskmark' as const, origem: 'digitado' as const, valores: { leituraSeq: 6060 } };
  const classica: Rodada = {
    ...comum,
    id: 'c',
    resultados: [
      hwinfo,
      { bench: 'cpuz', origem: 'digitado', valores: { single: 650, multi: 6290 } },
      { bench: 'furmark2', origem: 'digitado', valores: { pontos: 11915, fpsMedio: 199 } },
      cdm,
    ],
  };
  const blender: Rodada = {
    ...comum,
    id: 'b',
    bateria: 'blender',
    resultados: [
      { ...hwinfo, valores: { tempMaxCpu: 78 } },
      { bench: 'blender-cpu', origem: 'importado', valores: { monster: 84.6, junkshop: 57.9, classroom: 47.8, pontos: 190.3 } },
      { bench: 'blender-gpu', origem: 'importado', valores: { monster: 900.12, junkshop: 450.5, classroom: 264.53, pontos: 1615.15 } },
      { ...cdm, valores: { leituraSeq: 6040 } },
    ],
  };
  const outraBlender: Rodada = { ...blender, id: 'b2' };

  it('as linhas seguem a bateria das rodadas escolhidas: Clássica, Blender ou as duas juntas', () => {
    expect(linhasReaisPara([classica, undefined])).toBe(LINHAS_REAIS);
    expect(linhasReaisPara([{ ...classica, bateria: 'classica' }, classica])).toBe(LINHAS_REAIS);
    expect(linhasReaisPara([blender, undefined])).toBe(LINHAS_REAIS_BLENDER);
    expect(linhasReaisPara([blender, outraBlender])).toBe(LINHAS_REAIS_BLENDER);
    expect(linhasReaisPara([classica, blender])).toBe(LINHAS_REAIS_MISTAS);
    expect(linhasReaisPara([blender, classica])).toBe(LINHAS_REAIS_MISTAS);
  });

  it('Blender: a pontuação do Blender no processador e na placa de vídeo (amostras/min), o disco e as temperaturas', () => {
    expect(LINHAS_REAIS_BLENDER.map((l) => l.rotulo)).toEqual([
      'Blender no processador',
      'Blender na placa de vídeo',
      'CrystalDiskMark leitura seq.',
      'CrystalDiskMark escrita seq.',
      'CrystalDiskMark leitura 4K',
      'CrystalDiskMark escrita 4K',
      'Temperatura máx. CPU',
      'Temperatura máx. GPU',
    ]);
    const [cpu, gpu] = LINHAS_REAIS_BLENDER;
    expect(cpu?.campo).toEqual({ bench: 'blender-cpu', chave: 'pontos' });
    expect(cpu?.unidade).toBe(UNIDADE_BLENDER);
    expect(cpu?.valor(blender)).toBe(190.3);
    expect(gpu?.valor(blender)).toBe(1615.15);
    expect(cpu?.valor(classica)).toBeNull();
  });

  it('baterias diferentes (artboard "Leitura"): uma linha de CPU e uma de GPU com o teste de cada rodada', () => {
    expect(LINHAS_REAIS_MISTAS.map((l) => l.rotulo).slice(0, 3)).toEqual(['CPU', 'GPU', 'CrystalDiskMark leitura seq.']);
    const [cpu, gpu] = LINHAS_REAIS_MISTAS;
    expect(cpu?.valor(classica)).toBe(6290);
    expect(cpu?.teste?.(classica)).toEqual({ nome: 'CPU-Z', unidade: 'pts' });
    expect(cpu?.valor(blender)).toBe(190.3);
    expect(cpu?.teste?.(blender)).toEqual({ nome: 'Blender', unidade: UNIDADE_BLENDER });
    expect(gpu?.valor(classica)).toBe(11915);
    expect(gpu?.teste?.(classica)).toEqual({ nome: 'FurMark 2', unidade: 'pts' });
    expect(gpu?.valor(blender)).toBe(1615.15);
    expect(gpu?.teste?.(blender)).toEqual({ nome: 'Blender', unidade: UNIDADE_BLENDER });
    // Rodada sem o campo `bateria` é da Clássica; a que não rodou o teste fica sem número.
    expect(cpu?.valor({ ...classica, resultados: [hwinfo] })).toBeNull();
  });

  it('a % some entre baterias diferentes só em CPU, GPU e nota geral; disco e temperatura continuam', () => {
    const geral = linhaNotaGeral(() => 6000);
    for (const l of [...LINHAS_REAIS_MISTAS, geral]) {
      const deCpuOuGpu = l.rotulo === 'CPU' || l.rotulo === 'GPU' || l === geral;
      expect(comPorcentagem(l, classica, blender), l.rotulo).toBe(!deCpuOuGpu);
      expect(comPorcentagem(l, blender, outraBlender), l.rotulo).toBe(true);
    }
    // Entre duas da Clássica, tudo com a % (como antes).
    for (const l of [...LINHAS_REAIS, ...LINHAS_CINEBENCH, geral]) {
      expect(comPorcentagem(l, classica, { ...classica, id: 'c2', bateria: 'classica' }), l.rotulo).toBe(true);
    }
    // As linhas de CPU e GPU de cada bateria são as marcadas (e só elas, fora a nota geral).
    const marcadas = (ls: readonly LinhaComparacao[]) => ls.filter((l) => l.soMesmaBateria).map((l) => l.campo?.bench);
    expect(marcadas(LINHAS_REAIS)).toEqual(['cpuz', 'cpuz', 'furmark2', 'furmark2']);
    expect(marcadas(LINHAS_REAIS_BLENDER)).toEqual(['blender-cpu', 'blender-gpu']);
    expect(marcadas(LINHAS_CINEBENCH)).toEqual(['cinebench2024', 'cinebench2024']);
    expect(PECAS_DA_BATERIA).toEqual(['cpu', 'gpu']);
  });

  it('o aviso das baterias diferentes, só com duas rodadas de baterias diferentes', () => {
    expect(avisoDasBaterias(classica, blender)).toBe(AVISO_BATERIAS_DIFERENTES);
    expect(avisoDasBaterias(blender, { ...classica, bateria: 'classica' })).toBe(AVISO_BATERIAS_DIFERENTES);
    expect(avisoDasBaterias(blender, outraBlender)).toBeNull();
    expect(avisoDasBaterias(classica, { ...classica, id: 'c2' })).toBeNull();
    expect(avisoDasBaterias(blender, undefined)).toBeNull();
    expect(avisoDasBaterias(undefined, blender)).toBeNull();
    expect(AVISO_BATERIAS_DIFERENTES).toBe(
      'As duas rodadas usaram baterias diferentes (Clássica e Blender): CPU e GPU não se comparam.',
    );
  });
});
