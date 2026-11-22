import { afterEach, describe, expect, it, vi } from 'vitest';
import { conferirRodada, ehRodada, isoLocal, LIMITE_RODADA_BYTES, montarRodada, type EntradaRodada } from './rodada';
import type { JogoAcompanhado } from './tipos';

const cyberpunk: JogoAcompanhado = {
  id: 'cyberpunk-2077',
  nome: 'Cyberpunk 2077',
  resolucao: '1080p',
  preset: 'Alto',
  trecho: 'benchmark do jogo',
};
const cs2: JogoAcompanhado = { ...cyberpunk, id: 'counter-strike-2', nome: 'Counter-Strike 2', preset: 'Muito alto' };

function entrada(mudar: Partial<EntradaRodada> = {}): EntradaRodada {
  return {
    id: '0f8e2c1a-1111-4222-8333-944455556666',
    agora: new Date(2026, 10, 22, 21, 30, 5),
    nome: '',
    quantasSalvas: 2,
    bateria: {
      hwinfo: { estado: 'digitado', valores: { tempMaxCpu: '74', tempMaxGpu: '71,5' }, arquivo: 'sensores.csv' },
      cinebench2024: { estado: 'digitado', valores: { multi: '842', single: '99' } },
      cpuz: { estado: 'importado', arquivo: 'cpuz.txt' },
      furmark2: { estado: 'pendente' },
      crystaldiskmark: { estado: 'pendente' },
    },
    versoes: { hwinfo: ' 8.60 ', cinebench2024: '', furmark2: '2.9' },
    jogos: [
      {
        jogo: cyberpunk,
        estado: {
          estado: 'digitado',
          resolucao: '1080p',
          preset: 'Alto',
          valores: { fpsMedio: '62', low1: '48', low01: '39', minimo: '35' },
          arquivo: 'summary.json',
        },
      },
      { jogo: cs2, estado: { estado: 'importado', resolucao: '1080p', preset: 'Muito alto', arquivo: 'cs2.json' } },
    ],
    condicoes: {
      gabineteFechado: true,
      planoEnergia: 'Alto desempenho',
      versaoDriverGpu: 'Adrenalin 25.11.1',
      perfilBios: 'Padrão com XMP',
      programasFechados: true,
      windows: 'Windows 11 Pro (10.0.26300)',
    },
    ...mudar,
  };
}

describe('montarRodada', () => {
  it('monta a rodada: digitado com números, importado só com o arquivo, nome "Rodada N"', () => {
    const r = montarRodada(entrada());
    expect(r.id).toBe('0f8e2c1a-1111-4222-8333-944455556666');
    expect(r.data).toMatch(/^2026-11-22T21:30:05[+-]\d{2}:\d{2}$/);
    expect(r.nome).toBe('Rodada 3');
    expect(r.completa).toBe(false);
    expect(r.resultados).toEqual([
      { bench: 'hwinfo', origem: 'digitado', valores: { tempMaxCpu: 74, tempMaxGpu: 71.5 }, arquivo: 'sensores.csv' },
      { bench: 'cinebench2024', origem: 'digitado', valores: { multi: 842, single: 99 } },
      { bench: 'cpuz', origem: 'importado', valores: {}, arquivo: 'cpuz.txt' },
    ]);
  });

  it('jogo entra só com os números digitados (só o arquivo ainda não é medição)', () => {
    const r = montarRodada(entrada());
    expect(r.jogos).toEqual([
      {
        jogoId: 'cyberpunk-2077',
        nome: 'Cyberpunk 2077',
        origem: 'digitado',
        resolucao: '1080p',
        preset: 'Alto',
        fpsMedio: 62,
        low1: 48,
        low01: 39,
        minimo: 35,
        arquivo: 'summary.json',
      },
    ]);
  });

  it('condições: guarda as versões dos programas preenchidas dos testes feitos', () => {
    const r = montarRodada(entrada());
    expect(r.condicoes.versoesProgramas).toEqual({ hwinfo: '8.60' });
    expect(r.condicoes.windows).toBe('Windows 11 Pro (10.0.26300)');
    const semVersao = montarRodada(entrada({ versoes: {} }));
    expect(semVersao.condicoes).not.toHaveProperty('versoesProgramas');
  });

  it('nome digitado vale (sem espaço nas pontas); completa = os 5 testes feitos', () => {
    const feito = { estado: 'digitado' as const, valores: { x: '1' } };
    const r = montarRodada(
      entrada({
        nome: '  Rodada 3 · BIOS nova ',
        bateria: { hwinfo: feito, cinebench2024: feito, cpuz: feito, furmark2: feito, crystaldiskmark: { estado: 'importado', arquivo: 'cdm.txt' } },
      }),
    );
    expect(r.nome).toBe('Rodada 3 · BIOS nova');
    expect(r.completa).toBe(true);
  });

  it('valor digitado que não é número fica de fora; jogo com medição incompleta não entra', () => {
    const r = montarRodada(
      entrada({
        bateria: { cinebench2024: { estado: 'digitado', valores: { multi: 'abc', single: '99' } } },
        jogos: [
          {
            jogo: cyberpunk,
            estado: { estado: 'digitado', resolucao: '1080p', preset: 'Alto', valores: { fpsMedio: '62', low1: '48', low01: '39' } },
          },
          {
            jogo: cs2,
            estado: {
              estado: 'digitado',
              resolucao: '1080p',
              preset: 'Muito alto',
              valores: { fpsMedio: '300', low1: '200', low01: '150', minimo: 'x' },
            },
          },
        ],
      }),
    );
    expect(r.resultados).toEqual([{ bench: 'cinebench2024', origem: 'digitado', valores: { single: 99 } }]);
    expect(r.jogos).toEqual([]);
  });

  it('a rodada montada passa na conferência', () => {
    expect(ehRodada(montarRodada(entrada()))).toBe(true);
    expect(conferirRodada(montarRodada(entrada({ quantasSalvas: 0 })))?.nome).toBe('Rodada 1');
  });
});

describe('isoLocal', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('data com hora local e o fuso deste PC (sinal e minutos)', () => {
    const d = new Date(2026, 0, 2, 3, 4, 5);
    const fuso = -d.getTimezoneOffset();
    const dois = (n: number) => String(n).padStart(2, '0');
    const esperado = `${fuso >= 0 ? '+' : '-'}${dois(Math.floor(Math.abs(fuso) / 60))}:${dois(Math.abs(fuso) % 60)}`;
    expect(isoLocal(d)).toBe(`2026-01-02T03:04:05${esperado}`);
  });

  it('fuso a oeste de Greenwich sai com menos; a leste, com mais e os minutos', () => {
    const d = new Date(2026, 10, 22, 21, 30, 5);
    // getTimezoneOffset = minutos de UTC menos a hora local: Brasília = 180, Índia = -330.
    vi.spyOn(d, 'getTimezoneOffset').mockReturnValue(180);
    expect(isoLocal(d)).toBe('2026-11-22T21:30:05-03:00');
    vi.spyOn(d, 'getTimezoneOffset').mockReturnValue(-330);
    expect(isoLocal(d)).toBe('2026-11-22T21:30:05+05:30');
    vi.spyOn(d, 'getTimezoneOffset').mockReturnValue(0);
    expect(isoLocal(d)).toBe('2026-11-22T21:30:05+00:00');
  });
});

describe('ehRodada e conferirRodada', () => {
  const valida = () => montarRodada(entrada()) as unknown as Record<string, unknown>;

  it('recusa id que não serve pra pasta, data estranha e nome vazio', () => {
    expect(ehRodada({ ...valida(), id: '../../fora' })).toBe(false);
    expect(ehRodada({ ...valida(), id: 'abc' })).toBe(false);
    expect(ehRodada({ ...valida(), data: 'ontem' })).toBe(false);
    expect(ehRodada({ ...valida(), nome: '  ' })).toBe(false);
    expect(ehRodada({ ...valida(), nome: 'x'.repeat(61) })).toBe(false);
  });

  it('recusa teste desconhecido, repetido, valor que não é número e jogo sem id', () => {
    const r = valida();
    const resultados = r.resultados as unknown[];
    expect(ehRodada({ ...r, resultados: [{ bench: 'cinebench2026', origem: 'digitado', valores: {} }] })).toBe(false);
    expect(ehRodada({ ...r, resultados: [resultados[0], resultados[0]] })).toBe(false);
    expect(ehRodada({ ...r, resultados: [{ bench: 'cpuz', origem: 'digitado', valores: { multi: '6040' } }] })).toBe(false);
    expect(ehRodada({ ...r, jogos: [{ ...(r.jogos as object[])[0], jogoId: '' }] })).toBe(false);
    expect(ehRodada({ ...r, condicoes: { ...(r.condicoes as object), gabineteFechado: 'sim' } })).toBe(false);
    expect(ehRodada({ ...r, condicoes: { ...(r.condicoes as object), versoesProgramas: { cinebench2026: '1' } } })).toBe(
      false,
    );
    expect(ehRodada(null)).toBe(false);
    expect(ehRodada([])).toBe(false);
  });

  it('conferirRodada devolve a rodada inteira, sem perder campo opcional', () => {
    const completa = montarRodada(
      entrada({
        condicoes: {
          gabineteFechado: false,
          planoEnergia: 'Equilibrado',
          versaoDriverGpu: 'Adrenalin 25.11.1',
          perfilBios: 'Padrão',
          programasFechados: false,
          ambienteC: 22.5,
          windows: 'Windows 11 Pro (10.0.26300)',
        },
      }),
    );
    expect(completa.condicoes.versoesProgramas).toEqual({ hwinfo: '8.60' });
    expect(completa.jogos?.[0]?.arquivo).toBe('summary.json');
    expect(completa.resultados[0]?.arquivo).toBe('sensores.csv');
    expect(conferirRodada(completa)).toEqual(completa);
    expect(conferirRodada(JSON.parse(JSON.stringify(completa)))).toEqual(completa);
  });

  it('recusa cada campo com o tipo errado', () => {
    const r = valida();
    const resultados = r.resultados as Record<string, unknown>[];
    const jogo = (r.jogos as Record<string, unknown>[])[0] ?? {};
    const cond = r.condicoes as Record<string, unknown>;
    const ruins: Record<string, unknown>[] = [
      { ...r, resultados: [{ ...resultados[0], origem: 'arquivo' }] },
      { ...r, jogos: [{ ...jogo, origem: 'estimado' }] },
      { ...r, data: '2026-11-22xyz' },
      { ...r, data: '2026-11-22T21:30:05-03:00 ' },
      { ...r, condicoes: { ...cond, planoEnergia: 3 } },
      { ...r, condicoes: { ...cond, versaoDriverGpu: undefined } },
      { ...r, condicoes: { ...cond, perfilBios: 'x'.repeat(261) } },
      { ...r, condicoes: { ...cond, ambienteC: '22' } },
      { ...r, condicoes: { ...cond, windows: 11 } },
      { ...r, condicoes: { ...cond, programasFechados: 1 } },
      { ...r, completa: 'sim' },
      { ...r, jogos: [{ ...jogo, resolucao: '5k' }] },
      { ...r, jogos: [{ ...jogo, minimo: undefined }] },
      { ...r, jogos: [{ ...jogo, fpsMedio: Number.NaN }] },
      { ...r, jogos: Array.from({ length: 51 }, () => jogo) },
      { ...r, jogos: 'nenhum' },
      { ...r, resultados: [{ bench: 'cpuz', origem: 'digitado', valores: { ['k'.repeat(41)]: 1 } }] },
      { ...r, resultados: [{ bench: 'cpuz', origem: 'digitado', valores: {}, arquivo: 5 }] },
      { ...r, resultados: 'cpuz' },
    ];
    for (const ruim of ruins) expect(ehRodada(ruim), JSON.stringify(ruim).slice(0, 200)).toBe(false);
    // No limite ainda passa: 50 jogos e chave de valor com 40 caracteres.
    expect(ehRodada({ ...r, jogos: Array.from({ length: 50 }, () => jogo) })).toBe(true);
    expect(ehRodada({ ...r, resultados: [{ bench: 'cpuz', origem: 'digitado', valores: { ['k'.repeat(40)]: 1 } }] })).toBe(true);
  });

  it('conferirRodada tira os campos a mais e recusa o que passa do teto', () => {
    const limpa = conferirRodada({ ...valida(), extra: 'x', condicoes: { ...(valida().condicoes as object), outro: 1 } });
    expect(limpa).not.toHaveProperty('extra');
    expect(limpa?.condicoes).not.toHaveProperty('outro');
    // Cada texto tem teto, mas um teste com milhares de valores passaria na forma: o teto do JSON barra.
    const valores = Object.fromEntries(Array.from({ length: 6000 }, (_, i) => [`v${i}`, i]));
    const gigante = { ...valida(), resultados: [{ bench: 'cpuz', origem: 'digitado', valores }] };
    expect(ehRodada(gigante)).toBe(true);
    expect(JSON.stringify(gigante).length).toBeGreaterThan(LIMITE_RODADA_BYTES);
    expect(conferirRodada(gigante)).toBeNull();
  });
});
