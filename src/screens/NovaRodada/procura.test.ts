import { describe, expect, it } from 'vitest';
import {
  achadoGrandeDemais,
  comoPegarAbreSozinho,
  desdeDaProcura,
  JANELA_PROCURA_MS,
  MAX_BYTES_ACHADO,
  mensagemDaProcura,
} from './procura';

const HORA = 60 * 60 * 1000;
const AS_16 = new Date(2026, 10, 26, 16, 0, 0).getTime();
const AS_10 = new Date(2026, 10, 26, 10, 0, 0).getTime();

describe('desdeDaProcura', () => {
  it('sem marca e sem rodada salva: as últimas 12 h', () => {
    expect(desdeDaProcura(undefined, [], AS_16)).toBe(new Date(AS_16 - JANELA_PROCURA_MS).toISOString());
  });

  it('com a marca do início: desde ela', () => {
    const marca = new Date(AS_16 - HORA).toISOString();
    expect(desdeDaProcura(marca, [], AS_16)).toBe(marca);
  });

  it('"antes × depois" no mesmo dia: os arquivos da rodada das 10:00 não voltam às 16:00', () => {
    const salva = new Date(AS_10).toISOString();
    const desde = Date.parse(desdeDaProcura(undefined, ['2026-11-16', salva], AS_16));
    expect(desde).toBe(AS_10);
    // O arquivo das 10:05 (a rodada anterior) fica de fora; o das 16:05 entra.
    expect(AS_10 + 5 * 60 * 1000 >= desde).toBe(true);
    expect(AS_10 - 5 * 60 * 1000 >= desde).toBe(false);
  });

  it('rodada salva de antes da janela, no futuro ou com data estranha não muda nada', () => {
    const padrao = new Date(AS_16 - JANELA_PROCURA_MS).toISOString();
    expect(desdeDaProcura(undefined, [new Date(AS_16 - 30 * HORA).toISOString()], AS_16)).toBe(padrao);
    expect(desdeDaProcura(undefined, [new Date(AS_16 + HORA).toISOString()], AS_16)).toBe(padrao);
    expect(desdeDaProcura(undefined, ['ontem'], AS_16)).toBe(padrao);
  });

  it('a marca do início antes da última rodada salva: vale a rodada salva', () => {
    const marca = new Date(AS_10 - HORA).toISOString();
    expect(Date.parse(desdeDaProcura(marca, [new Date(AS_10).toISOString()], AS_16))).toBe(AS_10);
  });
});

describe('arquivo achado grande demais', () => {
  it('acima de 100 MB não dá pra ler pela procura', () => {
    expect(achadoGrandeDemais([{ tamanho: MAX_BYTES_ACHADO }])).toBe(false);
    expect(achadoGrandeDemais([{ tamanho: 10 }, { tamanho: MAX_BYTES_ACHADO + 1 }])).toBe(true);
  });
});

describe('comoPegarAbreSozinho', () => {
  const base = { procuraFeita: true, usando: false, respondeu: false, visiveis: 0, pendente: true };

  it('fechado por padrão: antes da procura, com o cartão aberto, usando, ou item já feito', () => {
    expect(comoPegarAbreSozinho({ ...base, procuraFeita: false })).toBe(false);
    expect(comoPegarAbreSozinho({ ...base, visiveis: 2 })).toBe(false);
    expect(comoPegarAbreSozinho({ ...base, respondeu: true, usando: true })).toBe(false);
    expect(comoPegarAbreSozinho({ ...base, pendente: false })).toBe(false);
  });

  it('abre no item pendente depois da procura (nada achado, ou cartão respondido)', () => {
    expect(comoPegarAbreSozinho(base)).toBe(true);
    expect(comoPegarAbreSozinho({ ...base, respondeu: true, visiveis: 1 })).toBe(true);
  });
});

describe('mensagemDaProcura', () => {
  const base = { procurando: false, procuraFeita: true, visiveis: 0, uso: null };

  it('anuncia a procura, o cartão, o uso e o "nada achado"', () => {
    expect(mensagemDaProcura({ ...base, procurando: true })).toBe('Procurando os arquivos de hoje…');
    expect(mensagemDaProcura({ ...base, visiveis: 2 })).toBe('Achei 2 arquivos de hoje: confira o cartão acima.');
    expect(mensagemDaProcura({ ...base, uso: { lidos: ['HWiNFO', 'CrystalDiskMark'], falhas: [] } })).toBe(
      'Usei os arquivos de HWiNFO e CrystalDiskMark: confira cada item abaixo.',
    );
    expect(mensagemDaProcura({ ...base, uso: { lidos: [], falhas: ['FurMark 2'] } })).toContain('FurMark 2');
    expect(mensagemDaProcura({ ...base, uso: { lidos: [], falhas: [] } })).toContain('Cartão fechado');
    expect(mensagemDaProcura(base)).toContain('Nenhum arquivo novo de hoje');
    expect(mensagemDaProcura({ ...base, procuraFeita: false })).toBe('O app procura os arquivos de hoje sozinho ao abrir este passo.');
  });
});
