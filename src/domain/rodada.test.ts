import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  conferirRodada,
  cyberpunkServeDeBase,
  ehPresetAltoDoArquivo,
  ehRodada,
  isoLocal,
  LIMITE_RODADA_BYTES,
  medicaoCompleta,
  montarRodada,
  type EntradaRodada,
} from './rodada';
import type { JogoAcompanhado, MedicaoJogo, PontoSerie, SpecsPerfil, TrechoBateria } from './tipos';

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
      cpuz: { estado: 'digitado', valores: { single: '641', multi: '6040' } },
      furmark2: { estado: 'pendente' },
      // Importado (v0.8.0): os números do arquivo, com uma correção feita à mão por cima.
      crystaldiskmark: {
        estado: 'importado',
        arquivo: 'cdm.txt',
        importados: { leituraSeq: 5388.055, escritaSeq: 1154.569, leitura4k: 48.633, escrita4k: 158.232 },
        valores: { escrita4k: '160' },
      },
    },
    versoes: { hwinfo: ' 8.60 ', cpuz: '', furmark2: '2.9' },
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
    mudancas: { tipo: 'lista', itens: [{ tipo: 'pastaTermica', pecas: ['gpu'], detalhes: ' Arctic MX-6 ' }] },
    ...mudar,
  };
}

describe('montarRodada', () => {
  it('monta a rodada: digitado com os números digitados, importado com os lidos (e a correção), nome "Rodada N"', () => {
    const r = montarRodada(entrada());
    expect(r.id).toBe('0f8e2c1a-1111-4222-8333-944455556666');
    expect(r.data).toMatch(/^2026-11-22T21:30:05[+-]\d{2}:\d{2}$/);
    expect(r.nome).toBe('Rodada 3');
    expect(r.completa).toBe(false);
    expect(r.resultados).toEqual([
      { bench: 'hwinfo', origem: 'digitado', valores: { tempMaxCpu: 74, tempMaxGpu: 71.5 }, arquivo: 'sensores.csv' },
      { bench: 'cpuz', origem: 'digitado', valores: { single: 641, multi: 6040 } },
      {
        bench: 'crystaldiskmark',
        origem: 'importado',
        valores: { leituraSeq: 5388.055, escritaSeq: 1154.569, leitura4k: 48.633, escrita4k: 160 },
        arquivo: 'cdm.txt',
      },
    ]);
  });

  it('o Cinebench (fora da bateria desde a 0.8.0) não entra mais na rodada', () => {
    const r = montarRodada(
      entrada({ bateria: { cinebench2024: { estado: 'digitado', valores: { multi: '842', single: '99' } } } }),
    );
    expect(r.resultados).toEqual([]);
    expect(r.completa).toBe(false);
  });

  it('HWiNFO importado leva a série e os trechos do log', () => {
    const serie: PontoSerie[] = [
      { t: 0, cpuUso: 5, gpuUso: 1, tempCpu: 45, tempGpu: 38, hotspot: 40, pptCpu: 30, potGpu: 12, tempDiscoMax: 40, estrangCpu: false },
      { t: 2, cpuUso: 99, gpuUso: null, tempCpu: 79.5, tempGpu: null, hotspot: null, pptCpu: 110, potGpu: null, tempDiscoMax: null, estrangCpu: true },
    ];
    const trechos: TrechoBateria[] = [{ teste: 'cpuz', inicio: 2, fim: 2, confianca: 'baixa' }];
    const r = montarRodada(
      entrada({
        bateria: { hwinfo: { estado: 'importado', arquivo: 'log.CSV', importados: { tempMaxCpu: 79.5 }, serie, trechos } },
      }),
    );
    expect(r.resultados).toEqual([
      { bench: 'hwinfo', origem: 'importado', valores: { tempMaxCpu: 79.5 }, arquivo: 'log.CSV', serie, trechos },
    ]);
    expect(conferirRodada(JSON.parse(JSON.stringify(r)))).toEqual(r);
    const [resultado] = r.resultados;
    const ponto = { ...serie[0], tempCpu: '45' };
    expect(ehRodada({ ...r, resultados: [{ ...resultado, serie: [ponto] }] })).toBe(false);
    expect(ehRodada({ ...r, resultados: [{ ...resultado, serie: [{ ...serie[0], estrangCpu: 'não' }] }] })).toBe(false);
    expect(ehRodada({ ...r, resultados: [{ ...resultado, serie: Array.from({ length: 1001 }, () => serie[0]) }] })).toBe(
      false,
    );
    expect(ehRodada({ ...r, resultados: [{ ...resultado, trechos: [{ ...trechos[0], teste: 'cinebench' }] }] })).toBe(false);
    expect(ehRodada({ ...r, resultados: [{ ...resultado, trechos: [{ ...trechos[0], inicio: 5 }] }] })).toBe(false);
    expect(ehRodada({ ...r, resultados: [{ ...resultado, trechos: [{ ...trechos[0], confianca: 'media' }] }] })).toBe(false);
  });

  it('jogo entra só com as 4 medições (só o arquivo ainda não é medição)', () => {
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

  it('jogo importado (Cyberpunk lido do arquivo) entra com origem importado; só com o FPS médio, não', () => {
    const lido = { fpsMedio: 44.32, low1: 35.5, low01: 33.96, minimo: 33.61 };
    const r = montarRodada(
      entrada({
        jogos: [
          {
            jogo: cyberpunk,
            estado: { estado: 'importado', resolucao: '1080p', preset: 'Alto', importados: lido, arquivo: 'summary.json + frames.csv' },
          },
          { jogo: cs2, estado: { estado: 'importado', resolucao: '1080p', preset: 'Muito alto', importados: { fpsMedio: 300 } } },
        ],
      }),
    );
    expect(r.jogos).toEqual([
      {
        jogoId: 'cyberpunk-2077',
        nome: 'Cyberpunk 2077',
        origem: 'importado',
        resolucao: '1080p',
        preset: 'Alto',
        ...lido,
        arquivo: 'summary.json + frames.csv',
      },
    ]);
  });

  it('nome digitado vale (sem espaço nas pontas); completa = os 4 testes da bateria feitos', () => {
    const feito = { estado: 'digitado' as const, valores: { x: '1' } };
    const r = montarRodada(
      entrada({
        nome: '  Rodada 3 · BIOS nova ',
        bateria: { hwinfo: feito, cpuz: feito, furmark2: feito, crystaldiskmark: { estado: 'importado', arquivo: 'cdm.txt' } },
      }),
    );
    expect(r.nome).toBe('Rodada 3 · BIOS nova');
    expect(r.completa).toBe(true);
    const semCdm = montarRodada(entrada({ bateria: { hwinfo: feito, cinebench2024: feito, cpuz: feito, furmark2: feito } }));
    expect(semCdm.completa).toBe(false);
  });

  it('valor digitado que não é número fica de fora; jogo com medição incompleta não entra', () => {
    const r = montarRodada(
      entrada({
        bateria: { cpuz: { estado: 'digitado', valores: { multi: 'abc', single: '99' } } },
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
    expect(r.resultados).toEqual([{ bench: 'cpuz', origem: 'digitado', valores: { single: 99 } }]);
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

  it('rodada antiga com o Cinebench 2024 (de antes da 0.8.0) ainda passa', () => {
    const r = valida();
    const antigo = { bench: 'cinebench2024', origem: 'digitado', valores: { multi: 842, single: 99 } };
    expect(ehRodada({ ...r, resultados: [...(r.resultados as unknown[]), antigo] })).toBe(true);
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
    const valores = Object.fromEntries(Array.from({ length: 30000 }, (_, i) => [`v${i}`, i]));
    const gigante = { ...valida(), resultados: [{ bench: 'cpuz', origem: 'digitado', valores }] };
    expect(ehRodada(gigante)).toBe(true);
    expect(JSON.stringify(gigante).length).toBeGreaterThan(LIMITE_RODADA_BYTES);
    expect(conferirRodada(gigante)).toBeNull();
  });
});

describe('revisão da Parte 1 (v0.8.0)', () => {
  it('rodada da 0.7.0 com os 4 testes de hoje e sem o Cinebench, gravada como incompleta: completa na leitura', () => {
    const r = montarRodada(
      entrada({
        bateria: {
          hwinfo: { estado: 'digitado', valores: { tempMaxCpu: '74', tempMaxGpu: '71' } },
          cpuz: { estado: 'digitado', valores: { single: '641', multi: '6040' } },
          furmark2: { estado: 'digitado', valores: { pontos: '10731', fpsMedio: '179' } },
          crystaldiskmark: { estado: 'digitado', valores: { leituraSeq: '5388', escritaSeq: '1154', leitura4k: '48', escrita4k: '158' } },
        },
      }),
    );
    expect(r.completa).toBe(true);
    const gravada070 = { ...r, completa: false };
    expect(ehRodada(gravada070)).toBe(true);
    expect(conferirRodada(gravada070)?.completa).toBe(true);
    // O contrário também: gravada como completa sem os 4 de hoje (só com o Cinebench a mais) não é.
    const semCdm = { ...r, resultados: r.resultados.filter((x) => x.bench !== 'crystaldiskmark'), completa: true };
    expect(conferirRodada(semCdm)?.completa).toBe(false);
  });

  it('nome do arquivo longo ("a + b" com dois nomes de 255): cortado, e a rodada passa na conferência', () => {
    const longo = `${'a'.repeat(250)}.json + ${'b'.repeat(250)}.csv`;
    const r = montarRodada(
      entrada({
        bateria: { ...entrada().bateria, hwinfo: { estado: 'digitado', valores: { tempMaxCpu: '74' }, arquivo: longo } },
        jogos: [
          {
            jogo: cyberpunk,
            estado: {
              estado: 'importado',
              resolucao: '1080p',
              preset: 'Alto',
              importados: { fpsMedio: 44.32, low1: 35.5, low01: 33.96, minimo: 33.61 },
              arquivo: longo,
            },
          },
        ],
      }),
    );
    expect(r.jogos?.[0]?.arquivo).toHaveLength(260);
    expect(r.resultados[0]?.arquivo).toHaveLength(260);
    expect(conferirRodada(r)).not.toBeNull();
  });

  it('medição completa = as 4 métricas (importado só com o summary.json não é)', () => {
    const base = { resolucao: '1080p' as const, preset: 'Alto' };
    expect(medicaoCompleta({ ...base, estado: 'importado', importados: { fpsMedio: 44.32 } })).toBe(false);
    expect(
      medicaoCompleta({ ...base, estado: 'importado', importados: { fpsMedio: 44.32 }, valores: { low1: '35', low01: '33', minimo: '33' } }),
    ).toBe(true);
    expect(medicaoCompleta({ ...base, estado: 'digitado', valores: { fpsMedio: '62', low1: '48', low01: '39', minimo: '35' } })).toBe(true);
    expect(medicaoCompleta({ ...base, estado: 'pendente' })).toBe(false);
  });
});

describe('"O que você mudou?" na rodada (v0.8.0, Parte 3)', () => {
  it('montarRodada com cada forma: lista (normalizada), nada e a linha de base na primeira', () => {
    expect(montarRodada(entrada()).mudancas).toEqual({
      tipo: 'lista',
      itens: [{ tipo: 'pastaTermica', pecas: ['gpu'], detalhes: 'Arctic MX-6' }],
    });
    expect(montarRodada(entrada({ mudancas: { tipo: 'nada' } })).mudancas).toEqual({ tipo: 'nada' });
    // Primeira rodada (nenhuma salva): linha de base, seja o que for que venha.
    expect(montarRodada(entrada({ quantasSalvas: 0, mudancas: { tipo: 'nada' } })).mudancas).toEqual({
      tipo: 'linhaDeBase',
    });
    for (const m of [{ tipo: 'nada' } as const, { tipo: 'linhaDeBase' } as const]) {
      expect(conferirRodada(montarRodada(entrada({ mudancas: m })))?.mudancas).toEqual(m);
    }
  });

  it('conferirRodada copia as mudanças, sem campo a mais', () => {
    const r = montarRodada(entrada()) as unknown as Record<string, unknown>;
    const comExtra = {
      ...r,
      mudancas: { tipo: 'lista', extra: 1, itens: [{ tipo: 'limpeza', pecas: ['fans'], detalhes: 'pó', outro: 2 }] },
    };
    expect(conferirRodada(comExtra)?.mudancas).toEqual({
      tipo: 'lista',
      itens: [{ tipo: 'limpeza', pecas: ['fans'], detalhes: 'pó' }],
    });
  });

  it('recusa mudanças inválidas na rodada', () => {
    const r = montarRodada(entrada()) as unknown as Record<string, unknown>;
    const ruins = [
      { tipo: 'talvez' },
      { tipo: 'lista', itens: [] },
      { tipo: 'lista', itens: [{ tipo: 'outro', pecas: ['cpu'] }] },
      { tipo: 'lista', itens: [{ tipo: 'limpeza', pecas: [] }] },
      { tipo: 'lista', itens: [{ tipo: 'limpeza', pecas: ['cpu'], detalhes: 'x'.repeat(301) }] },
      'nada',
    ];
    for (const m of ruins) expect(ehRodada({ ...r, mudancas: m }), JSON.stringify(m)).toBe(false);
  });

  it('recusa listas com buraco (resultados, jogos e a série), que o JSON gravaria como null', () => {
    const r = montarRodada(entrada()) as unknown as Record<string, unknown> & { resultados: unknown[] };
    expect(ehRodada(r)).toBe(true);
    const resultados = [...r.resultados];
    resultados.length += 1;
    expect(ehRodada(structuredClone({ ...r, resultados }))).toBe(false);
    expect(ehRodada(structuredClone({ ...r, jogos: new Array(1) }))).toBe(false);
    const primeiro = r.resultados[0] as Record<string, unknown>;
    expect(ehRodada({ ...r, resultados: [{ ...primeiro, serie: new Array(1) }, ...r.resultados.slice(1)] })).toBe(false);
  });

  it('rodada antiga, sem mudancas, continua válida (e segue sem)', () => {
    const antiga = montarRodada(entrada()) as unknown as Record<string, unknown>;
    delete antiga.mudancas;
    expect(ehRodada(antiga)).toBe(true);
    expect(conferirRodada(antiga)).not.toHaveProperty('mudancas');
  });
});

describe('peças na rodada (v0.9.0)', () => {
  const pecas: SpecsPerfil = {
    cpu: { tipo: 'cpu', nome: 'Ryzen 7 5700X', detalhes: { núcleos: '8 núcleos, 16 threads' }, baseId: 'amd-ryzen-7-5700x' },
    gpu: { tipo: 'gpu', nome: 'Radeon RX 9060 XT 16 GB', detalhes: { deviceId: '1002:7590' }, baseId: 'amd-radeon-rx-9060-xt-16gb' },
    placa: { tipo: 'placa', nome: 'MSI B550M-A PRO', detalhes: { chipset: 'B550' } },
    fonte: { watts: 600, certificacao: '80 Plus' },
    ram: { gb: 32, mhz: 3200, modulos: 2, ddr: 'DDR4' },
    armazenamento: [{ nome: 'Kingston NV3 1 TB', tipo: 'NVMe', gb: 1000, baseId: 'kingston-nv3-1tb' }],
  };

  it('montarRodada guarda uma cópia das peças (com o baseId), e a rodada continua válida', () => {
    const r = montarRodada(entrada({ pecas }));
    expect(r.pecas).toEqual(pecas);
    expect(r.pecas).not.toBe(pecas);
    expect(ehRodada(r)).toBe(true);
    expect(conferirRodada(r)?.pecas).toEqual(pecas);
  });

  it('peças erradas recusam a rodada; campo a mais nas peças não vai pro banco', () => {
    const r = montarRodada(entrada({ pecas })) as unknown as Record<string, unknown>;
    expect(ehRodada({ ...r, pecas: { ...pecas, cpu: { nome: 1 } } })).toBe(false);
    expect(ehRodada({ ...r, pecas: { ...pecas, cpu: { ...pecas.cpu, baseId: '' } } })).toBe(false);
    expect(ehRodada({ ...r, pecas: 'Ryzen' })).toBe(false);
    // Lista de discos esparsa (o clone do IPC mantém o buraco; o JSON gravaria null e a rodada sumiria).
    const esparso: unknown[] = [];
    esparso[1] = { nome: 'D', tipo: 'NVMe', gb: 1000 };
    expect(ehRodada({ ...r, pecas: { ...pecas, armazenamento: esparso } })).toBe(false);
    const comExtra = { ...r, pecas: { ...pecas, extra: 1, cpu: { ...pecas.cpu, extra: 2 } } };
    expect(ehRodada(comExtra)).toBe(true);
    expect(JSON.stringify(conferirRodada(comExtra))).not.toContain('extra');
  });

  it('rodada antiga, sem pecas, continua válida (e segue sem); sem pecas na entrada, a rodada sai sem', () => {
    const antiga = montarRodada(entrada({ pecas })) as unknown as Record<string, unknown>;
    delete antiga.pecas;
    expect(ehRodada(antiga)).toBe(true);
    expect(conferirRodada(antiga)).not.toHaveProperty('pecas');
    expect(montarRodada(entrada())).not.toHaveProperty('pecas');
  });

  it('com as peças, a rodada cabe nos 256 kB', () => {
    expect(JSON.stringify(montarRodada(entrada({ pecas }))).length).toBeLessThan(LIMITE_RODADA_BYTES);
  });
});

describe('preset e ray tracing do arquivo na medição (v0.11.0)', () => {
  const lido = { fpsMedio: 44.32, low1: 35.5, low01: 33.96, minimo: 33.61 };
  const comArquivo = (mudar: Partial<EntradaRodada['jogos'][number]['estado']> = {}) =>
    montarRodada(
      entrada({
        jogos: [
          {
            jogo: cyberpunk,
            estado: {
              estado: 'importado',
              resolucao: '1080p',
              preset: 'Alto',
              importados: lido,
              arquivo: 'summary.json + frames.csv',
              presetDoArquivo: 'Custom',
              rayTracing: true,
              ...mudar,
            },
          },
        ],
      }),
    );

  it('montarRodada grava o preset e o ray tracing do arquivo; conferirRodada copia (e volta do JSON)', () => {
    const r = comArquivo();
    expect(r.jogos?.[0]).toEqual({
      jogoId: 'cyberpunk-2077',
      nome: 'Cyberpunk 2077',
      origem: 'importado',
      resolucao: '1080p',
      preset: 'Alto',
      ...lido,
      arquivo: 'summary.json + frames.csv',
      presetDoArquivo: 'Custom',
      rayTracing: true,
    });
    expect(ehRodada(r)).toBe(true);
    expect(conferirRodada(r)).toEqual(r);
    expect(conferirRodada(JSON.parse(JSON.stringify(r)))).toEqual(r);
    // false também é guardado (é o que diz "sem ray tracing").
    expect(conferirRodada(comArquivo({ presetDoArquivo: 'High', rayTracing: false }))?.jogos?.[0]).toMatchObject({
      presetDoArquivo: 'High',
      rayTracing: false,
    });
  });

  it('sem o que o arquivo diz (só o frames.csv) ou digitado: a medição sai sem os campos', () => {
    const soFrames = comArquivo({ presetDoArquivo: undefined, rayTracing: undefined });
    expect(soFrames.jogos?.[0]).not.toHaveProperty('presetDoArquivo');
    expect(soFrames.jogos?.[0]).not.toHaveProperty('rayTracing');
    // Digitado depois de um arquivo que não deu pra ler: o que sobrou do arquivo não vai pra rodada.
    const digitado = comArquivo({
      estado: 'digitado',
      importados: undefined,
      valores: { fpsMedio: '62', low1: '48', low01: '39', minimo: '35' },
    });
    expect(digitado.jogos?.[0]).toMatchObject({ origem: 'digitado', fpsMedio: 62 });
    expect(digitado.jogos?.[0]).not.toHaveProperty('presetDoArquivo');
    expect(digitado.jogos?.[0]).not.toHaveProperty('rayTracing');
  });

  it('preset do arquivo comprido é cortado no teto (a rodada continua passando)', () => {
    const r = comArquivo({ presetDoArquivo: 'P'.repeat(300) });
    expect(r.jogos?.[0]?.presetDoArquivo).toHaveLength(60);
    expect(ehRodada(r)).toBe(true);
  });

  it('medição antiga, sem os campos, continua válida (e segue sem)', () => {
    const antiga = montarRodada(entrada());
    expect(antiga.jogos?.[0]).not.toHaveProperty('presetDoArquivo');
    expect(ehRodada(antiga)).toBe(true);
    expect(conferirRodada(antiga)?.jogos?.[0]).not.toHaveProperty('rayTracing');
  });

  it('recusa os campos com o tipo errado; tira o que for a mais', () => {
    const r = comArquivo() as unknown as Record<string, unknown>;
    const jogo = (r.jogos as Record<string, unknown>[])[0] ?? {};
    const ruins = [
      { ...jogo, presetDoArquivo: 3 },
      { ...jogo, presetDoArquivo: 'x'.repeat(61) },
      { ...jogo, presetDoArquivo: null },
      { ...jogo, rayTracing: 'sim' },
      { ...jogo, rayTracing: 1 },
      { ...jogo, rayTracing: null },
    ];
    for (const ruim of ruins) expect(ehRodada({ ...r, jogos: [ruim] }), JSON.stringify(ruim)).toBe(false);
    const comExtra = conferirRodada({ ...r, jogos: [{ ...jogo, rayTracedReflections: true }] });
    expect(comExtra?.jogos?.[0]).not.toHaveProperty('rayTracedReflections');
    expect(comExtra?.jogos?.[0]?.rayTracing).toBe(true);
  });
});

describe('cyberpunkServeDeBase (v0.11.0)', () => {
  const medicao = (mudar: Partial<MedicaoJogo> = {}): MedicaoJogo => ({
    jogoId: 'cyberpunk-2077',
    nome: 'Cyberpunk 2077',
    origem: 'importado',
    resolucao: '1080p',
    preset: 'Alto',
    fpsMedio: 110,
    low1: 90,
    low01: 80,
    minimo: 75,
    presetDoArquivo: 'High',
    rayTracing: false,
    ...mudar,
  });

  it('só a importada com o preset High (ou Alto) e sem ray tracing', () => {
    expect(cyberpunkServeDeBase(medicao())).toBe(true);
    expect(cyberpunkServeDeBase(medicao({ presetDoArquivo: 'high' }))).toBe(true);
    expect(cyberpunkServeDeBase(medicao({ presetDoArquivo: ' HIGH ' }))).toBe(true);
    expect(cyberpunkServeDeBase(medicao({ presetDoArquivo: 'Alto' }))).toBe(true);
    expect(ehPresetAltoDoArquivo('alto')).toBe(true);
    expect(ehPresetAltoDoArquivo(undefined)).toBe(false);
  });

  it('com ray tracing, outro preset, digitada ou sem os campos: não serve', () => {
    expect(cyberpunkServeDeBase(medicao({ rayTracing: true }))).toBe(false);
    expect(cyberpunkServeDeBase(medicao({ presetDoArquivo: 'Custom' }))).toBe(false);
    expect(cyberpunkServeDeBase(medicao({ presetDoArquivo: 'Ultra' }))).toBe(false);
    expect(cyberpunkServeDeBase(medicao({ presetDoArquivo: 'Ray Tracing: Low' }))).toBe(false);
    expect(cyberpunkServeDeBase(medicao({ origem: 'digitado' }))).toBe(false);
    expect(cyberpunkServeDeBase(medicao({ presetDoArquivo: undefined }))).toBe(false);
    expect(cyberpunkServeDeBase(medicao({ rayTracing: undefined }))).toBe(false);
    // O preset escolhido na Nova rodada não conta: vale o que o arquivo diz.
    expect(cyberpunkServeDeBase(medicao({ preset: 'Alto', presetDoArquivo: 'Custom' }))).toBe(false);
    expect(cyberpunkServeDeBase(medicao({ preset: 'Ultra', presetDoArquivo: 'High' }))).toBe(true);
  });
});
