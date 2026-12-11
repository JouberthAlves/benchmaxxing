import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { PontoSerie, TrechoBateria } from '../tipos';
import { semBom } from './comum';
import {
  acharTrechos,
  lerHwinfo,
  MAX_PONTOS_SERIE,
  nomeDoDisco,
  reduzirSerie,
  TRECHOS_DE_CARGA,
  type MarcasTrechos,
  type PontoLido,
} from './hwinfo';

/**
 * Fixtures: logs reais deste PC, recortados e sem número de série (ver `fixtures/`):
 * - hwinfo-1min.csv: 2026-11-26, 311 colunas, 15 linhas, PC parado e um começo de carga;
 * - hwinfo-parado.csv: 2026-11-17, 326 colunas, 25 linhas (50 s) parado;
 * - hwinfo-cpuz.csv: 2026-11-17, o log inteiro do CPU-Z com carga (~5 min), só com as colunas que o
 *   leitor usa e as vizinhas que confundem (os dois discos, o limite de potência da GPU…).
 */
function fixture(nome: string): Uint8Array {
  return new Uint8Array(fs.readFileSync(path.join(import.meta.dirname, 'fixtures', nome)));
}

function texto(bytes: Uint8Array): string {
  return new TextDecoder('utf-8').decode(bytes);
}

const utf8 = (t: string) => new TextEncoder().encode(t);

/** Texto → windows-1252 (o que tiver fora do Latin-1 vira "?"). Sem BOM. */
function windows1252(t: string): Uint8Array {
  return Uint8Array.from([...t].map((c) => (c.charCodeAt(0) < 256 ? c.charCodeAt(0) : 63)));
}

function ler(nome: string) {
  const r = lerHwinfo(fixture(nome), nome);
  if (!r.ok) throw new Error(r.erro);
  return r;
}

describe('lerHwinfo com os logs reais', () => {
  it('acha as colunas pelos apelidos pt-BR, no log novo (311 colunas)', () => {
    const r = ler('hwinfo-1min.csv');
    expect(r.detalhes.colunas).toEqual({
      cpuUso: 'Uso total da CPU [%]',
      tempCpu: 'CPU (Tctl/Tdie) [°C]',
      pptCpu: 'CPU PPT [W]',
      estrangCpu: 'Estrangulamento térmico (HTC) [Yes/No]',
      gpuUso: 'Utilização de GPU [%]',
      tempGpu: 'Temperatura GPU [°C]',
      hotspot: 'GPU Hot Spot Temperatura (Max) [°C]',
      potGpu: 'Potência gráfica total (TGP) [W]',
      tempDisco: 'Temperatura do disco [°C]',
    });
    expect(r.detalhes.inicio).toBe('2026-11-26T03:24:29');
    expect(r.detalhes.pontos).toBe(15);
    expect(r.detalhes.intervaloS).toBe(2);
    // Hora sem zero à esquerda ("3:25:1.943") e a linha de grupos do rodapé fora dos dados.
    expect(r.detalhes.serie[0]).toEqual({
      t: 0,
      cpuUso: 5.1,
      gpuUso: 2,
      tempCpu: 49,
      tempGpu: 34,
      hotspot: 36.9,
      pptCpu: 32.8,
      // A maior das colunas de potência da GPU com "total"/"máxima" (sem o limite de 182 W).
      potGpu: 20.3,
      // As duas colunas de temperatura do disco (38 e 61 °C): a maior.
      tempDiscoMax: 61,
      estrangCpu: false,
    });
    expect(r.detalhes.discos).toEqual(['KINGSTON SNV3S1000G [C:]']);
    // 30 s de log: curto demais pra qualquer trecho. A coluna do estrangulamento existe, mas sem
    // trecho de carga não dá pra dizer que não estrangulou: fica ausente.
    expect(r.detalhes.trechos).toEqual([]);
    expect(r.valores).toEqual({});
    expect(r.avisos.some((a) => a.includes('trecho do CPU-Z'))).toBe(true);
  });

  it('log parado: o trecho parado e a temperatura média dele', () => {
    const r = ler('hwinfo-parado.csv');
    expect(r.detalhes.trechos).toEqual([{ teste: 'parado', inicio: 0, fim: 48.1, confianca: 'baixa' }]);
    expect(r.valores.tempParadoCpu).toBeCloseTo(55.4, 1);
    expect(r.valores.tempParadoGpu).toBeCloseTo(38.9, 1);
    // Os dois discos: a linha de grupos separa as colunas de nome repetido.
    expect(r.detalhes.discos).toEqual(['KINGSTON SNV3S1000G [C:]', 'KODAK SSD X120 PRO 512GB [D:]']);
  });

  it('log do CPU-Z: o trecho de carga e a temperatura máxima, média e o PPT', () => {
    const r = ler('hwinfo-cpuz.csv');
    expect(r.detalhes.trechos).toEqual([{ teste: 'cpuz', inicio: 8, fim: 330, confianca: 'baixa' }]);
    expect(r.valores).toEqual({ tempMaxCpu: 79.9, tempMediaCpu: 79.1, pptMaxCpu: 110.1, estrangulou: 0 });
    // Não confunde "Utilização total da CPU" com "Uso total da CPU", nem o limite com a potência da GPU.
    expect(r.detalhes.colunas.cpuUso).toBe('Uso total da CPU [%]');
    expect(Math.max(...r.detalhes.serie.map((p) => p.potGpu ?? 0))).toBeLessThan(182);
  });

  it('não guarda número de série e a série fica com no máximo ~600 pontos', () => {
    expect(nomeDoDisco('S.M.A.R.T.: KINGSTON SNV3S1000G (50026B7283BB06AC) [C:]')).toBe('KINGSTON SNV3S1000G [C:]');
    const r = ler('hwinfo-cpuz.csv');
    expect(JSON.stringify(r.detalhes)).not.toMatch(/\(D503GH|\(50026B/);
    expect(r.detalhes.serie.length).toBeLessThanOrEqual(MAX_PONTOS_SERIE);
  });
});

describe('lerHwinfo: casos quebrados e outros formatos de arquivo', () => {
  it('arquivo vazio, só com BOM, ou de outro programa', () => {
    expect(lerHwinfo(new Uint8Array(), 'x.csv')).toEqual({ ok: false, erro: 'O arquivo está vazio.' });
    expect(lerHwinfo(Uint8Array.from([0xef, 0xbb, 0xbf]), 'x.csv').ok).toBe(false);
    const furmark = lerHwinfo(fixture('furmark-_scores.csv'), '_scores.csv');
    expect(furmark.ok).toBe(false);
    if (!furmark.ok) expect(furmark.erro).toMatch(/não parece um log do HWiNFO/);
    expect(lerHwinfo(utf8('Date,Time,\n'), 'x.csv')).toEqual({
      ok: false,
      erro: 'O log do HWiNFO não tem nenhuma linha de medição.',
    });
  });

  it('cortado no meio: a linha cortada fica de fora, com aviso', () => {
    const bytes = fixture('hwinfo-parado.csv');
    const t = texto(bytes);
    // Corta no meio da 21ª linha de dados (sem o rodapé).
    const linhas = t.split('\n');
    const cortado = `${linhas.slice(0, 21).join('\n')}\n${(linhas[21] ?? '').slice(0, 300)}`;
    const r = lerHwinfo(utf8(cortado), 'cortado.csv');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.detalhes.pontos).toBe(20);
    expect(r.avisos).toContain('A última linha do log estava cortada e ficou de fora.');
    // Sem a linha de grupos, os discos ficam sem nome, mas a temperatura deles continua.
    expect(r.detalhes.discos).toEqual([]);
    expect(r.detalhes.serie[0]?.tempDiscoMax).toBe(56);
  });

  it('ponto e vírgula com vírgula decimal, CRLF e sem BOM em windows-1252', () => {
    const t = semBom(texto(fixture('hwinfo-parado.csv')));
    const convertido = t
      .split('\n')
      .map((linha) => {
        // Troca o separador (fora das aspas) e o decimal dos números.
        const campos: string[] = [];
        let atual = '';
        let aspas = false;
        for (const c of linha) {
          if (c === '"') aspas = !aspas;
          if (c === ',' && !aspas) {
            campos.push(atual);
            atual = '';
          } else atual += c;
        }
        campos.push(atual);
        return campos.map((c) => (/^-?\d+\.\d+$/.test(c) ? c.replace('.', ',') : c)).join(';');
      })
      .join('\r\n');
    const r = lerHwinfo(windows1252(convertido), 'pt.csv');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const original = ler('hwinfo-parado.csv');
    expect(r.valores).toEqual(original.valores);
    expect(r.detalhes.serie).toEqual(original.detalhes.serie);
    expect(r.detalhes.colunas).toEqual(original.detalhes.colunas);
  });

  it('coluna que não existe: o valor fica de fora, com aviso, sem derrubar a leitura', () => {
    const t = texto(fixture('hwinfo-cpuz.csv')).replaceAll('CPU PPT [W]', 'Outra coisa [W]');
    const r = lerHwinfo(utf8(t), 'sem-ppt.csv');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valores).not.toHaveProperty('pptMaxCpu');
    expect(r.valores.tempMaxCpu).toBe(79.9);
    expect(r.avisos[0]).toBe('O log não tem a coluna de potência da CPU (PPT): os números que dependem dela ficam de fora.');
    expect(r.detalhes.serie[0]?.pptCpu).toBeNull();
  });

  it('sem nenhuma coluna da CPU e da GPU: erro', () => {
    const r = lerHwinfo(utf8('Date,Time,"Memória [MB]",\n26.11.2026,3:24:29.853,100,\n'), 'x.csv');
    expect(r.ok).toBe(false);
  });

  it('apelidos en-US (não verificados): Total CPU Usage, GPU Temperature…', () => {
    const csv = [
      'Date,Time,"Total CPU Usage [%]","CPU (Tctl/Tdie) [°C]","GPU Temperature [°C]","GPU Utilization [%]",',
      ...Array.from({ length: 20 }, (_, i) => `1.2.2026,10:00:${i * 2}.0,5.0,45.0,38.0,1.0,`),
    ].join('\n');
    const r = lerHwinfo(utf8(csv), 'en.csv');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.detalhes.colunas.cpuUso).toBe('Total CPU Usage [%]');
    expect(r.valores.tempParadoCpu).toBe(45);
    expect(r.valores).not.toHaveProperty('estrangulou');
  });
});

/* ------------------------------------------------------------------ */
/* acharTrechos                                                        */
/* ------------------------------------------------------------------ */

function ponto(t: number, p: Partial<PontoSerie>): PontoLido {
  return {
    t,
    cpuUso: 3,
    gpuUso: 1,
    tempCpu: 45,
    tempGpu: 38,
    hotspot: 40,
    pptCpu: 30,
    potGpu: 15,
    tempDiscoMax: 40,
    estrangCpu: false,
    ...p,
  };
}

/** Pontos de 2 em 2 s, de `de` até `ate` (inclusive). */
function faixa(de: number, ate: number, p: (t: number) => Partial<PontoSerie>): PontoLido[] {
  const saida: PontoLido[] = [];
  for (let t = de; t <= ate; t += 2) saida.push(ponto(t, p(t)));
  return saida;
}

/**
 * FALTA uma amostra real de uma bateria inteira num log só. Esta série junta trechos reais (o log
 * parado e o do CPU-Z, um depois do outro) com uma rampa de GPU (FurMark 2) e uma subida de
 * temperatura do disco (CrystalDiskMark) sintéticas.
 */
function bateriaSintetica(): PontoLido[] {
  const parado = ler('hwinfo-parado.csv').detalhes.serie; // 0 a 48 s
  const cpuz = ler('hwinfo-cpuz.csv').detalhes.serie.map((p) => ({ ...p, t: p.t + 60 })); // 60 a 396 s
  const calma1 = faixa(398, 440, () => ({}));
  const furmark = faixa(442, 502, (t) => ({ gpuUso: 99, tempGpu: 40 + (t - 442) / 3, hotspot: 45 + (t - 442) / 2.5, potGpu: 160 }));
  const calma2 = faixa(504, 560, () => ({}));
  const cdm = faixa(562, 640, (t) => ({ cpuUso: 8, tempDiscoMax: 40 + Math.floor((t - 562) / 15) }));
  const calma3 = faixa(642, 700, () => ({ tempDiscoMax: 45 }));
  return [...parado, ...cpuz, ...calma1, ...furmark, ...calma2, ...cdm, ...calma3];
}

describe('acharTrechos', () => {
  it('bateria inteira (série sintética com trechos reais): os 4 trechos, na ordem', () => {
    const trechos = acharTrechos(bateriaSintetica());
    expect(trechos.map((t) => t.teste)).toEqual(['parado', 'cpuz', 'furmark', 'crystaldiskmark']);
    expect(trechos[0]).toEqual({ teste: 'parado', inicio: 0, fim: 48.1, confianca: 'alta' });
    expect(trechos[1]).toMatchObject({ teste: 'cpuz', inicio: 68, fim: 390, confianca: 'baixa' });
    expect(trechos[2]).toMatchObject({ teste: 'furmark', inicio: 442, fim: 502, confianca: 'baixa' });
    // Do mínimo antes do pico até o pico da temperatura do disco.
    expect(trechos[3]).toMatchObject({ teste: 'crystaldiskmark', confianca: 'baixa' });
    expect(trechos[3]?.inicio).toBeGreaterThanOrEqual(560);
    expect(trechos[3]?.fim).toBeLessThanOrEqual(640);
  });

  it('CPU-Z: o bench (bloco mais curto) e o stress (o mais longo) entram juntos', () => {
    const serie = [
      ...faixa(0, 40, () => ({})),
      ...faixa(42, 56, () => ({ cpuUso: 100, tempCpu: 70 })), // bench, 14 s
      ...faixa(58, 80, () => ({ cpuUso: 10 })),
      ...faixa(82, 202, () => ({ cpuUso: 100, tempCpu: 80 })), // stress, 2 min
      ...faixa(204, 240, () => ({})),
    ];
    expect(acharTrechos(serie).find((t) => t.teste === 'cpuz')).toEqual({
      teste: 'cpuz',
      inicio: 42,
      fim: 202,
      confianca: 'baixa',
    });
  });

  it('queda curta (< 5 s) não quebra o bloco; queda longa quebra', () => {
    const curta = [
      ...faixa(0, 30, () => ({ gpuUso: 99 })),
      ponto(32, { gpuUso: 10 }),
      ...faixa(34, 60, () => ({ gpuUso: 99 })),
    ];
    expect(acharTrechos(curta).find((t) => t.teste === 'furmark')).toMatchObject({ inicio: 0, fim: 60 });
    const longa = [
      ...faixa(0, 30, () => ({ gpuUso: 99 })),
      ...faixa(32, 40, () => ({ gpuUso: 10 })),
      ...faixa(42, 60, () => ({ gpuUso: 99 })),
    ];
    // Dois blocos (30 s e 18 s): só o de 30 s passa do mínimo de 20 s.
    expect(acharTrechos(longa).find((t) => t.teste === 'furmark')).toMatchObject({ inicio: 0, fim: 30 });
  });

  it('com marcas: ganha o trecho mais perto da marca, antes dela, com confiança alta', () => {
    const serie = [
      ...faixa(0, 40, () => ({})),
      ...faixa(42, 72, () => ({ gpuUso: 99 })), // 30 s
      ...faixa(74, 120, () => ({})),
      ...faixa(122, 202, () => ({ gpuUso: 99 })), // 80 s (o mais longo)
      ...faixa(204, 240, () => ({})),
    ];
    expect(acharTrechos(serie).find((t) => t.teste === 'furmark')).toMatchObject({ inicio: 122, confianca: 'baixa' });
    expect(acharTrechos(serie, { furmark: 100 }).find((t) => t.teste === 'furmark')).toEqual({
      teste: 'furmark',
      inicio: 42,
      fim: 72,
      confianca: 'alta',
    });
    expect(acharTrechos(serie, { furmark: 230 }).find((t) => t.teste === 'furmark')).toMatchObject({
      inicio: 122,
      confianca: 'alta',
    });
    // Marca antes de qualquer bloco: o mais perto (depois), com confiança baixa.
    expect(acharTrechos(serie, { furmark: 10 }).find((t) => t.teste === 'furmark')).toMatchObject({
      inicio: 42,
      confianca: 'baixa',
    });
  });

  it('CrystalDiskMark: o disco que esquenta conta, mesmo com outro disco mais quente parado', () => {
    const serie = [
      ...faixa(0, 40, () => ({ tempDiscos: [38, 61], tempDiscoMax: 61 })),
      ...faixa(42, 60, () => ({ cpuUso: 100, tempDiscos: [38, 61], tempDiscoMax: 61 })), // CPU-Z
      ...faixa(62, 120, (t) => ({ cpuUso: 6, tempDiscos: [38 + Math.floor((t - 62) / 12), 61], tempDiscoMax: 61 })),
    ];
    const cdm = acharTrechos(serie).find((t) => t.teste === 'crystaldiskmark');
    expect(cdm).toBeDefined();
    expect(cdm?.fim).toBe(110);
    // Sem subida de 3 °C, nada.
    const parado = faixa(0, 100, () => ({ tempDiscos: [38, 61], tempDiscoMax: 61 }));
    expect(acharTrechos(parado).find((t) => t.teste === 'crystaldiskmark')).toBeUndefined();
  });

  it('a série reduzida faz média por janela e guarda o estrangulamento', () => {
    const serie = faixa(0, 3998, (t) => ({ tempCpu: t % 4 === 0 ? 70 : 80, estrangCpu: t === 1000 }));
    const reduzida = reduzirSerie(serie, 600);
    expect(reduzida.length).toBeLessThanOrEqual(600);
    expect(reduzida[0]?.tempCpu).toBe(75);
    expect(reduzida.filter((p) => p.estrangCpu)).toHaveLength(1);
    expect(reduzida[0]).not.toHaveProperty('tempDiscos');
  });
});

describe('lerHwinfo: números da bateria inteira', () => {
  it('tira os valores de cada trecho e marca o estrangulamento', () => {
    // Monta um CSV com a série sintética (as colunas que o leitor usa) e lê de volta.
    const serie = bateriaSintetica().map((p) => (p.t === 300 ? { ...p, estrangCpu: true } : p));
    const n = (v: number | null) => (v === null ? '' : String(v));
    const linhas = [
      'Date,Time,"Uso total da CPU [%]","CPU (Tctl/Tdie) [°C]","CPU PPT [W]","Estrangulamento térmico (HTC) [Yes/No]","Utilização de GPU [%]","Temperatura GPU [°C]","GPU Hot Spot Temperatura (Max) [°C]","Potência total da placa (TBP) [W]","Temperatura do disco [°C]",',
      ...serie.map((p) => {
        const s = Math.round(p.t);
        const hora = `21:${Math.floor(s / 60)}:${s % 60}.000`;
        return `17.11.2026,${hora},${n(p.cpuUso)},${n(p.tempCpu)},${n(p.pptCpu)},${p.estrangCpu ? 'Sim' : 'Não'},${n(p.gpuUso)},${n(p.tempGpu)},${n(p.hotspot)},${n(p.potGpu)},${n(p.tempDiscoMax)},`;
      }),
    ];
    const r = lerHwinfo(utf8(linhas.join('\n')), 'bateria.csv');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.detalhes.trechos.map((t) => t.teste)).toEqual(['parado', 'cpuz', 'furmark', 'crystaldiskmark']);
    expect(r.valores.tempMaxCpu).toBe(79.9);
    expect(r.valores.pptMaxCpu).toBe(110.1);
    expect(r.valores.tempMaxGpu).toBe(60);
    expect(r.valores.hotspotMaxGpu).toBe(69);
    expect(r.valores.potMaxGpu).toBe(160);
    expect(r.valores.tempMaxDisco).toBe(45);
    expect(r.valores.tempParadoCpu).toBeCloseTo(55.4, 0);
    expect(r.valores.estrangulou).toBe(1);
    expect(r.avisos).toEqual([]);
  });

  it('marcas em Date (hora local) viram segundos desde o início do log', () => {
    const csv = [
      'Date,Time,"Uso total da CPU [%]","Utilização de GPU [%]","Temperatura GPU [°C]",',
      ...[
        ...faixa(0, 40, () => ({})),
        ...faixa(42, 72, () => ({ gpuUso: 99, tempGpu: 50 })),
        ...faixa(74, 120, () => ({})),
        ...faixa(122, 202, () => ({ gpuUso: 99, tempGpu: 60 })),
      ].map((p) => `1.12.2026,20:${Math.floor(p.t / 60)}:${p.t % 60}.0,${p.cpuUso},${p.gpuUso},${p.tempGpu},`),
    ].join('\n');
    const semMarca = lerHwinfo(utf8(csv), 'x.csv');
    const comMarca = lerHwinfo(utf8(csv), 'x.csv', { marcas: { furmark: new Date(2026, 11, 1, 20, 1, 40) } });
    expect(semMarca.ok && semMarca.valores.tempMaxGpu).toBe(60);
    expect(comMarca.ok && comMarca.valores.tempMaxGpu).toBe(50);
  });
});

/* ------------------------------------------------------------------ */
/* Revisão da Parte 1: intervalo do log, limites, marcas e limiares     */
/* ------------------------------------------------------------------ */

/** Pontos de `passo` em `passo` s, de `de` até `ate` (inclusive), com `jitter(i)` somado ao tempo. */
function passos(
  de: number,
  ate: number,
  passo: number,
  p: (t: number) => Partial<PontoSerie>,
  jitter: (i: number) => number = () => 0,
): PontoLido[] {
  const saida: PontoLido[] = [];
  for (let i = 0; de + i * passo <= ate + 1e-9; i++) {
    const t = de + i * passo;
    saida.push(ponto(t + jitter(i), p(t)));
  }
  return saida;
}

const COLUNAS_CSV =
  'Date,Time,"Uso total da CPU [%]","CPU (Tctl/Tdie) [°C]","CPU PPT [W]","Estrangulamento térmico (HTC) [Yes/No]","Utilização de GPU [%]","Temperatura GPU [°C]","GPU Hot Spot Temperatura (Max) [°C]","Potência total da placa (TBP) [W]","Temperatura do disco [°C]",';

/** "D.11.2026,H:M:S.mmm" de `s` segundos depois de 1.11.2026 0:00:00 (sem zero à esquerda, como o HWiNFO). */
function quando(s: number): string {
  const ms = Math.round(s * 1000);
  const dia = 1 + Math.floor(ms / 86_400_000);
  const h = Math.floor(ms / 3_600_000) % 24;
  const m = Math.floor(ms / 60_000) % 60;
  const seg = Math.floor(ms / 1000) % 60;
  return `${dia}.11.2026,${h}:${m}:${seg}.${String(ms % 1000).padStart(3, '0')}`;
}

/** A série como CSV do HWiNFO (as colunas que o leitor usa). */
function csvDe(serie: readonly PontoLido[]): Uint8Array {
  const n = (v: number | null) => (v === null ? '' : String(v));
  return utf8(
    [
      COLUNAS_CSV,
      ...serie.map(
        (p) =>
          `${quando(p.t)},${n(p.cpuUso)},${n(p.tempCpu)},${n(p.pptCpu)},${p.estrangCpu ? 'Sim' : 'Não'},${n(p.gpuUso)},${n(p.tempGpu)},${n(p.hotspot)},${n(p.potGpu)},${n(p.tempDiscoMax)},`,
      ),
    ].join('\n'),
  );
}

function lerSerie(serie: readonly PontoLido[]) {
  const r = lerHwinfo(csvDe(serie), 'x.csv');
  if (!r.ok) throw new Error(r.erro);
  return r;
}

const achar = (serie: readonly PontoLido[], teste: string, marcas = {}) =>
  acharTrechos(serie, marcas).find((t) => t.teste === teste);

describe('acharTrechos: a queda é medida descontando o intervalo do log', () => {
  /** Parado, CPU-Z e FurMark 2, com o log a cada `passo` s. */
  const bateria = (passo: number, jitter?: (i: number) => number) => [
    ...passos(0, 60, passo, () => ({}), jitter),
    ...passos(60 + passo, 120, passo, () => ({ cpuUso: 100, tempCpu: 80 }), jitter),
    ...passos(120 + passo, 180, passo, () => ({}), jitter),
    ...passos(180 + passo, 260, passo, () => ({ gpuUso: 99 }), jitter),
    ...passos(260 + passo, 320, passo, () => ({}), jitter),
  ];

  it.each([1, 2, 4.98, 5, 5.02, 10])('log a cada %s s: parado, CPU-Z e FurMark 2', (passo) => {
    expect(acharTrechos(bateria(passo)).map((t) => t.teste)).toEqual(['parado', 'cpuz', 'furmark']);
  });

  it('log a cada 5 s com ±20 ms de variação', () => {
    const jitter = (i: number) => (i % 2 === 0 ? 0.02 : -0.02);
    expect(acharTrechos(bateria(5, jitter)).map((t) => t.teste)).toEqual(['parado', 'cpuz', 'furmark']);
  });

  it('log a cada 2 s: 2 amostras fora (~4 s) não quebram; 3 amostras (~6 s) quebram', () => {
    const duas = [
      ...faixa(0, 30, () => ({ gpuUso: 99 })),
      ...faixa(32, 34, () => ({ gpuUso: 10 })),
      ...faixa(36, 60, () => ({ gpuUso: 99 })),
    ];
    expect(achar(duas, 'furmark')).toMatchObject({ inicio: 0, fim: 60 });
    const tres = [
      ...faixa(0, 30, () => ({ gpuUso: 99 })),
      ...faixa(32, 36, () => ({ gpuUso: 10 })),
      ...faixa(38, 60, () => ({ gpuUso: 99 })),
    ];
    expect(achar(tres, 'furmark')).toMatchObject({ inicio: 0, fim: 30 });
  });

  it('log a cada 10 s: os números de temperatura saem', () => {
    const r = lerSerie(bateria(10));
    expect(r.valores.tempMaxCpu).toBe(80);
    expect(r.valores.tempParadoCpu).toBe(45);
    expect(r.detalhes.intervaloS).toBe(10);
  });
});

describe('lerHwinfo: os números saem com os limites sem arredondar', () => {
  /** 1º ponto em .000 e os outros em `.ms` (t = 2,04; 4,04 …), CPU-Z de i=20 a 80. */
  function comMilissegundos(ms: number, pico: 'fim' | 'inicio'): PontoLido[] {
    const serie: PontoLido[] = [];
    for (let i = 0; i <= 100; i++) {
      const t = i === 0 ? 0 : i * 2 + ms / 1000;
      const carga = i >= 20 && i <= 80;
      const noPico = (pico === 'fim' && i === 80) || (pico === 'inicio' && i === 20);
      serie.push(ponto(t, { cpuUso: carga ? 100 : 3, tempCpu: carga ? (noPico ? 95 : 70) : 45 }));
    }
    return serie;
  }

  it('pico no último ponto do CPU-Z, com milissegundos que arredondam pra baixo (.040)', () => {
    const r = lerSerie(comMilissegundos(40, 'fim'));
    expect(r.detalhes.trechos.find((t) => t.teste === 'cpuz')).toMatchObject({ inicio: 40, fim: 160 });
    expect(r.valores.tempMaxCpu).toBe(95);
  });

  it('pico no primeiro ponto do CPU-Z, com milissegundos que arredondam pra cima (.060)', () => {
    const r = lerSerie(comMilissegundos(60, 'inicio'));
    expect(r.detalhes.trechos.find((t) => t.teste === 'cpuz')).toMatchObject({ inicio: 40.1 });
    expect(r.valores.tempMaxCpu).toBe(95);
  });

  it('pico do disco no fim do CrystalDiskMark (.040)', () => {
    const serie: PontoLido[] = [
      ...faixa(0, 20, () => ({ cpuUso: 100 })), // CPU-Z
      ...faixa(22, 60, () => ({ cpuUso: 20, tempDiscoMax: 40 })),
      ...faixa(62, 100, (t) => ({ cpuUso: 20, tempDiscoMax: 40 + Math.floor((t - 62) / 8) })), // até 44
      ponto(102, { cpuUso: 20, tempDiscoMax: 45 }),
      ...faixa(104, 140, () => ({ cpuUso: 20, tempDiscoMax: 44 })),
    ].map((p, i) => (i === 0 ? p : { ...p, t: p.t + 0.04 }));
    const r = lerSerie(serie);
    expect(r.detalhes.trechos.find((t) => t.teste === 'crystaldiskmark')?.fim).toBe(102);
    expect(r.valores.tempMaxDisco).toBe(45);
  });
});

describe('lerHwinfo: log grande', () => {
  it('mais de 200 mil pontos parados: lê sem estourar a pilha', () => {
    const linhas = [
      'Date,Time,"Uso total da CPU [%]","Utilização de GPU [%]","CPU (Tctl/Tdie) [°C]","Temperatura do disco [°C]",',
    ];
    for (let i = 0; i < 220_000; i++) linhas.push(`${quando(i)},3.0,1.0,${45 + (i % 3)},40,`);
    const r = lerHwinfo(utf8(linhas.join('\n')), 'grande.csv');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.detalhes.pontos).toBe(220_000);
    expect(r.detalhes.trechos).toEqual([{ teste: 'parado', inicio: 0, fim: 219_999, confianca: 'baixa' }]);
    expect(r.valores.tempParadoCpu).toBe(46);
    expect(r.detalhes.serie.length).toBeLessThanOrEqual(MAX_PONTOS_SERIE);
  }, 30_000);
});

describe('acharTrechos: CPU-Z com marca', () => {
  // Bench de 42 a 56 s e stress de 82 a 682 s.
  const serie = [
    ...faixa(0, 40, () => ({})),
    ...faixa(42, 56, () => ({ cpuUso: 100 })),
    ...faixa(58, 80, () => ({ cpuUso: 10 })),
    ...faixa(82, 682, () => ({ cpuUso: 100 })),
    ...faixa(684, 740, () => ({})),
  ];

  it('sem marca: bench + stress, confiança baixa', () => {
    expect(achar(serie, 'cpuz')).toEqual({ teste: 'cpuz', inicio: 42, fim: 682, confianca: 'baixa' });
  });

  it('marca entre o bench e o stress, no meio do stress ou depois: bench + stress, confiança alta', () => {
    for (const cpuz of [70, 300, 700]) {
      expect(achar(serie, 'cpuz', { cpuz })).toEqual({ teste: 'cpuz', inicio: 42, fim: 682, confianca: 'alta' });
    }
  });

  it('marca antes de tudo: o grupo mais perto, confiança baixa', () => {
    expect(achar(serie, 'cpuz', { cpuz: 5 })).toEqual({ teste: 'cpuz', inicio: 42, fim: 682, confianca: 'baixa' });
  });

  it('duas rodadas do CPU-Z no log: a marca escolhe a dela', () => {
    const duas = [
      ...serie,
      ...faixa(742, 1400, () => ({})),
      ...faixa(1402, 1416, () => ({ cpuUso: 100 })),
      ...faixa(1418, 1440, () => ({})),
      ...faixa(1442, 1700, () => ({ cpuUso: 100 })),
    ];
    expect(achar(duas, 'cpuz', { cpuz: 1000 })).toMatchObject({ inicio: 42, fim: 682, confianca: 'alta' });
    expect(achar(duas, 'cpuz', { cpuz: 1430 })).toMatchObject({ inicio: 1402, fim: 1700, confianca: 'alta' });
  });

  it('o bench só entra se terminou até 10 min antes do stress', () => {
    const longe = [
      ...faixa(0, 40, () => ({})),
      ...faixa(42, 56, () => ({ cpuUso: 100 })),
      ...faixa(58, 700, () => ({ cpuUso: 10 })),
      ...faixa(702, 900, () => ({ cpuUso: 100 })),
    ];
    expect(achar(longe, 'cpuz')).toMatchObject({ inicio: 702, fim: 900 });
  });

  it('FurMark 2: marca no meio do bloco conta como "antes" (confiança alta)', () => {
    const gpu = [
      ...faixa(0, 40, () => ({})),
      ...faixa(42, 72, () => ({ gpuUso: 99 })),
      ...faixa(74, 120, () => ({})),
      ...faixa(122, 202, () => ({ gpuUso: 99 })),
    ];
    expect(achar(gpu, 'furmark', { furmark: 60 })).toEqual({ teste: 'furmark', inicio: 42, fim: 72, confianca: 'alta' });
  });
});

describe('acharTrechos: limiares', () => {
  const calmo = () => faixa(0, 40, () => ({}));

  it('CPU-Z: CPU ≥ 80% e GPU < 30%, por pelo menos 10 s', () => {
    const cpu = (p: Partial<PontoSerie>, ate = 62) => [
      ...calmo(),
      ...faixa(42, ate, () => p),
      ...faixa(ate + 2, ate + 40, () => ({})),
    ];
    expect(achar(cpu({ cpuUso: 80 }), 'cpuz')).toBeDefined();
    expect(achar(cpu({ cpuUso: 79 }), 'cpuz')).toBeUndefined();
    expect(achar(cpu({ cpuUso: 100, gpuUso: 29 }), 'cpuz')).toBeDefined();
    expect(achar(cpu({ cpuUso: 100, gpuUso: 30 }), 'cpuz')).toBeUndefined();
    expect(achar(cpu({ cpuUso: 100 }, 52), 'cpuz')).toBeDefined();
    expect(achar(cpu({ cpuUso: 100 }, 50), 'cpuz')).toBeUndefined();
  });

  it('FurMark 2: GPU ≥ 85% por pelo menos 20 s', () => {
    const gpu = (uso: number, ate = 72) => [
      ...calmo(),
      ...faixa(42, ate, () => ({ gpuUso: uso })),
      ...faixa(ate + 2, ate + 40, () => ({})),
    ];
    expect(achar(gpu(85), 'furmark')).toBeDefined();
    expect(achar(gpu(84), 'furmark')).toBeUndefined();
    expect(achar(gpu(99, 62), 'furmark')).toBeDefined();
    expect(achar(gpu(99, 60), 'furmark')).toBeUndefined();
  });

  it('FurMark 2: sem marca, o mais longo depois do CPU-Z', () => {
    const serie = [
      ...faixa(0, 50, () => ({ gpuUso: 99 })), // 50 s, antes do CPU-Z
      ...faixa(52, 80, () => ({})),
      ...faixa(82, 120, () => ({ cpuUso: 100 })),
      ...faixa(122, 160, () => ({})),
      ...faixa(162, 192, () => ({ gpuUso: 99 })), // 30 s, depois
    ];
    expect(achar(serie, 'furmark')).toMatchObject({ inicio: 162, fim: 192 });
  });

  it('parado: CPU < 15% e GPU < 15%, por pelo menos 30 s', () => {
    expect(achar(faixa(0, 60, () => ({ cpuUso: 14, gpuUso: 14 })), 'parado')).toBeDefined();
    expect(achar(faixa(0, 60, () => ({ cpuUso: 15 })), 'parado')).toBeUndefined();
    expect(achar(faixa(0, 60, () => ({ gpuUso: 15 })), 'parado')).toBeUndefined();
    expect(achar(faixa(0, 30, () => ({})), 'parado')).toBeDefined();
    expect(achar(faixa(0, 28, () => ({})), 'parado')).toBeUndefined();
  });

  it('CrystalDiskMark: CPU < 50%, GPU < 30% e o disco subindo ≥ 3 °C', () => {
    const cdm = (p: Partial<PontoSerie>, subida = 4) => [
      ...faixa(0, 20, () => ({ cpuUso: 100 })), // CPU-Z
      ...faixa(22, 60, () => ({ ...p, tempDiscoMax: 40 })),
      ...faixa(62, 100, () => ({ ...p, tempDiscoMax: 40 + subida })),
    ];
    expect(achar(cdm({ cpuUso: 49 }), 'crystaldiskmark')).toBeDefined();
    expect(achar(cdm({ cpuUso: 50 }), 'crystaldiskmark')).toBeUndefined();
    expect(achar(cdm({ cpuUso: 20, gpuUso: 29 }), 'crystaldiskmark')).toBeDefined();
    expect(achar(cdm({ cpuUso: 20, gpuUso: 30 }), 'crystaldiskmark')).toBeUndefined();
    expect(achar(cdm({ cpuUso: 20 }, 3), 'crystaldiskmark')).toBeDefined();
    expect(achar(cdm({ cpuUso: 20 }, 2.9), 'crystaldiskmark')).toBeUndefined();
  });

  it('CrystalDiskMark: o disco subindo antes do CPU-Z não conta', () => {
    const serie = [
      ...faixa(0, 40, () => ({ cpuUso: 20, tempDiscoMax: 40 })),
      ...faixa(42, 80, () => ({ cpuUso: 20, tempDiscoMax: 45 })),
      ...faixa(82, 120, () => ({ cpuUso: 100, tempDiscoMax: 45 })),
      ...faixa(122, 200, () => ({ cpuUso: 20, tempDiscoMax: 45 })),
    ];
    expect(achar(serie, 'crystaldiskmark')).toBeUndefined();
  });

  it('CrystalDiskMark: a deriva do disco com o PC parado não vira CrystalDiskMark', () => {
    const longo = faixa(0, 600, (t) => ({ tempDiscoMax: 40 + Math.floor(t / 200) }));
    expect(acharTrechos(longo).map((t) => t.teste)).toEqual(['parado']);
    const curto = [
      ...faixa(0, 100, () => ({})),
      ...faixa(102, 200, (t) => ({ tempDiscoMax: 40 + Math.floor((t - 102) / 20) })),
    ];
    expect(acharTrechos(curto).map((t) => t.teste)).toEqual(['parado']);
  });
});

describe('lerHwinfo: estrangulamento, GPUs e relógio', () => {
  const bateria = () => [
    ...faixa(0, 40, () => ({})),
    ...faixa(42, 100, () => ({ cpuUso: 100, tempCpu: 80 })),
    ...faixa(102, 140, () => ({})),
    ...faixa(142, 202, () => ({ gpuUso: 99, tempGpu: 60 })),
    ...faixa(204, 240, () => ({})),
  ];
  const com = (serie: PontoLido[], t: number) => serie.map((p) => (p.t === t ? { ...p, estrangCpu: true } : p));

  it('só conta nos trechos de carga (CPU-Z, FurMark 2 e CrystalDiskMark)', () => {
    expect(lerSerie(bateria()).valores.estrangulou).toBe(0);
    expect(lerSerie(com(bateria(), 20)).valores.estrangulou).toBe(0); // no parado
    expect(lerSerie(com(bateria(), 60)).valores.estrangulou).toBe(1); // no CPU-Z
    expect(lerSerie(com(bateria(), 180)).valores.estrangulou).toBe(1); // no FurMark 2
  });

  it('sem nenhum trecho de carga: ausente (não dá pra dizer que não estrangulou)', () => {
    const r = lerSerie(faixa(0, 100, () => ({ cpuUso: 60, tempCpu: 95, estrangCpu: true })));
    expect(r.detalhes.trechos).toEqual([]);
    expect(r.valores).not.toHaveProperty('estrangulou');
  });

  it('só a coluna PROCHOT dizendo "sim" já conta', () => {
    const csv = new TextDecoder()
      .decode(csvDe(bateria()))
      .split('\n')
      .map((linha, i) => {
        if (i === 0) {
          return linha.replace(
            '"Estrangulamento térmico (HTC) [Yes/No]"',
            '"Estrangulamento térmico (HTC) [Yes/No]","Estrangulamento térmico (PROCHOT CPU) [Yes/No]"',
          );
        }
        const campos = linha.split(',');
        const s = i - 1;
        campos.splice(6, 0, s >= 25 && s <= 35 ? 'Sim' : 'Não');
        return campos.join(',');
      })
      .join('\n');
    const r = lerHwinfo(utf8(csv), 'x.csv');
    expect(r.ok && r.detalhes.colunas.estrangCpu).toBe('Estrangulamento térmico (HTC) [Yes/No]');
    expect(r.ok && r.valores.estrangulou).toBe(1);
  });

  it('iGPU e dGPU: uso, temperatura e potência só da dedicada', () => {
    const cab =
      'Date,Time,"Uso total da CPU [%]","Utilização de GPU [%]","Temperatura GPU [°C]","Potência total da placa (TBP) [W]","Utilização de GPU [%]","Temperatura GPU [°C]","Potência total da placa (TBP) [W]",';
    const linhas = [
      cab,
      ...faixa(0, 100, (t) => ({ gpuUso: t > 40 ? 99 : 1 })).map(
        (p) => `${quando(p.t)},3,5,70,200,${p.gpuUso},${p.gpuUso === 99 ? 65 : 38},${p.gpuUso === 99 ? 160 : 15},`,
      ),
      cab,
      ',,"CPU [#0]: AMD","iGPU [#0]: AMD Radeon(TM) Graphics","iGPU [#0]: AMD Radeon(TM) Graphics","iGPU [#0]: AMD Radeon(TM) Graphics","dGPU [#1]: AMD Radeon RX 9060 XT","dGPU [#1]: AMD Radeon RX 9060 XT","dGPU [#1]: AMD Radeon RX 9060 XT",',
    ];
    const r = lerHwinfo(utf8(linhas.join('\n')), 'x.csv');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.detalhes.trechos.find((t) => t.teste === 'furmark')).toMatchObject({ inicio: 42, fim: 100 });
    expect(r.valores).toMatchObject({ tempMaxGpu: 65, potMaxGpu: 160, tempParadoGpu: 38 });
  });

  it('relógio voltando: a linha fica de fora', () => {
    const linhas = [
      'Date,Time,"Uso total da CPU [%]","Utilização de GPU [%]",',
      '1.11.2026,10:00:0.000,3,1,',
      '1.11.2026,10:00:2.000,3,1,',
      '1.11.2026,9:59:58.000,3,1,',
      '1.11.2026,10:00:4.000,3,1,',
    ];
    const r = lerHwinfo(utf8(linhas.join('\n')), 'x.csv');
    expect(r.ok && r.detalhes.pontos).toBe(3);
    expect(r.ok && r.detalhes.serie.map((p) => p.t)).toEqual([0, 2, 4]);
  });

  it('apelidos en-US: a temperatura e o uso da GPU também', () => {
    const csv = [
      'Date,Time,"Total CPU Usage [%]","CPU (Tctl/Tdie) [°C]","GPU Temperature [°C]","GPU Utilization [%]",',
      ...Array.from({ length: 20 }, (_, i) => `1.2.2026,10:00:${i * 2}.0,5.0,45.0,38.0,1.0,`),
    ].join('\n');
    const r = lerHwinfo(utf8(csv), 'en.csv');
    expect(r.ok && r.detalhes.colunas.tempGpu).toBe('GPU Temperature [°C]');
    expect(r.ok && r.detalhes.colunas.gpuUso).toBe('GPU Utilization [%]');
    expect(r.ok && r.valores.tempParadoGpu).toBe(38);
  });
});

describe('lerHwinfo com os trechos conferidos à mão (v0.8.0, Parte 2)', () => {
  it('os números saem dos trechos dados, com a confiança alta', () => {
    const achado = ler('hwinfo-cpuz.csv');
    const cpuz = achado.detalhes.trechos.find((t) => t.teste === 'cpuz');
    expect(cpuz).toBeDefined();
    // Um trecho de 10 s no começo do log (o PC ainda parado): o pico da CPU cai.
    const r = lerHwinfo(fixture('hwinfo-cpuz.csv'), 'hwinfo-cpuz.csv', {
      trechos: [{ teste: 'cpuz', inicio: 0, fim: 10, confianca: 'baixa' }],
    });
    if (!r.ok) throw new Error(r.erro);
    expect(r.detalhes.trechos).toEqual([{ teste: 'cpuz', inicio: 0, fim: 10, confianca: 'alta' }]);
    expect(r.valores.tempMaxCpu).toBeDefined();
    expect(r.valores.tempMaxCpu as number).toBeLessThan(achado.valores.tempMaxCpu as number);
    // Sem o trecho parado dado, a temperatura parada fica de fora (com aviso).
    expect(r.valores.tempParadoCpu).toBeUndefined();
  });

  it('trecho invertido ou fora do log fica de fora; repetido, o último vence', () => {
    const r = lerHwinfo(fixture('hwinfo-cpuz.csv'), 'x.csv', {
      trechos: [
        { teste: 'furmark', inicio: 50, fim: 20, confianca: 'alta' },
        { teste: 'cpuz', inicio: 0, fim: 5, confianca: 'alta' },
        { teste: 'cpuz', inicio: 20, fim: 99999, confianca: 'baixa' },
      ],
    });
    if (!r.ok) throw new Error(r.erro);
    expect(r.detalhes.trechos.map((t) => t.teste)).toEqual(['cpuz']);
    expect(r.detalhes.trechos[0]?.inicio).toBe(20);
    expect(r.detalhes.trechos[0]?.fim).toBe(r.detalhes.duracaoS);
  });
});

/* ------------------------------------------------------------------ */
/* v0.12.0: bateria Blender                                            */
/* ------------------------------------------------------------------ */

describe('bateria Blender: os trechos do render (v0.12.0)', () => {
  /** O nome de cada trecho da Clássica na Blender (o render no lugar do CPU-Z e do FurMark 2). */
  const NA_BLENDER: Readonly<Record<string, TrechoBateria['teste']>> = { cpuz: 'blender-cpu', furmark: 'blender-gpu' };
  const comoBlender = (ts: readonly TrechoBateria[]) => ts.map((t) => ({ ...t, teste: NA_BLENDER[t.teste] ?? t.teste }));

  it('os trechos de carga de cada bateria', () => {
    expect(TRECHOS_DE_CARGA).toEqual({
      classica: { cpu: 'cpuz', gpu: 'furmark' },
      blender: { cpu: 'blender-cpu', gpu: 'blender-gpu' },
    });
  });

  it('acharTrechos na Blender: as mesmas regras do CPU-Z e do FurMark 2, com os nomes do Blender', () => {
    const serie = bateriaSintetica();
    const blender = acharTrechos(serie, {}, 'blender');
    expect(blender.map((t) => t.teste)).toEqual(['parado', 'blender-cpu', 'blender-gpu', 'crystaldiskmark']);
    expect(blender).toEqual(comoBlender(acharTrechos(serie)));
    // A Clássica (o padrão) continua com os nomes de sempre.
    expect(acharTrechos(serie, {}, 'classica')).toEqual(acharTrechos(serie));
  });

  it('acharTrechos na Blender: as marcas do Blender desempatam; as da Clássica não contam', () => {
    const gpu = [
      ...faixa(0, 40, () => ({})),
      ...faixa(42, 72, () => ({ gpuUso: 99 })), // 30 s
      ...faixa(74, 120, () => ({})),
      ...faixa(122, 202, () => ({ gpuUso: 99 })), // 80 s (o mais longo)
      ...faixa(204, 240, () => ({})),
    ];
    const naGpu = (marcas: MarcasTrechos) => acharTrechos(gpu, marcas, 'blender').find((t) => t.teste === 'blender-gpu');
    expect(naGpu({})).toMatchObject({ inicio: 122, confianca: 'baixa' });
    expect(naGpu({ 'blender-gpu': 100 })).toEqual({ teste: 'blender-gpu', inicio: 42, fim: 72, confianca: 'alta' });
    expect(naGpu({ furmark: 100 })).toMatchObject({ inicio: 122, confianca: 'baixa' });

    // CPU: bench de 42 a 56 s e o bloco longo de 82 a 682 s, como no CPU-Z.
    const cpu = [
      ...faixa(0, 40, () => ({})),
      ...faixa(42, 56, () => ({ cpuUso: 100 })),
      ...faixa(58, 80, () => ({ cpuUso: 10 })),
      ...faixa(82, 682, () => ({ cpuUso: 100 })),
      ...faixa(684, 740, () => ({})),
    ];
    const naCpu = (marcas: MarcasTrechos) => acharTrechos(cpu, marcas, 'blender').find((t) => t.teste === 'blender-cpu');
    expect(naCpu({ 'blender-cpu': 300 })).toEqual({ teste: 'blender-cpu', inicio: 42, fim: 682, confianca: 'alta' });
    expect(naCpu({ cpuz: 300 })).toEqual({ teste: 'blender-cpu', inicio: 42, fim: 682, confianca: 'baixa' });
  });

  it('lerHwinfo na Blender: os números da CPU e da GPU saem do render, como do CPU-Z e do FurMark 2', () => {
    const csv = csvDe(bateriaSintetica());
    const classica = lerHwinfo(csv, 'x.csv');
    const blender = lerHwinfo(csv, 'x.csv', { bateria: 'blender' });
    if (!classica.ok || !blender.ok) throw new Error('o log sintético não foi lido');
    expect(blender.detalhes.trechos.map((t) => t.teste)).toEqual(['parado', 'blender-cpu', 'blender-gpu', 'crystaldiskmark']);
    expect(blender.detalhes.trechos).toEqual(comoBlender(classica.detalhes.trechos));
    expect(blender.valores).toMatchObject({
      tempMaxCpu: 79.9,
      pptMaxCpu: 110.1,
      tempMaxGpu: 60,
      hotspotMaxGpu: 69,
      potMaxGpu: 160,
      tempMaxDisco: 45,
    });
    expect(blender.valores).toEqual(classica.valores);
    expect(blender.avisos).toEqual([]);
  });

  it('lerHwinfo na Blender sem o render na GPU: o aviso fala do Blender, nunca do CPU-Z nem do FurMark 2', () => {
    const serie = [
      ...faixa(0, 40, () => ({})),
      ...faixa(42, 100, () => ({ cpuUso: 100, tempCpu: 80, pptCpu: 95 })),
      ...faixa(102, 140, () => ({})),
    ];
    const r = lerHwinfo(csvDe(serie), 'x.csv', { bateria: 'blender' });
    if (!r.ok) throw new Error(r.erro);
    expect(r.detalhes.trechos.map((t) => t.teste)).toEqual(['parado', 'blender-cpu']);
    expect(r.valores).toMatchObject({ tempMaxCpu: 80, pptMaxCpu: 95 });
    expect(r.valores).not.toHaveProperty('tempMaxGpu');
    expect(r.avisos).toContain(
      'Não achei o trecho do Blender na placa de vídeo no log (GPU acima de 85% por pelo menos 20 s): os números dele ficam de fora.',
    );
    expect(r.avisos.join(' ')).not.toMatch(/CPU-Z|FurMark/);
    // Sem o render na CPU também: o aviso do processador.
    const parado = lerHwinfo(csvDe(faixa(0, 60, () => ({}))), 'x.csv', { bateria: 'blender' });
    expect(parado.ok && parado.avisos).toContain(
      'Não achei o trecho do Blender no processador no log (CPU acima de 80% com a GPU quieta): os números dele ficam de fora.',
    );
  });

  it('trechos conferidos do Blender (os do trechosDaBateriaBlender): os números saem deles, mesmo sem a opção', () => {
    const achado = ler('hwinfo-cpuz.csv');
    const trecho = (teste: TrechoBateria['teste']): TrechoBateria[] => [{ teste, inicio: 0, fim: 10, confianca: 'alta' }];
    const r = lerHwinfo(fixture('hwinfo-cpuz.csv'), 'x.csv', { trechos: trecho('blender-cpu') });
    const comoCpuz = lerHwinfo(fixture('hwinfo-cpuz.csv'), 'x.csv', { trechos: trecho('cpuz') });
    if (!r.ok || !comoCpuz.ok) throw new Error('o log do CPU-Z não foi lido');
    expect(r.detalhes.trechos).toEqual(trecho('blender-cpu'));
    // O pico da CPU cai (10 s do começo do log, o PC ainda parado), igual ao do mesmo trecho como CPU-Z.
    expect(r.valores.tempMaxCpu as number).toBeLessThan(achado.valores.tempMaxCpu as number);
    expect(r.valores).toEqual(comoCpuz.valores);
    expect(r.avisos.some((a) => a.includes('trecho do Blender na placa de vídeo'))).toBe(true);
    expect(r.avisos.join(' ')).not.toMatch(/CPU-Z|FurMark/);
  });

  it('na Blender, um trecho com o nome da Clássica não dá os números da CPU', () => {
    const r = lerHwinfo(fixture('hwinfo-cpuz.csv'), 'x.csv', {
      bateria: 'blender',
      trechos: [{ teste: 'cpuz', inicio: 0, fim: 330, confianca: 'alta' }],
    });
    if (!r.ok) throw new Error(r.erro);
    expect(r.valores).not.toHaveProperty('tempMaxCpu');
    expect(r.valores).not.toHaveProperty('estrangulou');
    expect(r.avisos.some((a) => a.includes('trecho do Blender no processador'))).toBe(true);
  });
});
