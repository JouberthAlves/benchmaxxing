import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { CABECALHO_HWINFO, linhaHwinfo } from './fixtures/hwinfoSintetico';
import { LOG_SEM_ARQUIVO, verLogHwinfo } from './hwinfoLog';

const pastas: string[] = [];
afterEach(() => {
  for (const p of pastas.splice(0)) fs.rmSync(p, { recursive: true, force: true });
});

function pastaTemporaria(): string {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmaxxing log á-'));
  pastas.push(pasta);
  return pasta;
}

/** Meio-dia de hoje (o teste não depende de rodar perto da meia-noite). */
function meioDia(): number {
  const d = new Date();
  d.setHours(12, 0, 0, 0);
  return d.getTime();
}

/** Grava um log com as leituras e acerta a data do arquivo (`idadeMs` atrás de `agora`). */
function gravarLog(pasta: string, nome: string, leituras: [number, number][], agora: number, idadeMs: number): string {
  const caminho = path.join(pasta, nome);
  const inicio = new Date(agora - idadeMs - leituras.length * 2000);
  const linhas = leituras.map(([g, h], i) => linhaHwinfo(new Date(inicio.getTime() + i * 2000), g, h));
  fs.writeFileSync(caminho, CABECALHO_HWINFO + linhas.join(''));
  const quando = new Date(agora - idadeMs);
  fs.utimesSync(caminho, quando, quando);
  return caminho;
}

describe('v1.5.0: o log do HWiNFO visto pelo app', () => {
  it('CSV de hoje mudado há pouco: gravando, com a última temperatura da GPU e o hotspot', async () => {
    const pasta = pastaTemporaria();
    const agora = meioDia();
    gravarLog(pasta, 'bateria.CSV', [[60, 70], [65, 78], [71.5, 84]], agora, 2000);
    const log = await verLogHwinfo(pasta, agora);
    expect(log).toMatchObject({ gravando: true, atualizadoHaS: 2, tempGpu: 71.5, hotspot: 84 });
    expect(log.tamanho).toBeGreaterThan(0);
    expect(JSON.stringify(log)).not.toContain(pasta);
  });

  it('parado há 15 s ou mais: não está gravando (a temperatura lida continua)', async () => {
    const pasta = pastaTemporaria();
    const agora = meioDia();
    gravarLog(pasta, 'log.csv', [[60, 70]], agora, 15_000);
    const log = await verLogHwinfo(pasta, agora);
    expect(log).toMatchObject({ gravando: false, atualizadoHaS: 15, tempGpu: 60 });
  });

  it('o mais novo dos CSVs de hoje; o de ontem não conta', async () => {
    const pasta = pastaTemporaria();
    const ms = meioDia();
    gravarLog(pasta, 'velho.csv', [[40, 50]], ms, 60_000);
    gravarLog(pasta, 'novo.csv', [[55, 66]], ms, 1000);
    expect((await verLogHwinfo(pasta, ms)).tempGpu).toBe(55);
    const so = pastaTemporaria();
    gravarLog(so, 'ontem.csv', [[55, 66]], ms, 24 * 3600_000);
    expect(await verLogHwinfo(so, ms)).toEqual(LOG_SEM_ARQUIVO);
  });

  it('CSV que não é do HWiNFO (o _scores.csv, por exemplo): não conta como log gravando', async () => {
    const pasta = pastaTemporaria();
    fs.writeFileSync(path.join(pasta, 'outro.csv'), 'date,demo,score\r\n2026.12.19@10:00:00,furmark-gl,100\r\n');
    const log = await verLogHwinfo(pasta, Date.now());
    expect(log).toMatchObject({ gravando: false, tempGpu: null, hotspot: null });
  });

  it('CSV com a data no futuro (o relógio estava adiantado e voltou): não conta como gravando, nem esconde o log de verdade', async () => {
    const agora = meioDia();
    for (const adiantado of [3_000, 60_000, 30 * 60_000, 3 * 3600_000]) {
      const pasta = pastaTemporaria();
      gravarLog(pasta, 'morto.csv', [[55, 66]], agora, -adiantado);
      expect(await verLogHwinfo(pasta, agora)).toEqual(LOG_SEM_ARQUIVO);
    }
    const pasta = pastaTemporaria();
    gravarLog(pasta, 'morto.csv', [[55, 66]], agora, -60_000);
    gravarLog(pasta, 'vivo.csv', [[80, 92], [82, 95]], agora, 1000);
    expect(await verLogHwinfo(pasta, agora)).toMatchObject({ gravando: true, atualizadoHaS: 1, tempGpu: 82, hotspot: 95 });
    // Até 2 s no futuro (o relógio do disco e o do app): conta como agora.
    const quase = pastaTemporaria();
    gravarLog(quase, 'log.csv', [[60, 70]], agora, -1500);
    expect(await verLogHwinfo(quase, agora)).toMatchObject({ gravando: true, atualizadoHaS: 0, tempGpu: 60 });
  });

  it('a data e a hora da última linha lida vêm junto (a vigia compara pra saber se é linha nova)', async () => {
    const pasta = pastaTemporaria();
    const agora = meioDia();
    gravarLog(pasta, 'log.csv', [[60, 70], [61, 71]], agora, 2000);
    const log = await verLogHwinfo(pasta, agora);
    expect(log.dataHora).toMatch(/^\d{2}\.\d{2}\.\d{4} 11:59:5\d\.\d{3}$/);
  });

  it('sem pasta (a escolhida sumiu), pasta que não existe ou vazia: sem log', async () => {
    expect(await verLogHwinfo(null, Date.now())).toEqual(LOG_SEM_ARQUIVO);
    expect(await verLogHwinfo(path.join(os.tmpdir(), 'nao-existe-benchmaxxing-1.5'), Date.now())).toEqual(LOG_SEM_ARQUIVO);
    expect(await verLogHwinfo(pastaTemporaria(), Date.now())).toEqual(LOG_SEM_ARQUIVO);
  });
});
