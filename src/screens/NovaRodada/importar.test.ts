import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { montarRodada } from '../../domain/rodada';
import { avisoTesteAntigo } from '../../domain/importar/avisoFurmark';
import {
  avisoArquivoDeFora,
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
