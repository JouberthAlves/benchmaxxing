/**
 * v1.5.0, fim a fim: as ferramentas do servidor MCP (`mcp/bateria.ts`) falando pelo named pipe de verdade
 * com o mesmo módulo do app (`electron/ponteMcp.ts` + `electron/bateriaMcp.ts`), com o log do HWiNFO de
 * verdade num arquivo que cresce (`electron/hwinfoLog.ts`), e só o FurMark e a janela de confirmação
 * trocados por falsos. Nada aqui roda o FurMark nem programa nenhum.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { criarBateriaMcp, type BateriaMcp } from '../electron/bateriaMcp';
import type { ResultadoFurmark, ScoresDoFurmark } from '../electron/benchs';
import { CABECALHO_HWINFO, linhaHwinfo } from '../electron/fixtures/hwinfoSintetico';
import { verLogHwinfo } from '../electron/hwinfoLog';
import { abrirPonte, type PonteAberta } from '../electron/ponteMcp';
import { ERRO_CHAVE_DESLIGADA, ERRO_LOG_PARADO } from '../src/domain/mcp/bateria';
import { PASTA_MCP } from '../src/domain/mcp/resumo';
import { cancelarTeste, estadoDaBateria, pedirTeste } from './bateria';

const EXE_FALSO = 'C:\\Program Files\\Geeks3D\\FurMark2_x64\\furmark.exe';
const SCORES_CSV =
  'date,demo,platform,vendor,renderer,api_version,width,height,fullscreen,antialiasing,duration,max_gpu_temp,score,avg_fps,min_fps,max_fps\n' +
  '2026.12.19@23:00:00,furmark-gl,Windows 64-bit,ATI Technologies Inc.,AMD Radeon RX 9060 XT,OpenGL 3.2.0,1920,1080,YES,Off,60000,70,13000,215,180,220\n';

function esperar(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

async function ate(condicao: () => boolean | Promise<boolean>, limiteMs = 5000): Promise<void> {
  const fim = Date.now() + limiteMs;
  while (!(await condicao())) {
    if (Date.now() > fim) throw new Error('a condição não chegou');
    await esperar(15);
  }
}

/** O texto da ferramenta como o Claude recebe (JSON), já lido. */
function json(fim: { texto: string; erro: boolean }): Record<string, unknown> {
  expect(fim.erro).toBe(false);
  return JSON.parse(fim.texto) as Record<string, unknown>;
}

async function estado(pasta: string): Promise<Record<string, unknown>> {
  return json(await estadoDaBateria(pasta));
}

async function estadoDoPedido(pasta: string): Promise<Record<string, unknown> | null> {
  return (await estado(pasta)).pedido as Record<string, unknown> | null;
}

interface AppFalso {
  pasta: string;
  bateria: BateriaMcp;
  ponte: PonteAberta;
  chave: { ligada: boolean };
  /** A temperatura que o "HWiNFO" grava a cada linha (muda durante o teste). */
  temperatura: { gpu: number; hotspot: number; subida: number; relogioMs: number };
  janelas: { responder: (rodar: boolean) => void; sinal: AbortSignal }[];
  furmarks: { exe: string; sinal: AbortSignal }[];
  /** Quanto o FurMark falso leva pra "terminar" com pontuação. */
  duracaoFurmarkMs: number;
  concluidos: ScoresDoFurmark[];
  /** Para de gravar o log (o HWiNFO parado). */
  pararLog: () => void;
}

const apps: AppFalso[] = [];
const pastas: string[] = [];
afterEach(async () => {
  for (const a of apps.splice(0)) {
    a.pararLog();
    a.bateria.encerrar();
    a.ponte.fechar();
    await a.bateria.fimDoPedido();
  }
  for (const p of pastas.splice(0)) fs.rmSync(p, { recursive: true, force: true });
});

async function abrirAppFalso(): Promise<AppFalso> {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmaxxing e2e á-'));
  pastas.push(pasta);
  const pastaLog = path.join(pasta, 'logs');
  fs.mkdirSync(pastaLog);
  const log = path.join(pastaLog, 'bateria.CSV');
  fs.writeFileSync(log, CABECALHO_HWINFO);
  const scores = path.join(pasta, 'FurMark2_x64', '_scores.csv');
  fs.mkdirSync(path.dirname(scores));

  // `relogioMs`: quanto o relógio do PC (a hora das linhas) está deslocado.
  const temperatura = { gpu: 60, hotspot: 72, subida: 0, relogioMs: 0 };
  // O "HWiNFO": uma linha nova a cada 25 ms (no de verdade, a cada 2 s).
  const gravador = setInterval(() => {
    temperatura.gpu += temperatura.subida;
    temperatura.hotspot += temperatura.subida;
    fs.appendFileSync(log, linhaHwinfo(new Date(Date.now() + temperatura.relogioMs), temperatura.gpu, temperatura.hotspot));
  }, 25);
  fs.appendFileSync(log, linhaHwinfo(new Date(), temperatura.gpu, temperatura.hotspot));

  const chave = { ligada: true };
  const janelas: AppFalso['janelas'] = [];
  const furmarks: AppFalso['furmarks'] = [];
  const concluidos: ScoresDoFurmark[] = [];
  const app = { duracaoFurmarkMs: 150 } as AppFalso;

  const bateria = criarBateriaMcp({
    chaveLigada: () => chave.ligada,
    acharFurmark: () => EXE_FALSO,
    furmarkOcupado: () => false,
    verLog: (agoraMs) => verLogHwinfo(pastaLog, agoraMs),
    // A janela falsa: o teste clica em Rodar ou Recusar; o cancelamento fecha.
    confirmar: (sinal) =>
      new Promise<boolean>((resolver) => {
        sinal.addEventListener('abort', () => resolver(false), { once: true });
        janelas.push({ responder: resolver, sinal });
      }),
    // O FurMark falso: grava a pontuação depois de `duracaoFurmarkMs`, ou "morre" quando mandam matar.
    rodar: (exe, sinal) => {
      furmarks.push({ exe, sinal });
      return new Promise<ResultadoFurmark>((resolver) => {
        const relogio = setTimeout(() => {
          fs.writeFileSync(scores, SCORES_CSV);
          resolver({
            ok: true,
            arquivo: { caminho: scores, nome: '_scores.csv', modificadoEm: new Date().toISOString(), tamanho: SCORES_CSV.length },
          });
        }, app.duracaoFurmarkMs);
        sinal.addEventListener(
          'abort',
          () => {
            clearTimeout(relogio);
            resolver({ ok: false, motivo: 'cancelado' });
          },
          { once: true },
        );
      });
    },
    aoConcluir: (a) => concluidos.push(a),
    registrar: () => undefined,
    intervaloMs: 30,
  });
  const ponte = await abrirPonte({
    pasta: path.join(pasta, PASTA_MCP),
    versaoApp: '1.5.0',
    tratar: (p) => bateria.tratar(p),
    registrar: () => undefined,
  });
  Object.assign(app, {
    pasta,
    bateria,
    ponte,
    chave,
    temperatura,
    janelas,
    furmarks,
    concluidos,
    pararLog: () => clearInterval(gravador),
  });
  apps.push(app);
  return app;
}

describe('v1.5.0 fim a fim: o Claude pede, a pessoa confirma, o app roda e vigia', () => {
  it('pedir → aguardando confirmação → Rodar → rodando com a temperatura → concluído com os pontos', async () => {
    const app = await abrirAppFalso();
    const antes = await estado(app.pasta);
    expect(antes).toMatchObject({ appAberto: true, claudePodePedirTestes: true, furmark2Instalado: true, pedido: null });
    expect(antes.logDoHwinfo).toMatchObject({ gravando: true, temperaturaGpuC: 60 });

    expect(json(await pedirTeste(app.pasta, 'furmark'))).toMatchObject({ estado: 'aguardando-confirmacao' });
    expect(await estadoDoPedido(app.pasta)).toMatchObject({ estado: 'aguardando-confirmacao', teste: 'FurMark 2' });
    expect(app.furmarks).toHaveLength(0);

    app.duracaoFurmarkMs = 400;
    app.janelas[0]?.responder(true);
    await ate(async () => (await estadoDoPedido(app.pasta))?.estado === 'rodando');
    // Só o caminho fixo do FurMark (o pedido do Claude não escolhe o programa).
    expect(app.furmarks.map((f) => f.exe)).toEqual([EXE_FALSO]);
    expect((await estadoDoPedido(app.pasta))?.temperaturaGpuC).toBe(60);

    await ate(async () => (await estadoDoPedido(app.pasta))?.estado === 'concluido');
    expect(await estadoDoPedido(app.pasta)).toMatchObject({ estado: 'concluido', pontos: 13000, fpsMedio: 215 });
    expect(app.concluidos).toHaveLength(1);
    // O que o Claude recebe não leva caminho nenhum.
    expect(JSON.stringify(await estado(app.pasta))).not.toContain(app.pasta);
  });

  it('Recusar na janela: recusado, nada roda', async () => {
    const app = await abrirAppFalso();
    await pedirTeste(app.pasta, 'furmark');
    app.janelas[0]?.responder(false);
    await ate(async () => (await estadoDoPedido(app.pasta))?.estado === 'recusado');
    expect(app.furmarks).toHaveLength(0);
  });

  it('parada por temperatura: o log sintético sobe, o app fecha o FurMark ao passar de 90 °C', async () => {
    const app = await abrirAppFalso();
    app.duracaoFurmarkMs = 60_000;
    await pedirTeste(app.pasta, 'furmark');
    app.janelas[0]?.responder(true);
    await ate(async () => (await estadoDoPedido(app.pasta))?.estado === 'rodando');
    // A placa esquenta 2 °C por linha.
    app.temperatura.subida = 2;
    await ate(async () => (await estadoDoPedido(app.pasta))?.estado === 'parado-temperatura');
    const pedido = (await estadoDoPedido(app.pasta)) as Record<string, unknown>;
    expect(pedido.temperaturaGpuC as number).toBeGreaterThanOrEqual(90);
    expect(String(pedido.situacao)).toContain('Parado por temperatura');
    expect(app.furmarks[0]?.sinal.aborted).toBe(true);
    expect(app.concluidos).toHaveLength(0);
  });

  it('o relógio do PC volta 1 h no meio do teste: a vigia lê as linhas novas (não fica presa na última de antes) e para por temperatura', async () => {
    const app = await abrirAppFalso();
    app.duracaoFurmarkMs = 60_000;
    await pedirTeste(app.pasta, 'furmark');
    app.janelas[0]?.responder(true);
    await ate(async () => (await estadoDoPedido(app.pasta))?.estado === 'rodando');
    app.temperatura.relogioMs = -3600_000;
    app.temperatura.subida = 2;
    await ate(async () => (await estadoDoPedido(app.pasta))?.estado === 'parado-temperatura');
    // Presa na última linha de antes do acerto, a leitura só voltaria depois de 20 linhas novas (já a 100 °C).
    expect((await estadoDoPedido(app.pasta))?.temperaturaGpuC as number).toBeLessThan(100);
    expect(app.furmarks[0]?.sinal.aborted).toBe(true);
  });

  it('cancelar_teste com o FurMark rodando: o app mata o FurMark', async () => {
    const app = await abrirAppFalso();
    app.duracaoFurmarkMs = 60_000;
    await pedirTeste(app.pasta, 'furmark');
    app.janelas[0]?.responder(true);
    await ate(async () => (await estadoDoPedido(app.pasta))?.estado === 'rodando');
    expect(json(await cancelarTeste(app.pasta))).toMatchObject({ estado: 'cancelado' });
    expect(app.furmarks[0]?.sinal.aborted).toBe(true);
  });

  it('chave desligada e log parado: o pedido volta com o motivo, sem janela', async () => {
    const app = await abrirAppFalso();
    app.chave.ligada = false;
    expect(await pedirTeste(app.pasta, 'furmark')).toEqual({ texto: ERRO_CHAVE_DESLIGADA, erro: true });
    app.chave.ligada = true;
    app.pararLog();
    // O arquivo do log fica velho (15 s sem mudar).
    const log = path.join(app.pasta, 'logs', 'bateria.CSV');
    const velho = new Date(Date.now() - 20_000);
    fs.utimesSync(log, velho, velho);
    expect(await pedirTeste(app.pasta, 'furmark')).toEqual({ texto: ERRO_LOG_PARADO, erro: true });
    expect(app.janelas).toHaveLength(0);
  });

  it('o app fecha: o ponte.json sai e o Claude ouve "Abra o Benchmaxxing"', async () => {
    const app = await abrirAppFalso();
    app.ponte.fechar();
    expect(await estado(app.pasta)).toMatchObject({ appAberto: false });
  });
});
