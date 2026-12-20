import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ERRO_AGUARDANDO,
  ERRO_CHAVE_DESLIGADA,
  ERRO_GPU_QUENTE,
  ERRO_JA_RODANDO,
  ERRO_LOG_PARADO,
  ERRO_LOG_SEM_TEMPERATURA,
  ERRO_NADA_PRA_CANCELAR,
  ERRO_OUTRO_TESTE,
  ERRO_SEM_FURMARK,
  ERRO_TESTE_NAO_PEDIVEL,
  type PedidoTeste,
  type RespostaPonte,
} from '../src/domain/mcp/bateria';
import {
  BOTOES_CONFIRMACAO,
  confirmarNaJanela,
  criarBateriaMcp,
  opcoesDaConfirmacao,
  pontosDoScores,
  TEXTO_CONFIRMACAO,
  type DepsBateriaMcp,
} from './bateriaMcp';
import type { ResultadoFurmark, ScoresDoFurmark } from './benchs';
import type { LogVisto } from './hwinfoLog';

const EXE = 'C:\\Program Files\\Geeks3D\\FurMark2_x64\\furmark.exe';
const SCORES: ScoresDoFurmark = {
  caminho: 'C:\\Program Files\\Geeks3D\\FurMark2_x64\\_scores.csv',
  nome: '_scores.csv',
  modificadoEm: '2026-12-19T12:00:00.000Z',
  tamanho: 100,
};

function adiado<T>() {
  let resolver!: (v: T) => void;
  const promessa = new Promise<T>((r) => (resolver = r));
  return { promessa, resolver };
}

function esperar(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** Espera a condição (as leituras do log são assíncronas). */
async function ate(condicao: () => boolean, limiteMs = 2000): Promise<void> {
  const fim = Date.now() + limiteMs;
  while (!condicao()) {
    if (Date.now() > fim) throw new Error('a condição não chegou');
    await esperar(5);
  }
}

/** Um app falso: a chave, o FurMark, o log, a janela e o FurMark rodando, todos controlados pelo teste. */
function appFalso(mudar: Partial<DepsBateriaMcp> = {}) {
  const s = {
    agora: 1_000_000,
    chave: true,
    furmark: EXE as string | null,
    ocupado: false,
    log: { gravando: true, atualizadoHaS: 1, tempGpu: 60, hotspot: 72, modificadoMs: 999_000, tamanho: 1000, dataHora: '19.12.2026 12:00:00.000' } as LogVisto,
    janelas: [] as { sinal: AbortSignal; responder: (rodar: boolean) => void }[],
    execucoes: [] as { sinal: AbortSignal; terminar: (r: ResultadoFurmark) => void }[],
    concluidos: [] as ScoresDoFurmark[],
    log_: [] as string[],
  };
  const deps: DepsBateriaMcp = {
    chaveLigada: () => s.chave,
    acharFurmark: () => s.furmark,
    furmarkOcupado: () => s.ocupado,
    verLog: async () => ({ ...s.log }),
    confirmar: (sinal) => {
      const { promessa, resolver } = adiado<boolean>();
      sinal.addEventListener('abort', () => resolver(false), { once: true });
      s.janelas.push({ sinal, responder: resolver });
      return promessa;
    },
    rodar: (_exe, sinal) => {
      const { promessa, resolver } = adiado<ResultadoFurmark>();
      sinal.addEventListener('abort', () => resolver({ ok: false, motivo: 'cancelado' }), { once: true });
      s.execucoes.push({ sinal, terminar: resolver });
      return promessa;
    },
    lerPontos: async () => ({ pontos: 12718, fpsMedio: 211 }),
    aoConcluir: (a) => s.concluidos.push(a),
    registrar: (m) => s.log_.push(m),
    agora: () => s.agora,
    novoId: () => 'pedido-1',
    intervaloMs: 5,
    esperaCancelarMs: 500,
    ...mudar,
  };
  const bateria = criarBateriaMcp(deps);
  return { s, bateria };
}

function dados(r: RespostaPonte): Record<string, unknown> {
  if (!r.ok) throw new Error(`esperava ok, veio: ${r.erro}`);
  return r.dados as Record<string, unknown>;
}

describe('v1.5.0: a janela de confirmação', () => {
  it('a pergunta do spec; Recusar é o padrão e o do Esc', () => {
    const o = opcoesDaConfirmacao(new AbortController().signal);
    expect(o.message).toBe('O Claude pediu pra rodar o FurMark 2 (60 s em tela cheia). Rodar agora?');
    expect(TEXTO_CONFIRMACAO).toBe(o.message);
    expect(o.buttons).toEqual([...BOTOES_CONFIRMACAO]);
    expect(o.buttons).toEqual(['Rodar', 'Recusar']);
    expect(o.defaultId).toBe(1);
    expect(o.cancelId).toBe(1);
    expect(o.detail).toContain('90 °C');
  });

  it('só o clique em Rodar roda; sem janela, ou fechada pelo cancelamento, não', async () => {
    const janela = { id: 1 };
    const sinal = new AbortController();
    const dono: unknown[] = [];
    const dialogo = (resposta: number) => ({
      showMessageBox: async (j: { id: number }) => {
        dono.push(j);
        return { response: resposta };
      },
    });
    expect(await confirmarNaJanela(dialogo(0), janela, sinal.signal)).toBe(true);
    expect(dono).toEqual([janela]);
    expect(await confirmarNaJanela(dialogo(1), janela, sinal.signal)).toBe(false);
    expect(await confirmarNaJanela(dialogo(0), null, sinal.signal)).toBe(false);
    sinal.abort();
    expect(await confirmarNaJanela(dialogo(0), janela, sinal.signal)).toBe(false);
  });
});

describe('v1.5.0: o condutor da bateria pelo Claude', () => {
  it('teste fora da lista: só o FurMark roda pelo Claude', async () => {
    const { bateria, s } = appFalso();
    expect(await bateria.tratar({ acao: 'pedir', teste: 'cpuz' })).toEqual({ ok: false, erro: ERRO_TESTE_NAO_PEDIVEL });
    expect(await bateria.tratar({ acao: 'pedir', teste: '' })).toEqual({ ok: false, erro: ERRO_TESTE_NAO_PEDIVEL });
    expect(s.janelas).toHaveLength(0);
  });

  it('chave desligada: recusado, sem janela', async () => {
    const { bateria, s } = appFalso();
    s.chave = false;
    expect(await bateria.tratar({ acao: 'pedir', teste: 'furmark' })).toEqual({ ok: false, erro: ERRO_CHAVE_DESLIGADA });
    expect(s.janelas).toHaveLength(0);
    expect(bateria.pedidoAtual()).toBeNull();
  });

  it('sem FurMark, log parado ou sem temperatura, FurMark do botão rodando: recusado, sem janela', async () => {
    const { bateria, s } = appFalso();
    s.furmark = null;
    expect(await bateria.tratar({ acao: 'pedir', teste: 'furmark' })).toEqual({ ok: false, erro: ERRO_SEM_FURMARK });
    s.furmark = EXE;
    s.log = { ...s.log, gravando: false };
    expect(await bateria.tratar({ acao: 'pedir', teste: 'furmark' })).toEqual({ ok: false, erro: ERRO_LOG_PARADO });
    s.log = { ...s.log, gravando: true, tempGpu: null, hotspot: null };
    expect(await bateria.tratar({ acao: 'pedir', teste: 'furmark' })).toEqual({ ok: false, erro: ERRO_LOG_SEM_TEMPERATURA });
    s.log = { ...s.log, tempGpu: 50 };
    s.ocupado = true;
    expect(await bateria.tratar({ acao: 'pedir', teste: 'furmark' })).toEqual({ ok: false, erro: ERRO_JA_RODANDO });
    expect(s.janelas).toHaveLength(0);
  });

  it('o estado: a chave, o FurMark, o log e o pedido (null antes do primeiro)', async () => {
    const { bateria } = appFalso();
    expect(dados(await bateria.tratar({ acao: 'estado' }))).toEqual({
      chaveLigada: true,
      furmarkInstalado: true,
      log: { gravando: true, atualizadoHaS: 1, tempGpu: 60, hotspot: 72 },
      pedido: null,
    });
  });

  it('pedir → aguardando → Recusar: recusado, nada roda', async () => {
    const { bateria, s } = appFalso();
    expect(dados(await bateria.tratar({ acao: 'pedir', teste: 'furmark' }))).toEqual({
      pedido: 'pedido-1',
      estado: 'aguardando-confirmacao',
    });
    expect(s.janelas).toHaveLength(1);
    // Outro pedido com a janela aberta: recusado.
    expect(await bateria.tratar({ acao: 'pedir', teste: 'furmark' })).toEqual({ ok: false, erro: ERRO_AGUARDANDO });
    s.janelas[0]?.responder(false);
    await bateria.fimDoPedido();
    expect(bateria.pedidoAtual()?.estado).toBe('recusado');
    expect(s.execucoes).toHaveLength(0);
  });

  it('pedir → Rodar → rodando com a temperatura → concluído com os pontos; a tela fica sabendo', async () => {
    const { bateria, s } = appFalso();
    await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
    s.janelas[0]?.responder(true);
    await ate(() => s.execucoes.length === 1);
    expect(bateria.pedidoAtual()).toMatchObject({ estado: 'rodando', tempGpu: 60, hotspot: 72 });
    // Uma linha nova no log (o arquivo mudou): a temperatura do pedido acompanha.
    s.log = { ...s.log, tempGpu: 74, hotspot: 88, tamanho: 1100, modificadoMs: s.agora, dataHora: '19.12.2026 12:00:02.000' };
    await ate(() => bateria.pedidoAtual()?.tempGpu === 74);
    expect(await bateria.tratar({ acao: 'pedir', teste: 'furmark' })).toEqual({ ok: false, erro: ERRO_JA_RODANDO });
    s.execucoes[0]?.terminar({ ok: true, arquivo: SCORES });
    await bateria.fimDoPedido();
    expect(bateria.pedidoAtual()).toMatchObject({ estado: 'concluido', pontos: 12718, fpsMedio: 211 });
    expect(s.concluidos).toEqual([SCORES]);
    expect(s.log_.join('\n')).not.toContain('Program Files');
  });

  it('parada por temperatura: a GPU chega a 90 °C, o FurMark é fechado (a árvore) e o estado diz o valor', async () => {
    const { bateria, s } = appFalso();
    await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
    s.janelas[0]?.responder(true);
    await ate(() => s.execucoes.length === 1);
    s.log = { ...s.log, tempGpu: 91, hotspot: 99, tamanho: 2000, modificadoMs: s.agora, dataHora: '19.12.2026 12:00:02.000' };
    await bateria.fimDoPedido();
    expect(s.execucoes[0]?.sinal.aborted).toBe(true);
    const p = bateria.pedidoAtual() as PedidoTeste;
    expect(p).toMatchObject({ estado: 'parado-temperatura', tempGpu: 91, hotspot: 99 });
    expect(p.motivo).toContain('91 °C');
    expect(s.concluidos).toHaveLength(0);
  });

  it('parada pelo hotspot a 105 °C', async () => {
    const { bateria, s } = appFalso();
    await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
    s.janelas[0]?.responder(true);
    await ate(() => s.execucoes.length === 1);
    s.log = { ...s.log, tempGpu: 80, hotspot: 106, tamanho: 2000, dataHora: '19.12.2026 12:00:02.000' };
    await bateria.fimDoPedido();
    expect(bateria.pedidoAtual()?.estado).toBe('parado-temperatura');
    expect(bateria.pedidoAtual()?.motivo).toContain('hotspot');
  });

  it('log parado por 15 s durante o teste: o FurMark para (sem temperatura não tem como vigiar)', async () => {
    const { bateria, s } = appFalso();
    await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
    s.janelas[0]?.responder(true);
    await ate(() => s.execucoes.length === 1);
    // O arquivo não muda mais; o relógio anda 10 s: ainda roda.
    s.agora += 10_000;
    await esperar(40);
    expect(bateria.pedidoAtual()?.estado).toBe('rodando');
    // 16 s depois da última linha (a de 999_000, 1 s antes do início): para.
    s.agora += 6_000;
    await bateria.fimDoPedido();
    expect(bateria.pedidoAtual()).toMatchObject({ estado: 'parado-log' });
    expect(bateria.pedidoAtual()?.motivo).toContain('log do HWiNFO parou');
  });

  it('linha nova sem a temperatura não conta como leitura: o log conta como parado', async () => {
    const { bateria, s } = appFalso();
    await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
    s.janelas[0]?.responder(true);
    await ate(() => s.execucoes.length === 1);
    s.log = { ...s.log, tempGpu: null, hotspot: null, tamanho: 5000, dataHora: '19.12.2026 12:00:02.000' };
    s.agora += 16_000;
    await bateria.fimDoPedido();
    expect(bateria.pedidoAtual()?.estado).toBe('parado-log');
  });

  it('cancelar com a janela aberta: a janela fecha e o pedido fica cancelado', async () => {
    const { bateria, s } = appFalso();
    await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
    expect(dados(await bateria.tratar({ acao: 'cancelar' }))).toEqual({ pedido: 'pedido-1', estado: 'cancelado' });
    expect(s.janelas[0]?.sinal.aborted).toBe(true);
    await bateria.fimDoPedido();
    expect(bateria.pedidoAtual()?.estado).toBe('cancelado');
    expect(s.execucoes).toHaveLength(0);
  });

  it('cancelar rodando: mata o FurMark e responde cancelado; sem nada em andamento, a frase', async () => {
    const { bateria, s } = appFalso();
    expect(await bateria.tratar({ acao: 'cancelar' })).toEqual({ ok: false, erro: ERRO_NADA_PRA_CANCELAR });
    await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
    s.janelas[0]?.responder(true);
    await ate(() => s.execucoes.length === 1);
    expect(dados(await bateria.tratar({ acao: 'cancelar' }))).toEqual({ pedido: 'pedido-1', estado: 'cancelado' });
    expect(s.execucoes[0]?.sinal.aborted).toBe(true);
    expect(await bateria.tratar({ acao: 'cancelar' })).toEqual({ ok: false, erro: ERRO_NADA_PRA_CANCELAR });
  });

  it('a chave desligada com a janela aberta: a janela fecha e o pedido fica cancelado', async () => {
    const { bateria, s } = appFalso();
    await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
    s.chave = false;
    await bateria.chaveDesligada();
    expect(s.janelas[0]?.sinal.aborted).toBe(true);
    await bateria.fimDoPedido();
    expect(bateria.pedidoAtual()?.estado).toBe('cancelado');
    expect(s.execucoes).toHaveLength(0);
  });

  it('a chave desligada com o FurMark rodando: o FurMark é fechado e o pedido fica cancelado; sem nada em andamento, nada muda', async () => {
    const { bateria, s } = appFalso();
    await bateria.chaveDesligada();
    expect(bateria.pedidoAtual()).toBeNull();
    await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
    s.janelas[0]?.responder(true);
    await ate(() => s.execucoes.length === 1);
    s.chave = false;
    await bateria.chaveDesligada();
    expect(s.execucoes[0]?.sinal.aborted).toBe(true);
    await bateria.fimDoPedido();
    expect(bateria.pedidoAtual()?.estado).toBe('cancelado');
  });

  it('o botão do app pegou a vez durante a janela: erro, nada roda pelo Claude', async () => {
    const { bateria, s } = appFalso({ rodar: () => null });
    await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
    s.janelas[0]?.responder(true);
    await bateria.fimDoPedido();
    expect(bateria.pedidoAtual()).toMatchObject({ estado: 'erro', motivo: ERRO_JA_RODANDO });
  });

  it('a chave desligada durante a janela: depois do Rodar, não roda', async () => {
    const { bateria, s } = appFalso();
    await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
    s.chave = false;
    s.janelas[0]?.responder(true);
    await bateria.fimDoPedido();
    expect(bateria.pedidoAtual()).toMatchObject({ estado: 'erro', motivo: ERRO_CHAVE_DESLIGADA });
    expect(s.execucoes).toHaveLength(0);
  });

  it('o FurMark fechou sem pontuação, ou passou do tempo: erro com a frase', async () => {
    for (const motivo of ['falhou', 'tempo'] as const) {
      const { bateria, s } = appFalso();
      await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
      s.janelas[0]?.responder(true);
      await ate(() => s.execucoes.length === 1);
      s.execucoes[0]?.terminar({ ok: false, motivo });
      await bateria.fimDoPedido();
      expect(bateria.pedidoAtual()?.estado).toBe('erro');
    }
  });

  it('a janela que falhou conta como recusada; quem atende nunca lança', async () => {
    const { bateria } = appFalso({ confirmar: async () => Promise.reject(new Error('x')) });
    await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
    await bateria.fimDoPedido();
    expect(bateria.pedidoAtual()?.estado).toBe('recusado');
    const quebrado = appFalso({ verLog: async () => Promise.reject(new Error('disco')) });
    const r = await quebrado.bateria.tratar({ acao: 'estado' });
    expect(r.ok).toBe(false);
  });

  it('o app fechando: fecha a janela de confirmação', async () => {
    const { bateria, s } = appFalso();
    await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
    bateria.encerrar();
    await bateria.fimDoPedido();
    expect(s.janelas[0]?.sinal.aborted).toBe(true);
    expect(bateria.pedidoAtual()?.estado).toBe('cancelado');
  });
});

describe('v1.5.0: as corridas e as recusas da revisão', () => {
  it('cancelar durante a conferência depois do Rodar: o FurMark nem abre e o pedido fica cancelado', async () => {
    let travar = false;
    const conferencia = adiado<void>();
    const { bateria, s } = appFalso({
      verLog: async () => {
        if (travar) await conferencia.promessa;
        return { ...s.log };
      },
    });
    await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
    travar = true;
    s.janelas[0]?.responder(true);
    await esperar(10);
    expect(dados(await bateria.tratar({ acao: 'cancelar' }))).toEqual({ pedido: 'pedido-1', estado: 'cancelado' });
    conferencia.resolver();
    await bateria.fimDoPedido();
    expect(s.execucoes).toHaveLength(0);
    expect(bateria.pedidoAtual()?.estado).toBe('cancelado');
  });

  it('pedido novo enquanto a janela cancelada ainda fecha: recusado; o fluxo velho nunca mexe no pedido novo', async () => {
    let n = 0;
    const atrasadas: (() => void)[] = [];
    const { bateria, s } = appFalso({
      novoId: () => `pedido-${++n}`,
      // A janela abortada demora pra resolver (a caixa nativa fechando).
      confirmar: (sinal) => {
        const { promessa, resolver } = adiado<boolean>();
        sinal.addEventListener('abort', () => atrasadas.push(() => resolver(false)), { once: true });
        s.janelas.push({ sinal, responder: resolver });
        return promessa;
      },
    });
    await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
    expect(dados(await bateria.tratar({ acao: 'cancelar' }))).toMatchObject({ estado: 'cancelado' });
    // A janela velha ainda não fechou: o pedido novo espera.
    expect(await bateria.tratar({ acao: 'pedir', teste: 'furmark' })).toEqual({ ok: false, erro: ERRO_AGUARDANDO });
    for (const a of atrasadas.splice(0)) a();
    await bateria.fimDoPedido();
    expect(dados(await bateria.tratar({ acao: 'pedir', teste: 'furmark' }))).toEqual({
      pedido: 'pedido-2',
      estado: 'aguardando-confirmacao',
    });
    s.janelas[1]?.responder(true);
    await ate(() => s.execucoes.length === 1);
    expect(bateria.pedidoAtual()).toMatchObject({ id: 'pedido-2', estado: 'rodando' });
    s.execucoes[0]?.terminar({ ok: true, arquivo: SCORES });
    await bateria.fimDoPedido();
    expect(bateria.pedidoAtual()).toMatchObject({ id: 'pedido-2', estado: 'concluido', pontos: 12718 });
  });

  it('a leitura do log presa durante o teste (unidade de rede): a regra dos 15 s sem leitura vale do mesmo jeito', async () => {
    let prender = false;
    const presa = adiado<void>();
    const { bateria, s } = appFalso({
      verLog: async () => {
        if (prender) await presa.promessa;
        return { ...s.log };
      },
    });
    await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
    s.janelas[0]?.responder(true);
    await ate(() => s.execucoes.length === 1);
    prender = true;
    await esperar(20);
    s.agora += 60_000;
    await ate(() => s.execucoes[0]?.sinal.aborted === true);
    await bateria.fimDoPedido();
    expect(bateria.pedidoAtual()?.estado).toBe('parado-log');
    presa.resolver();
  });

  it('a GPU já perto do limite: recusado antes da janela; esquentou durante a janela: não roda depois do Rodar', async () => {
    const { bateria, s } = appFalso();
    s.log = { ...s.log, tempGpu: 92, hotspot: 106 };
    expect(await bateria.tratar({ acao: 'pedir', teste: 'furmark' })).toEqual({ ok: false, erro: ERRO_GPU_QUENTE });
    expect(s.janelas).toHaveLength(0);
    s.log = { ...s.log, tempGpu: 60, hotspot: 72 };
    await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
    s.log = { ...s.log, tempGpu: 88 };
    s.janelas[0]?.responder(true);
    await bateria.fimDoPedido();
    expect(bateria.pedidoAtual()).toMatchObject({ estado: 'erro', motivo: ERRO_GPU_QUENTE });
    expect(s.execucoes).toHaveLength(0);
  });

  it('a bateria do Blender rodando pelo app: recusado antes da janela, e depois do Rodar também', async () => {
    let blender = true;
    const { bateria, s } = appFalso({ outroTesteRodando: () => blender });
    expect(await bateria.tratar({ acao: 'pedir', teste: 'furmark' })).toEqual({ ok: false, erro: ERRO_OUTRO_TESTE });
    expect(s.janelas).toHaveLength(0);
    blender = false;
    await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
    blender = true;
    s.janelas[0]?.responder(true);
    await bateria.fimDoPedido();
    expect(bateria.pedidoAtual()).toMatchObject({ estado: 'erro', motivo: ERRO_OUTRO_TESTE });
    expect(s.execucoes).toHaveLength(0);
  });
});

describe('v1.5.0: a segunda revisão (a vigia e a leitura do estado)', () => {
  it('o arquivo cresce mas a última linha lida é a mesma (a data e a hora não mudam): não é leitura nova, e o log parado vale', async () => {
    const { bateria, s } = appFalso();
    await bateria.tratar({ acao: 'pedir', teste: 'furmark' });
    s.janelas[0]?.responder(true);
    await ate(() => s.execucoes.length === 1);
    // O arquivo muda a cada leitura, sempre com a mesma última linha (a de antes do início).
    for (let i = 1; i <= 8; i++) {
      s.log = { ...s.log, tamanho: 1000 + i * 100, modificadoMs: s.agora };
      s.agora += 2_000;
      await esperar(15);
    }
    await bateria.fimDoPedido();
    expect(bateria.pedidoAtual()).toMatchObject({ estado: 'parado-log' });
  });

  it('estado com a leitura do log presa: os estado seguintes esperam a mesma leitura (não acumulam outras)', async () => {
    let chamadas = 0;
    const presa = adiado<void>();
    const { bateria, s } = appFalso({
      verLog: async () => {
        chamadas++;
        await presa.promessa;
        return { ...s.log };
      },
    });
    const respostas = [bateria.tratar({ acao: 'estado' }), bateria.tratar({ acao: 'estado' }), bateria.tratar({ acao: 'estado' })];
    await esperar(10);
    expect(chamadas).toBe(1);
    presa.resolver();
    for (const r of await Promise.all(respostas)) expect(dados(r)).toMatchObject({ log: { gravando: true, tempGpu: 60 } });
    // Depois que voltou, o próximo estado lê de novo.
    await bateria.tratar({ acao: 'estado' });
    expect(chamadas).toBe(2);
  });
});

describe('v1.5.0: a pontuação do _scores.csv', () => {
  const pastas: string[] = [];
  afterEach(() => {
    for (const p of pastas.splice(0)) fs.rmSync(p, { recursive: true, force: true });
  });

  it('a última linha, pelo importador de sempre; arquivo que não é do FurMark: null', async () => {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmaxxing scores-'));
    pastas.push(pasta);
    const scores = path.join(pasta, '_scores.csv');
    fs.copyFileSync(path.join(import.meta.dirname, '..', 'src', 'domain', 'importar', 'fixtures', 'furmark-_scores.csv'), scores);
    const lido = await pontosDoScores(scores);
    expect(lido.pontos).toBeGreaterThan(0);
    expect(lido.fpsMedio).toBeGreaterThan(0);
    fs.writeFileSync(scores, 'nada a ver');
    expect(await pontosDoScores(scores)).toEqual({ pontos: null, fpsMedio: null });
  });
});
