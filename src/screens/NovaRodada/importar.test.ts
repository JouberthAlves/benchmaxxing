import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { conferirRodada, cyberpunkServeDeBase, montarRodada } from '../../domain/rodada';
import { avisoTesteAntigo } from '../../domain/importar/avisoFurmark';
import type { JogoAcompanhado, TrechoBateria } from '../../domain/tipos';
import {
  avisoArquivoDeFora,
  avisoCyberpunkForaDaEstimativa,
  comConfiancaDeAntes,
  importarCyberpunk,
  importarTeste,
  sugestaoDoItemCerto,
  tipoArquivoCyberpunk,
} from './importar';
import { cabeNaPasta, correcoes, erroGrandeDemais, inicioDaRodada, numeroComoTexto, valoresParaEditar } from './numerosLidos';

function fixture(nome: string): Uint8Array {
  return new Uint8Array(fs.readFileSync(path.join(import.meta.dirname, '../../domain/importar/fixtures', nome)));
}

describe('importar na Nova rodada', () => {
  it('cada item usa o leitor dele e devolve os números lidos', () => {
    const cdm = importarTeste('crystaldiskmark', fixture('CrystalDiskMark_20261126032219.txt'), 'cdm.txt');
    expect(cdm.ok && cdm.importados.leituraSeq).toBe(5388.055);
    const hw = importarTeste('hwinfo', fixture('hwinfo-cpuz.csv'), 'log.CSV');
    expect(hw.ok && hw.importados.tempMaxCpu).toBe(79.9);
    expect(hw.ok && hw.trechos?.[0]?.teste).toBe('cpuz');
    expect(hw.ok && hw.inicioLog).toBe('2026-11-17T21:26:33');
    expect(importarTeste('cpuz', new Uint8Array([1]), 'cpuz.txt').ok).toBe(false);
  });

  it('arquivo no item errado: a mensagem sugere o item certo', () => {
    const r = importarTeste('hwinfo', fixture('furmark-_scores.csv'), '_scores.csv');
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.erro).toMatch(/Este arquivo parece ser do FurMark 2: solte-o no item FurMark 2 da bateria\.$/);
    const cp = importarTeste('furmark2', fixture('cyberpunk/summary.json'), 'summary.json');
    expect(!cp.ok && cp.erro).toMatch(/Cyberpunk 2077, no passo dos jogos\.$/);
    const jogo = importarCyberpunk([{ bytes: fixture('CrystalDiskMark_20261126032219.txt'), nome: 'cdm.txt' }], {});
    expect(!jogo.ok && jogo.erro).toMatch(/solte-o no item CrystalDiskMark da bateria\.$/);
    // Arquivo que ninguém reconhece: só o erro do leitor.
    expect(sugestaoDoItemCerto(new TextEncoder().encode('oi'), 'x.txt', 'hwinfo')).toBe('');
  });

  it('FurMark: avisa quando o teste é de antes do início da rodada', () => {
    const inicio = inicioDaRodada('2026-11-26T20:00:00.000Z', undefined);
    const r = importarTeste('furmark2', fixture('furmark-_scores.csv'), 'x.csv', { inicioRodada: inicio });
    expect(r.ok && r.avisos[0]).toMatch(/antes do início desta rodada/);
    // O início do log do HWiNFO (mais cedo que o rascunho) vale.
    const d = inicioDaRodada('2026-11-26T20:00:00.000Z', '2026-11-14T10:00:00');
    expect(d?.getDate()).toBe(14);
  });

  it('Cyberpunk: os dois arquivos, e o tipo de cada um pra trocar só o do mesmo tipo', () => {
    const summary = fixture('cyberpunk/summary.json');
    const frames = fixture('cyberpunk/frames.csv');
    expect(tipoArquivoCyberpunk(summary)).toBe('summary');
    expect(tipoArquivoCyberpunk(frames)).toBe('frames');
    // Arquivo que não é do benchmark não tem tipo (não troca o summary.json já lido).
    expect(tipoArquivoCyberpunk(fixture('hwinfo-cpuz.csv'))).toBeNull();
    expect(avisoArquivoDeFora(fixture('hwinfo-cpuz.csv'), 'log.CSV')).toBe(
      'log.CSV não é do benchmark do Cyberpunk 2077 e ficou de fora. Este arquivo parece ser do HWiNFO: solte-o no item HWiNFO da bateria.',
    );
    const r = importarCyberpunk(
      [
        { bytes: summary, nome: 'summary.json' },
        { bytes: frames, nome: 'frames.csv' },
      ],
      { cpu: 'Ryzen 7 5700X', gpu: 'RX 9060 XT 16 GB' },
    );
    expect(r.ok && r.importados).toEqual({ fpsMedio: 44.32, low1: 35.5, low01: 33.96, minimo: 33.61 });
  });

  it('Cyberpunk (v0.11.0): o preset e o ray tracing do summary.json vão pra medição salva, com o aviso', () => {
    const frames = { bytes: fixture('cyberpunk/frames.csv'), nome: 'frames.csv' };
    const json = JSON.parse(new TextDecoder().decode(fixture('cyberpunk/summary.json'))) as { Data: Record<string, unknown> };
    const summary = (mudar: Record<string, unknown> = {}) => ({
      bytes: new TextEncoder().encode(JSON.stringify({ ...json, Data: { ...json.Data, ...mudar } })),
      nome: 'summary.json',
    });
    const salvar = (lido: ReturnType<typeof importarCyberpunk>) => {
      if (!lido.ok) throw new Error(lido.erro);
      const jogo: JogoAcompanhado = { id: 'cyberpunk-2077', nome: 'Cyberpunk 2077', resolucao: '1080p', preset: 'Alto', trecho: '' };
      const rodada = montarRodada({
        id: '0f8e2c1a-1111-4222-8333-944455556666',
        agora: new Date(2026, 11, 9, 21, 0, 0),
        nome: '',
        quantasSalvas: 0,
        bateria: {},
        jogos: [
          {
            jogo,
            estado: {
              estado: 'importado',
              resolucao: '1080p',
              preset: 'Alto',
              importados: lido.importados,
              ...(lido.presetDoArquivo === undefined ? {} : { presetDoArquivo: lido.presetDoArquivo }),
              ...(lido.rayTracing === undefined ? {} : { rayTracing: lido.rayTracing }),
            },
          },
        ],
        condicoes: { gabineteFechado: true, planoEnergia: '', versaoDriverGpu: '', perfilBios: '', programasFechados: true },
        mudancas: { tipo: 'linhaDeBase' },
      });
      const medicao = conferirRodada(JSON.parse(JSON.stringify(rodada)))?.jogos?.[0];
      if (!medicao) throw new Error('sem medição');
      return medicao;
    };

    // O teste de verdade (fixture): preset Custom, com ray tracing. Conta como medido, fora da estimativa.
    const real = importarCyberpunk([summary(), frames], { cpu: 'Ryzen 7 5700X', gpu: 'RX 9060 XT 16 GB' });
    expect(real.ok && real).toMatchObject({ presetDoArquivo: 'Custom', rayTracing: true });
    expect(real.ok && real.avisos).toEqual([
      'O teste foi com ray tracing e preset Custom: ele conta como medido, mas não entra na estimativa dos outros jogos.',
    ]);
    const medicaoReal = salvar(real);
    expect(medicaoReal).toMatchObject({ fpsMedio: 44.32, preset: 'Alto', presetDoArquivo: 'Custom', rayTracing: true });
    expect(cyberpunkServeDeBase(medicaoReal)).toBe(false);

    // High sem ray tracing: sem aviso, e serve de base.
    const alto = importarCyberpunk([summary({ presetName: 'High', rayTracingEnabled: false }), frames], {});
    expect(alto.ok && alto.avisos).toEqual([]);
    expect(cyberpunkServeDeBase(salvar(alto))).toBe(true);

    // Só o frames.csv: sem preset nem ray tracing (não serve de base), e sem esse aviso.
    const soFrames = importarCyberpunk([frames], {});
    expect(soFrames.ok && soFrames).not.toHaveProperty('presetDoArquivo');
    expect(soFrames.ok && soFrames).not.toHaveProperty('rayTracing');
    expect(soFrames.ok && soFrames.avisos).toEqual([]);
    const medicaoSoFrames = salvar(soFrames);
    expect(medicaoSoFrames).not.toHaveProperty('presetDoArquivo');
    expect(cyberpunkServeDeBase(medicaoSoFrames)).toBe(false);
  });

  it('aviso do Cyberpunk fora da estimativa (v0.11.0): ray tracing, preset que não é o High, ou os dois', () => {
    const fim = ': ele conta como medido, mas não entra na estimativa dos outros jogos.';
    expect(avisoCyberpunkForaDaEstimativa('High', true)).toBe(`O teste foi com ray tracing${fim}`);
    expect(avisoCyberpunkForaDaEstimativa('Ultra', false)).toBe(`O teste foi com preset Ultra${fim}`);
    expect(avisoCyberpunkForaDaEstimativa('Custom', true)).toBe(`O teste foi com ray tracing e preset Custom${fim}`);
    expect(avisoCyberpunkForaDaEstimativa('high', false)).toBeNull();
    expect(avisoCyberpunkForaDaEstimativa('Alto', false)).toBeNull();
    // O arquivo não diz (sem o summary.json, ou summary sem o campo): sem esse aviso.
    expect(avisoCyberpunkForaDaEstimativa(null, null)).toBeNull();
    expect(avisoCyberpunkForaDaEstimativa('High', null)).toBeNull();
  });

  it('"Editar números": abre com o lido (vírgula decimal) e guarda só o que mudou', () => {
    expect(numeroComoTexto(79.9)).toBe('79,9');
    const lidos = { leituraSeq: 5388.055, escrita4k: 158.232 };
    expect(valoresParaEditar(['leituraSeq', 'escrita4k', 'x'], lidos, { escrita4k: '160' })).toEqual({
      leituraSeq: '5388,055',
      escrita4k: '160',
    });
    expect(correcoes({ leituraSeq: '5388,055', escrita4k: '160' }, lidos)).toEqual({ escrita4k: '160' });
    expect(correcoes({ leituraSeq: '5388,055' }, lidos)).toBeUndefined();
  });

  it('o HWiNFO importado vira resultado com a série e os trechos', () => {
    const hw = importarTeste('hwinfo', fixture('hwinfo-cpuz.csv'), 'log.CSV');
    if (!hw.ok) throw new Error(hw.erro);
    const r = montarRodada({
      id: '0f8e2c1a-1111-4222-8333-944455556666',
      agora: new Date(2026, 10, 26, 21, 0, 0),
      nome: '',
      quantasSalvas: 0,
      bateria: {
        hwinfo: { estado: 'importado', arquivo: 'log.CSV', importados: hw.importados, serie: hw.serie, trechos: hw.trechos },
      },
      jogos: [],
      condicoes: { gabineteFechado: true, planoEnergia: '', versaoDriverGpu: '', perfilBios: '', programasFechados: true },
      mudancas: { tipo: 'linhaDeBase' },
    });
    expect(r.resultados[0]?.valores.tempMaxCpu).toBe(79.9);
    expect(r.resultados[0]?.serie?.length).toBe(169);
    expect(JSON.stringify(r).length).toBeLessThan(64 * 1024);
  });

  it('"Editar números" de um importado: campo vazio que não veio do arquivo não é correção', () => {
    const lidos = { tempMaxCpu: 79.9 };
    expect(correcoes({ tempMaxCpu: '80', tempMaxGpu: '' }, lidos)).toEqual({ tempMaxCpu: '80' });
    expect(correcoes({ tempMaxCpu: '79,9', tempMaxGpu: ' ' }, lidos)).toBeUndefined();
  });

  it('FurMark: a data do teste volta junto, e o aviso de teste antigo é montado com o início de agora', () => {
    const r = importarTeste('furmark2', fixture('furmark-_scores.csv'), 'x.csv');
    expect(r.ok && r.dataTeste).toBe('2026-11-14T14:36:36');
    expect(r.ok && r.avisos).toEqual([]);
    // Solto antes do HWiNFO: o início é o do rascunho (depois do teste), e o aviso aparece…
    const soRascunho = inicioDaRodada('2026-11-26T20:00:00.000Z', undefined);
    expect(avisoTesteAntigo('2026-11-14T14:36:36', soRascunho)).toMatch(/antes do início desta rodada/);
    // …e some quando o log do HWiNFO (que começou antes do teste) chega.
    const comLog = inicioDaRodada('2026-11-26T20:00:00.000Z', '2026-11-14T14:00:00');
    expect(avisoTesteAntigo('2026-11-14T14:36:36', comLog)).toBeNull();
  });

  it('arquivo grande: a mensagem diz se ele também não vai pra pasta da rodada', () => {
    expect(erroGrandeDemais(300 * 1024 * 1024)).toBe('O arquivo é grande demais pra ler (mais de 200 MB). Confira se é o arquivo certo.');
    expect(erroGrandeDemais(600 * 1024 * 1024)).toMatch(/e pra guardar com a rodada \(mais de 500 MB\)/);
    expect(cabeNaPasta({ size: 500 * 1024 * 1024 })).toBe(true);
    expect(cabeNaPasta({ size: 500 * 1024 * 1024 + 1 })).toBe(false);
  });
});

/* ------------------------------------------------------------------ */
/* v0.12.0: o log do HWiNFO na bateria Blender                         */
/* ------------------------------------------------------------------ */

/**
 * Log SINTÉTICO de uma bateria Blender (o app ainda não rodou o launcher de verdade), de 2 em 2 s a
 * partir de 1/11/2026 0:00:00: parado até 60 s, o render na CPU de 62 a 300 s (a CPU esquenta
 * devagar), calmo, o render na GPU de 342 a 400 s, calmo, o CrystalDiskMark de 462 a 540 s (o disco
 * esquentando) e calmo até 600 s.
 */
function logBlender(): Uint8Array {
  const linhas = [
    'Date,Time,"Uso total da CPU [%]","CPU (Tctl/Tdie) [°C]","CPU PPT [W]","Estrangulamento térmico (HTC) [Yes/No]","Utilização de GPU [%]","Temperatura GPU [°C]","GPU Hot Spot Temperatura (Max) [°C]","Potência total da placa (TBP) [W]","Temperatura do disco [°C]",',
  ];
  for (let t = 0; t <= 600; t += 2) {
    const cpu = t >= 62 && t <= 300;
    const gpu = t >= 342 && t <= 400;
    const cdm = t >= 462 && t <= 540;
    const cpuUso = cpu ? 99 : cdm ? 8 : 3;
    const tempCpu = cpu ? 60 + (t - 62) / 10 : 45;
    const ppt = cpu ? 110 : 30;
    const gpuUso = gpu ? 99 : 1;
    const tempGpu = gpu ? 65 : 38;
    const disco = cdm ? 40 + Math.floor((t - 462) / 15) : t > 540 ? 45 : 40;
    const h = Math.floor(t / 3600);
    const m = Math.floor(t / 60) % 60;
    const s = t % 60;
    linhas.push(`1.11.2026,${h}:${m}:${s}.000,${cpuUso},${tempCpu},${ppt},Não,${gpuUso},${tempGpu},${tempGpu + 10},${gpu ? 150 : 15},${disco},`);
  }
  return new TextEncoder().encode(linhas.join('\n'));
}

/** 1/11/2026 0:00:00 local + `s` segundos (o log conta a hora local do PC). */
const noLog = (s: number) => new Date(2026, 10, 1, 0, 0, s);

describe('importar o HWiNFO na bateria Blender (v0.12.0)', () => {
  const execucoes = [
    { alvo: 'cpu' as const, inicio: noLog(100), fim: noLog(250) },
    { alvo: 'gpu' as const, inicio: noLog(350), fim: noLog(390) },
  ];

  it('sem o Blender rodado pelo app: os trechos do render pela carga', () => {
    const r = importarTeste('hwinfo', logBlender(), 'log.CSV', { bateria: 'blender' });
    if (!r.ok) throw new Error(r.erro);
    expect(r.trechos?.map((t) => t.teste)).toEqual(['parado', 'blender-cpu', 'blender-gpu', 'crystaldiskmark']);
    expect(r.trechos?.find((t) => t.teste === 'blender-cpu')).toMatchObject({ inicio: 62, fim: 300 });
    expect(r.importados.tempMaxCpu).toBe(83.8);
  });

  it('com as horas do app: o render sai delas, e os números da CPU e da GPU também', () => {
    const r = importarTeste('hwinfo', logBlender(), 'log.CSV', { bateria: 'blender', execucoesBlender: execucoes });
    if (!r.ok) throw new Error(r.erro);
    expect(r.inicioLog).toBe('2026-11-01T00:00:00');
    expect(r.trechos?.find((t) => t.teste === 'blender-cpu')).toEqual({ teste: 'blender-cpu', inicio: 100, fim: 250, confianca: 'alta' });
    expect(r.trechos?.find((t) => t.teste === 'blender-gpu')).toEqual({ teste: 'blender-gpu', inicio: 350, fim: 390, confianca: 'alta' });
    // O pico da CPU é o da janela do app (até 250 s), não o do bloco inteiro de carga (até 300 s).
    expect(r.importados.tempMaxCpu).toBe(78.8);
    expect(r.importados.pptMaxCpu).toBe(110);
    expect(r.importados.potMaxGpu).toBe(150);
    // O parado e o CrystalDiskMark continuam os achados, com a confiança que tinham.
    const pelaCarga = importarTeste('hwinfo', logBlender(), 'log.CSV', { bateria: 'blender' });
    if (!pelaCarga.ok) throw new Error(pelaCarga.erro);
    for (const teste of ['parado', 'crystaldiskmark'] as const) {
      expect(r.trechos?.find((t) => t.teste === teste)).toEqual(pelaCarga.trechos?.find((t) => t.teste === teste));
    }
  });

  it('só o processador rodado pelo app: o render na GPU achado pela carga sai junto (o app não rodou a placa)', () => {
    const r = importarTeste('hwinfo', logBlender(), 'log.CSV', {
      bateria: 'blender',
      execucoesBlender: execucoes.filter((e) => e.alvo === 'cpu'),
    });
    if (!r.ok) throw new Error(r.erro);
    expect(r.trechos?.map((t) => t.teste)).toEqual(['parado', 'blender-cpu', 'crystaldiskmark']);
    expect(r.importados).not.toHaveProperty('tempMaxGpu');
    expect(r.avisos.some((a) => a.includes('Blender na placa de vídeo'))).toBe(true);
  });

  it('horas do app fora do log, a Clássica e os trechos conferidos à mão: as horas do app não entram', () => {
    const outroDia = [{ alvo: 'cpu' as const, inicio: new Date(2026, 9, 1, 0, 1, 0), fim: new Date(2026, 9, 1, 0, 2, 0) }];
    const fora = importarTeste('hwinfo', logBlender(), 'log.CSV', { bateria: 'blender', execucoesBlender: outroDia });
    expect(fora.ok && fora.trechos?.find((t) => t.teste === 'blender-cpu')).toMatchObject({ inicio: 62, fim: 300 });
    const classica = importarTeste('hwinfo', logBlender(), 'log.CSV', { execucoesBlender: execucoes });
    expect(classica.ok && classica.trechos?.map((t) => t.teste)).toEqual(['parado', 'cpuz', 'furmark', 'crystaldiskmark']);
    const aMao: TrechoBateria[] = [{ teste: 'blender-cpu', inicio: 70, fim: 120, confianca: 'alta' }];
    const conferido = importarTeste('hwinfo', logBlender(), 'log.CSV', {
      bateria: 'blender',
      execucoesBlender: execucoes,
      trechos: aMao,
    });
    expect(conferido.ok && conferido.trechos).toEqual(aMao);
  });

  it('comConfiancaDeAntes: volta a confiança dos trechos dados; os outros ficam como vieram', () => {
    const lidos: TrechoBateria[] = [
      { teste: 'parado', inicio: 0, fim: 60, confianca: 'alta' },
      { teste: 'crystaldiskmark', inicio: 462, fim: 540, confianca: 'alta' },
    ];
    const dados: TrechoBateria[] = [{ teste: 'crystaldiskmark', inicio: 462, fim: 540, confianca: 'baixa' }];
    expect(comConfiancaDeAntes(lidos, dados).map((t) => t.confianca)).toEqual(['alta', 'baixa']);
  });
});
