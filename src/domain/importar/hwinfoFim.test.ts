import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { lerHwinfo } from './hwinfo';
import { BYTES_CABECA_HWINFO, csvDoFimDoHwinfo, LINHAS_DO_FIM, ultimaLeituraHwinfo } from './hwinfoFim';

function fixture(nome: string): Uint8Array {
  return new Uint8Array(fs.readFileSync(path.join(import.meta.dirname, 'fixtures', nome)));
}

/** O que o app lê do disco: o começo (até 64 KB) e o fim a partir de `inicio`. */
function pedacos(bytes: Uint8Array, inicio: number) {
  return { cabeca: bytes.subarray(0, Math.min(bytes.length, BYTES_CABECA_HWINFO)), fim: bytes.subarray(inicio), inicio };
}

/** A última linha lida pelo leitor de sempre, com o arquivo inteiro. */
function ultimaDoArquivoInteiro(bytes: Uint8Array) {
  const lido = lerHwinfo(bytes, 'log');
  if (!lido.ok) throw new Error(lido.erro);
  const u = lido.detalhes.serie[lido.detalhes.serie.length - 1];
  return { tempGpu: u?.tempGpu ?? null, hotspot: u?.hotspot ?? null };
}

/** Um log sintético com a temperatura da GPU e o hotspot (o HWiNFO em português). */
function logSintetico(linhas: [number, number][], separador = '\r\n'): string {
  const cabecalho = 'Date,Time,"Temperatura GPU [°C]","GPU Hot Spot Temperatura (Max) [°C]","Utilização de GPU [%]",';
  const corpo = linhas.map(([gpu, hot], i) => `19.12.2026,23:00:${String(i).padStart(2, '0')}.500,${gpu.toFixed(1)},${hot.toFixed(1)},99.0,`);
  return [cabecalho, ...corpo].join(separador) + separador;
}

describe('v1.5.0: a última temperatura pelo cabeçalho e pelo fim do log do HWiNFO', () => {
  it('cortando o fim no meio de uma linha: a mesma última leitura do arquivo inteiro (log real do CPU-Z)', () => {
    const bytes = fixture('hwinfo-cpuz.csv');
    const inteiro = ultimaDoArquivoInteiro(bytes);
    expect(inteiro.tempGpu).not.toBeNull();
    // O rodapé (cabeçalho repetido e grupos, ~2 KB aqui) fica no fim de um log parado: o corte pega linhas antes dele.
    for (const corte of [bytes.length - 2600, bytes.length - 5000, Math.floor(bytes.length / 2) + 7]) {
      const { cabeca, fim, inicio } = pedacos(bytes, corte);
      expect(ultimaLeituraHwinfo(cabeca, fim, inicio)).toMatchObject(inteiro);
    }
  });

  it('arquivo pequeno (o fim é o arquivo todo, com o cabeçalho e o rodapé de grupos)', () => {
    for (const nome of ['hwinfo-1min.csv', 'hwinfo-parado.csv']) {
      const bytes = fixture(nome);
      const { cabeca, fim } = pedacos(bytes, 0);
      expect(ultimaLeituraHwinfo(cabeca, fim, 0)).toMatchObject(ultimaDoArquivoInteiro(bytes));
    }
  });

  it('o CSV pequeno: o cabeçalho e no máximo as últimas linhas inteiras (a cortada do começo sai)', () => {
    const texto = logSintetico(Array.from({ length: 60 }, (_, i) => [50 + i * 0.5, 60 + i * 0.5] as [number, number]));
    const bytes = new TextEncoder().encode(texto);
    const corte = 300;
    const csv = csvDoFimDoHwinfo(bytes.subarray(0, 200), bytes.subarray(corte), corte);
    const linhas = csv?.split('\n') ?? [];
    expect(linhas[0]).toMatch(/^Date,Time,/);
    expect(linhas.length).toBe(1 + LINHAS_DO_FIM);
    expect(linhas.slice(1).every((l) => /^19\.12\.2026,/.test(l))).toBe(true);
  });

  it('a última linha pela metade (o HWiNFO gravando): vale a anterior inteira', () => {
    const texto = logSintetico([
      [60, 70],
      [61, 72],
      [62, 74],
    ]);
    const cortado = `${texto}19.12.2026,23:00:03.500,99`;
    const bytes = new TextEncoder().encode(`\uFEFF${cortado}`);
    expect(ultimaLeituraHwinfo(bytes, bytes.subarray(40), 40)).toEqual({ tempGpu: 62, hotspot: 74, dataHora: '19.12.2026 23:00:02.500' });
  });

  it('UTF-16 (BOM FF FE), com o fim começando num byte ímpar', () => {
    const texto = `\uFEFF${logSintetico([
      [70, 80],
      [71.5, 83.5],
    ])}`;
    const bytes = new Uint8Array(texto.length * 2);
    for (let i = 0; i < texto.length; i++) {
      bytes[i * 2] = texto.charCodeAt(i) & 0xff;
      bytes[i * 2 + 1] = texto.charCodeAt(i) >> 8;
    }
    expect(ultimaLeituraHwinfo(bytes, bytes.subarray(31), 31)).toMatchObject({ tempGpu: 71.5, hotspot: 83.5 });
  });

  it('sem as colunas de temperatura da GPU: a leitura vem com null (não tem como vigiar)', () => {
    const texto = 'Date,Time,"Uso total da CPU [%]",\r\n19.12.2026,23:00:00.000,12.5,\r\n';
    const bytes = new TextEncoder().encode(texto);
    expect(ultimaLeituraHwinfo(bytes, bytes, 0)).toMatchObject({ tempGpu: null, hotspot: null });
  });

  it('iGPU e dGPU no cabeçalho, log ainda gravando (sem a linha de grupos): vale a maior, nunca a primeira coluna', () => {
    // A integrada vem antes (como num Ryzen com a iGPU ligada); a dedicada roda o FurMark a 95 °C.
    const cabecalho = 'Date,Time,"Temperatura GPU [°C]","Utilização de GPU [%]","Temperatura GPU [°C]","GPU Hot Spot Temperatura (Max) [°C]",';
    const linhas = [48, 49, 48].map((igpu, i) => `19.12.2026,23:00:0${i}.500,${igpu}.0,3.0,${93 + i}.0,${98 + i}.0,`);
    const bytes = new TextEncoder().encode([cabecalho, ...linhas].join('\r\n') + '\r\n');
    expect(ultimaLeituraHwinfo(bytes, bytes, 0)).toMatchObject({ tempGpu: 95, hotspot: 100 });
    // Sem a coluna do hotspot: a temperatura da GPU ainda é a da dedicada (a parada dos 90 °C vale).
    const semHotspot = new TextEncoder().encode(
      [
        'Date,Time,"Temperatura GPU [°C]","Temperatura GPU [°C]",',
        '19.12.2026,23:00:00.500,48.0,95.0,',
        '19.12.2026,23:00:01.500,48.0,95.0,',
      ].join('\r\n') + '\r\n',
    );
    expect(ultimaLeituraHwinfo(semHotspot, semHotspot, 0)).toMatchObject({ tempGpu: 95, hotspot: null });
  });

  it('o relógio do PC voltou no meio do log: vale a última linha do arquivo (a mais nova), não a última de antes do acerto', () => {
    const cabecalho = 'Date,Time,"Temperatura GPU [°C]","GPU Hot Spot Temperatura (Max) [°C]",';
    // 10 linhas às 23:00, o relógio volta 1 h, e 5 linhas novas (mais quentes) às 22:00.
    const antes = Array.from({ length: 10 }, (_, i) => `19.12.2026,23:00:${String(i * 2).padStart(2, '0')}.000,69.0,79.0,`);
    const depois = Array.from({ length: 5 }, (_, i) => `19.12.2026,22:00:${String(i * 2).padStart(2, '0')}.000,${88 + i}.0,${100 + i}.0,`);
    const bytes = new TextEncoder().encode([cabecalho, ...antes, ...depois].join('\r\n') + '\r\n');
    expect(ultimaLeituraHwinfo(bytes, bytes, 0)).toEqual({ tempGpu: 92, hotspot: 104, dataHora: '19.12.2026 22:00:08.000' });
  });

  it('0 °C ou menos (o sensor sem leitura): conta como sem temperatura', () => {
    for (const valor of ['0.0', '0', '-1.0', '-128']) {
      const bytes = new TextEncoder().encode(`Date,Time,"Temperatura GPU [°C]",\r\n19.12.2026,23:00:00.000,${valor},\r\n`);
      expect(ultimaLeituraHwinfo(bytes, bytes, 0)).toMatchObject({ tempGpu: null, hotspot: null });
    }
    // Com a coluna da dedicada ao lado de uma zerada: vale a da dedicada.
    const duas = new TextEncoder().encode('Date,Time,"Temperatura GPU [°C]","Temperatura GPU [°C]",\r\n19.12.2026,23:00:00.000,0.0,91.0,\r\n');
    expect(ultimaLeituraHwinfo(duas, duas, 0)).toMatchObject({ tempGpu: 91 });
  });

  it('só o rodapé no pedaço do fim (log parado, sem linha de medição): null', () => {
    const bytes = fixture('hwinfo-cpuz.csv');
    const { cabeca, fim, inicio } = pedacos(bytes, bytes.length - 1500);
    expect(ultimaLeituraHwinfo(cabeca, fim, inicio)).toBeNull();
  });

  it('não é log do HWiNFO, ou só o cabeçalho: null', () => {
    const scores = fixture('furmark-_scores.csv');
    expect(ultimaLeituraHwinfo(scores, scores, 0)).toBeNull();
    const soCabecalho = new TextEncoder().encode('Date,Time,"Temperatura GPU [°C]",\r\n');
    expect(ultimaLeituraHwinfo(soCabecalho, soCabecalho, 0)).toBeNull();
    expect(ultimaLeituraHwinfo(new Uint8Array(), new Uint8Array(), 0)).toBeNull();
  });
});
