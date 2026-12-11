import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodificar } from './comum';
import { AVISO_FORA_DO_PADRAO_CDM, lerCrystalDiskMark } from './crystaldiskmark';
import { AVISO_EXECUCOES_DIFERENTES, AVISO_OUTRO_PC, AVISO_SEM_FRAMES, lerCyberpunk, mesmoNomeDePeca } from './cyberpunk';
import { AVISO_FORA_DO_PADRAO_FURMARK, lerFurmark } from './furmark';
import { lerHwinfo } from './hwinfo';
import { reconhecer } from './reconhecer';

/** Fixtures reais (ver `fixtures/`): FurMark 2, CrystalDiskMark e o benchmark do Cyberpunk 2077. */
function fixture(nome: string): Uint8Array {
  return new Uint8Array(fs.readFileSync(path.join(import.meta.dirname, 'fixtures', nome)));
}

const utf8 = (t: string) => new TextEncoder().encode(t);
const texto = (b: Uint8Array) => new TextDecoder('utf-8').decode(b);

/** Texto → UTF-16 LE com BOM. */
function utf16le(t: string): Uint8Array {
  const saida = new Uint8Array(2 + t.length * 2);
  saida[0] = 0xff;
  saida[1] = 0xfe;
  for (let i = 0; i < t.length; i++) {
    const c = t.charCodeAt(i);
    saida[2 + i * 2] = c & 0xff;
    saida[3 + i * 2] = c >> 8;
  }
  return saida;
}

describe('decodificar', () => {
  it('BOM UTF-8, UTF-16 e windows-1252 sem BOM', () => {
    expect(decodificar(Uint8Array.from([0xef, 0xbb, 0xbf, 0x61]))).toEqual({ ok: true, texto: 'a' });
    expect(decodificar(utf16le('Temperatura °C'))).toEqual({ ok: true, texto: 'Temperatura °C' });
    // "Utilização" em windows-1252: ç = E7, ã = E3 (byte inválido em UTF-8).
    expect(decodificar(Uint8Array.from([0x55, 0x74, 0x69, 0x6c, 0x69, 0x7a, 0x61, 0xe7, 0xe3, 0x6f]))).toEqual({
      ok: true,
      texto: 'Utilização',
    });
    expect(decodificar(new Uint8Array())).toEqual({ ok: false, erro: 'O arquivo está vazio.' });
  });
});

describe('lerFurmark', () => {
  it('a última linha do histórico (a mais recente), com os números e os detalhes', () => {
    const r = lerFurmark(fixture('furmark-_scores.csv'), 'furmark-_scores.csv');
    expect(r).toEqual({
      ok: true,
      valores: { pontos: 10731, fpsMedio: 179, fpsMin: 173, tempMaxGpu: 53 },
      avisos: [],
      detalhes: {
        demo: 'furmark-gl',
        api: 'OpenGL 3.2.0 Core Profile Context 26.10.1.261008',
        resolucao: '1920×1080',
        duracaoS: 60,
        gpu: 'AMD Radeon RX 9060 XT',
        data: '2026-11-14T14:36:36',
      },
    });
  });

  it('avisa quando a linha é de antes do início da rodada', () => {
    const r = lerFurmark(fixture('furmark-_scores.csv'), 'x.csv', { inicioRodada: new Date(2026, 10, 26, 20, 0, 0) });
    expect(r.ok && r.avisos).toEqual([
      'O teste mais recente do arquivo é de 14/11/2026 às 14:36, antes do início desta rodada: confira se o FurMark 2 rodou de novo.',
    ]);
    const depois = lerFurmark(fixture('furmark-_scores.csv'), 'x.csv', { inicioRodada: new Date(2026, 10, 14, 14, 0, 0) });
    expect(depois.ok && depois.avisos).toEqual([]);
  });

  it('fora do padrão da bateria (3440×1440): aviso', () => {
    const linhas = texto(fixture('furmark-_scores.csv')).split('\r\n');
    // Só o cabeçalho e as duas primeiras linhas (NVIDIA, 3440×1440).
    const r = lerFurmark(utf8(linhas.slice(0, 3).join('\r\n')), 'x.csv');
    expect(r.ok && r.avisos).toEqual([AVISO_FORA_DO_PADRAO_FURMARK]);
    expect(r.ok && r.detalhes.resolucao).toBe('3440×1440');
  });

  it('cortado no meio: vale a linha anterior; vazio e cabeçalho de outro programa: erro', () => {
    const t = texto(fixture('furmark-_scores.csv'));
    const r = lerFurmark(utf8(t.slice(0, t.length - 60)), 'x.csv');
    expect(r.ok && r.valores.pontos).toBe(10766);
    expect(r.ok && r.avisos).toContain('A última linha do arquivo estava cortada: vale o teste anterior a ela.');
    expect(lerFurmark(new Uint8Array(), 'x.csv').ok).toBe(false);
    expect(lerFurmark(fixture('hwinfo-1min.csv'), 'x.csv').ok).toBe(false);
    expect(lerFurmark(utf8(t.split('\r\n')[0] ?? ''), 'x.csv')).toEqual({
      ok: false,
      erro: 'O _scores.csv do FurMark 2 não tem nenhum teste completo.',
    });
  });
});

describe('lerCrystalDiskMark', () => {
  it('os 4 números que o app usa e os 8 resultados nos detalhes', () => {
    const r = lerCrystalDiskMark(fixture('CrystalDiskMark_20261126032219.txt'), 'cdm.txt');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valores).toEqual({ leituraSeq: 5388.055, escritaSeq: 1154.569, leitura4k: 48.633, escrita4k: 158.232 });
    expect(r.avisos).toEqual([]);
    expect(r.detalhes.resultados).toHaveLength(8);
    expect(r.detalhes).toMatchObject({
      perfil: 'Default',
      tamanho: '1 GiB',
      passadas: 3,
      unidade: 'C:',
      data: '2026-11-26T03:22:27',
      versao: '9.0.3',
    });
  });

  it('UTF-16 com BOM e LF lê igual', () => {
    const t = texto(fixture('CrystalDiskMark_20261126032219.txt')).replaceAll('\r\n', '\n');
    const r = lerCrystalDiskMark(utf16le(t), 'cdm.txt');
    const original = lerCrystalDiskMark(fixture('CrystalDiskMark_20261126032219.txt'), 'cdm.txt');
    expect(r).toEqual(original);
  });

  it('fora do padrão (outro tamanho ou passadas): aviso; cortado: aviso do que faltou', () => {
    const t = texto(fixture('CrystalDiskMark_20261126032219.txt'));
    const r = lerCrystalDiskMark(utf8(t.replace('Test: 1 GiB (x3)', 'Test: 8 GiB (x5)')), 'cdm.txt');
    expect(r.ok && r.avisos).toEqual([AVISO_FORA_DO_PADRAO_CDM]);
    // Cortado depois da leitura: sem a escrita (nem o "Test:").
    const cortado = lerCrystalDiskMark(utf8(t.slice(0, t.indexOf('[Write]'))), 'cdm.txt');
    expect(cortado.ok).toBe(true);
    if (!cortado.ok) return;
    expect(cortado.valores).toEqual({ leituraSeq: 5388.055, leitura4k: 48.633 });
    expect(cortado.avisos[0]).toMatch(/^Faltou no arquivo: escrita sequencial/);
  });

  it('vazio, cabeçalho de outro programa, ou sem nenhum resultado: erro', () => {
    expect(lerCrystalDiskMark(new Uint8Array(), 'x.txt').ok).toBe(false);
    expect(lerCrystalDiskMark(fixture('furmark-_scores.csv'), 'x.txt').ok).toBe(false);
    const t = texto(fixture('CrystalDiskMark_20261126032219.txt'));
    expect(lerCrystalDiskMark(utf8(t.slice(0, t.indexOf('  SEQ'))), 'x.txt').ok).toBe(false);
  });

  it('vírgula decimal nos MB/s também lê', () => {
    const t = texto(fixture('CrystalDiskMark_20261126032219.txt')).replace('5388.055 MB/s', '5388,055 MB/s');
    const r = lerCrystalDiskMark(utf8(t), 'cdm.txt');
    expect(r.ok && r.valores.leituraSeq).toBe(5388.055);
  });
});

describe('lerCyberpunk', () => {
  const summary = { bytes: fixture('cyberpunk/summary.json'), nome: 'summary.json' };
  const frames = { bytes: fixture('cyberpunk/frames.csv'), nome: 'frames.csv' };

  it('os dois arquivos: média 44,32; 1% low 35,50; 0,1% low 33,96; pior quadro 33,61', () => {
    const r = lerCyberpunk([summary, frames], { cpu: 'Ryzen 7 5700X', gpu: 'RX 9060 XT 16 GB' });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.valores.fpsMedio).toBeCloseTo(44.32, 2);
    expect(r.valores.low1).toBeCloseTo(35.5, 2);
    expect(r.valores.low01).toBeCloseTo(33.96, 2);
    expect(r.valores.minimo).toBeCloseTo(33.61, 2);
    expect(Math.abs((r.valores.fpsMedio ?? 0) - 44.32)).toBeLessThanOrEqual(0.01);
    expect(Math.abs((r.valores.low1 ?? 0) - 35.5)).toBeLessThanOrEqual(0.01);
    expect(Math.abs((r.valores.low01 ?? 0) - 33.96)).toBeLessThanOrEqual(0.01);
    expect(Math.abs((r.valores.minimo ?? 0) - 33.61)).toBeLessThanOrEqual(0.01);
    expect(r.avisos).toEqual([]);
    expect(r.detalhes).toMatchObject({
      versaoJogo: '2.5',
      cpu: 'AMD Ryzen 7 5700X 8-Core Processor',
      gpu: 'AMD Radeon RX 9060 XT',
      preset: 'Custom',
      rayTracing: true,
      resolucao: '1920×1080',
      quadros: 2847,
    });
  });

  it('ray tracing do summary.json (v0.11.0): o que o arquivo diz; sem o summary ou sem o campo, null', () => {
    const json = JSON.parse(texto(summary.bytes)) as { Data: Record<string, unknown> };
    const comDados = (dados: Record<string, unknown>) => ({
      bytes: utf8(JSON.stringify({ ...json, Data: dados })),
      nome: 'summary.json',
    });
    const alto = lerCyberpunk([comDados({ ...json.Data, presetName: 'High', rayTracingEnabled: false }), frames]);
    expect(alto.ok && alto.detalhes).toMatchObject({ preset: 'High', rayTracing: false });
    const semCampo = { ...json.Data };
    delete semCampo.rayTracingEnabled;
    const antigo = lerCyberpunk([comDados(semCampo), frames]);
    expect(antigo.ok && antigo.detalhes.rayTracing).toBeNull();
    // Texto no lugar do booleano não vale.
    const comTexto = lerCyberpunk([comDados({ ...json.Data, rayTracingEnabled: 'true' }), frames]);
    expect(comTexto.ok && comTexto.detalhes.rayTracing).toBeNull();
    const soFrames = lerCyberpunk([frames]);
    expect(soFrames.ok && soFrames.detalhes).toMatchObject({ preset: null, rayTracing: null });
  });

  it('só o summary: o FPS médio e o aviso do frames.csv', () => {
    const r = lerCyberpunk([summary]);
    expect(r.ok && r.valores).toEqual({ fpsMedio: 44.32 });
    expect(r.ok && r.avisos).toEqual([AVISO_SEM_FRAMES]);
  });

  it('só o frames.csv: calcula tudo, inclusive o FPS médio (da ordem dos arquivos não depende)', () => {
    const r = lerCyberpunk([frames]);
    expect(r.ok && r.valores).toEqual({ fpsMedio: 44.32, low1: 35.5, low01: 33.96, minimo: 33.61 });
    expect(lerCyberpunk([frames, summary])).toEqual(lerCyberpunk([summary, frames]));
  });

  it('arquivo de outro PC: aviso', () => {
    const r = lerCyberpunk([summary, frames], { cpu: 'Core i5-12400F', gpu: 'RTX 4060' });
    expect(r.ok && r.avisos[0]?.startsWith(AVISO_OUTRO_PC)).toBe(true);
    expect(mesmoNomeDePeca('RX 9060 XT 16 GB', 'AMD Radeon RX 9060 XT')).toBe(true);
    expect(mesmoNomeDePeca('Ryzen 7 5700X', 'AMD Ryzen 7 5700X 8-Core Processor')).toBe(true);
    expect(mesmoNomeDePeca('RTX 4060', 'NVIDIA GeForce RTX 4070')).toBe(false);
  });

  it('vazio, cortado, ou de outro programa: erro (frames cortado no meio lê o que tem)', () => {
    expect(lerCyberpunk([]).ok).toBe(false);
    expect(lerCyberpunk([{ bytes: new Uint8Array(), nome: 'summary.json' }]).ok).toBe(false);
    const json = texto(summary.bytes);
    expect(lerCyberpunk([{ bytes: utf8(json.slice(0, 200)), nome: 'summary.json' }]).ok).toBe(false);
    expect(lerCyberpunk([{ bytes: fixture('furmark-_scores.csv'), nome: 'x.csv' }]).ok).toBe(false);
    const csv = texto(frames.bytes);
    const cortado = lerCyberpunk([{ bytes: utf8(csv.slice(0, 5000)), nome: 'frames.csv' }]);
    expect(cortado.ok && (cortado.detalhes.quadros ?? 0) > 100).toBe(true);
  });
});

describe('reconhecer', () => {
  it('cada fixture pelo conteúdo (o nome não decide)', () => {
    expect(reconhecer(fixture('hwinfo-1min.csv'), 'a.txt')).toBe('hwinfo');
    expect(reconhecer(fixture('hwinfo-cpuz.csv'), 'a.csv')).toBe('hwinfo');
    expect(reconhecer(fixture('furmark-_scores.csv'), 'sensores.csv')).toBe('furmark2');
    expect(reconhecer(fixture('CrystalDiskMark_20261126032219.txt'), 'a.csv')).toBe('crystaldiskmark');
    expect(reconhecer(fixture('cyberpunk/summary.json'), 'a')).toBe('cyberpunk');
    expect(reconhecer(fixture('cyberpunk/frames.csv'), 'a')).toBe('cyberpunk');
    expect(reconhecer(utf8('qualquer coisa'), 'a.txt')).toBeNull();
    expect(reconhecer(new Uint8Array(), 'a.txt')).toBeNull();
  });
});

/* ------------------------------------------------------------------ */
/* Revisão da Parte 1                                                   */
/* ------------------------------------------------------------------ */

describe('decodificar: UTF-8 sem BOM cortado no meio de um caractere', () => {
  it('o caractere cortado sai e o resto continua UTF-8 (não cai pro windows-1252)', () => {
    // "Não" cortado entre o C3 e o A3 do "ã".
    expect(decodificar(Uint8Array.from([0x4e, 0xc3]))).toEqual({ ok: true, texto: 'N' });
    const cpuz = fixture('hwinfo-cpuz.csv');
    expect([...cpuz.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const semBomBytes = cpuz.subarray(3);
    let ultimo = -1;
    for (let i = semBomBytes.length - 2; i >= 0; i--) {
      if (semBomBytes[i] === 0xc3 && semBomBytes[i + 1] === 0xa3) {
        ultimo = i;
        break;
      }
    }
    expect(ultimo).toBeGreaterThan(0);
    const cortado = semBomBytes.slice(0, ultimo + 1);
    const r = lerHwinfo(cortado, 'log_cpuz.CSV');
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.detalhes.colunas.potGpu).toBe('Potência gráfica total (TGP) [W]');
    expect(r.detalhes.colunas.tempCpu).toBe('CPU (Tctl/Tdie) [°C]');
    expect(r.valores).toMatchObject({ tempMaxCpu: 79.9, pptMaxCpu: 110.1 });
  });
});

describe('lerFurmark: o padrão da bateria', () => {
  const linhas = texto(fixture('furmark-_scores.csv')).split('\r\n').filter(Boolean);
  const cabecalho = (linhas[0] ?? '').split(',');
  const ultima = (linhas[linhas.length - 1] ?? '').split(',');
  /** Só o cabeçalho e a última linha (a do padrão), com as colunas trocadas. */
  function com(trocas: Record<string, string>) {
    const campos = [...ultima];
    for (const [coluna, valor] of Object.entries(trocas)) campos[cabecalho.indexOf(coluna)] = valor;
    const r = lerFurmark(utf8([linhas[0], campos.join(',')].join('\r\n')), 'x.csv');
    if (!r.ok) throw new Error(r.erro);
    return r.avisos;
  }

  it('no padrão (furmark-gl, OpenGL, 1920×1080, 60 s): sem aviso', () => {
    expect(com({})).toEqual([]);
  });

  it('cada condição fora do padrão, sozinha, já avisa', () => {
    expect(com({ height: '1200' })).toEqual([AVISO_FORA_DO_PADRAO_FURMARK]);
    expect(com({ width: '2560' })).toEqual([AVISO_FORA_DO_PADRAO_FURMARK]);
    expect(com({ duration: '30000' })).toEqual([AVISO_FORA_DO_PADRAO_FURMARK]);
    expect(com({ api_version: 'Vulkan 1.3.0' })).toEqual([AVISO_FORA_DO_PADRAO_FURMARK]);
    expect(com({ demo: 'furmark-knot-gl' })).toEqual([AVISO_FORA_DO_PADRAO_FURMARK]);
    expect(com({ demo: 'furmark-vk', api_version: 'Vulkan 1.3.0' })).toEqual([AVISO_FORA_DO_PADRAO_FURMARK]);
  });
});

describe('lerCrystalDiskMark: o padrão da bateria', () => {
  it('1 GiB com outro número de passadas, ou outro tamanho com 3 passadas: aviso', () => {
    const t = texto(fixture('CrystalDiskMark_20261126032219.txt'));
    const x5 = lerCrystalDiskMark(utf8(t.replace('Test: 1 GiB (x3)', 'Test: 1 GiB (x5)')), 'cdm.txt');
    expect(x5.ok && x5.avisos).toEqual([AVISO_FORA_DO_PADRAO_CDM]);
    const gib8 = lerCrystalDiskMark(utf8(t.replace('Test: 1 GiB (x3)', 'Test: 8 GiB (x3)')), 'cdm.txt');
    expect(gib8.ok && gib8.avisos).toEqual([AVISO_FORA_DO_PADRAO_CDM]);
  });
});

describe('lerCyberpunk: revisão', () => {
  const summary = { bytes: fixture('cyberpunk/summary.json'), nome: 'summary.json' };
  const frames = { bytes: fixture('cyberpunk/frames.csv'), nome: 'frames.csv' };

  it('frames.csv lido pela 2ª coluna (o tempo do quadro), com as outras diferentes', () => {
    const csv = [
      'Frame index, Frame time (ms), DLSS Frame Generation (ms), FSR3 Frame Generation (ms), XeSS Frame Generation (ms), CPU memory (MB), GPU memory (MB)',
      ...Array.from({ length: 100 }, (_, i) => `${i}, ${i === 50 ? 40 : 20}, 100.00, 200.00, 300.00, 0.00`),
    ].join('\n');
    const r = lerCyberpunk([{ bytes: utf8(csv), nome: 'frames.csv' }]);
    expect(r.ok && r.valores).toEqual({ fpsMedio: 49.5, low1: 25, low01: 25, minimo: 25 });
  });

  it('sufixo de linha que sobra (Ti, XT) não bate', () => {
    expect(mesmoNomeDePeca('RTX 4060', 'NVIDIA GeForce RTX 4060 Ti')).toBe(false);
    expect(mesmoNomeDePeca('RX 9060 XT 16 GB', 'AMD Radeon RX 9060')).toBe(false);
    expect(mesmoNomeDePeca('Ryzen 7 5700X', 'AMD Ryzen 7 5700X3D 8-Core Processor')).toBe(false);
    expect(mesmoNomeDePeca('RTX 4070 SUPER', 'NVIDIA GeForce RTX 4070 SUPER')).toBe(true);
    const r = lerCyberpunk([summary, frames], { cpu: 'Ryzen 7 5700X', gpu: 'RX 9060' });
    expect(r.ok && r.avisos).toEqual([`${AVISO_OUTRO_PC} (GPU AMD Radeon RX 9060 XT).`]);
  });

  it('summary.json e frames.csv de execuções diferentes: aviso', () => {
    const csv = texto(frames.bytes);
    const outro = { bytes: utf8(csv.slice(0, csv.length / 2)), nome: 'frames.csv' };
    const r = lerCyberpunk([summary, outro]);
    expect(r.ok && r.avisos).toEqual([AVISO_EXECUCOES_DIFERENTES]);
    expect(lerCyberpunk([summary, frames]).ok && lerCyberpunk([summary, frames])).toMatchObject({ avisos: [] });
  });
});
