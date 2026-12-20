/**
 * v1.5.0: o lado do app do MCP que conduz a bateria. Atende as ações que chegam pelo pipe
 * (`ponteMcp.ts`): o estado, o pedido de teste e o cancelamento. Só o FurMark 2 roda pelo Claude, com
 * o caminho e os argumentos fixos de `benchs.ts`, e só depois de três camadas: a permissão do próprio
 * Claude, a chave "O Claude pode pedir testes" (perfil, desligada por padrão) e o clique em Rodar na
 * janela do app (Recusar é o padrão e o Esc). Durante o teste, lê o log do HWiNFO a cada 2 s e fecha o
 * FurMark (mata a árvore) por temperatura ou pelo log parado (`decidirParada`).
 * Sem `import` de 'electron', pra rodar no Vitest: a janela de confirmação, o FurMark, o log e o relógio
 * entram por parâmetro (o main.ts passa os de verdade). O log do app não leva caminho.
 */
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import { lerFurmark } from '../src/domain/importar/furmark';
import {
  avancarPedido,
  decidirParada,
  ehTestePedivel,
  ERRO_AGUARDANDO,
  ERRO_CHAVE_DESLIGADA,
  ERRO_FURMARK_FALHOU,
  ERRO_FURMARK_TEMPO,
  ERRO_INTERNO_PONTE,
  ERRO_JA_RODANDO,
  ERRO_NADA_PRA_CANCELAR,
  ERRO_OUTRO_TESTE,
  ERRO_SEM_FURMARK,
  ERRO_TESTE_NAO_PEDIVEL,
  INTERVALO_VIGIA_MS,
  LIMITE_HOTSPOT_C,
  LIMITE_TEMP_GPU_C,
  motivoDaRecusa,
  novoPedido,
  pedidoTerminou,
  temTemperatura,
  type EstadoBateriaApp,
  type EventoPedido,
  type Parada,
  type PedidoPonte,
  type PedidoTeste,
  type RespostaPonte,
} from '../src/domain/mcp/bateria';
import type { ResultadoFurmark, ScoresDoFurmark } from './benchs';
import type { LogVisto } from './hwinfoLog';

/* ------------------------------------------------------------------ */
/* A janela de confirmação                                             */
/* ------------------------------------------------------------------ */

export const TEXTO_CONFIRMACAO = 'O Claude pediu pra rodar o FurMark 2 (60 s em tela cheia). Rodar agora?';
export const DETALHE_CONFIRMACAO = `O app lê o log do HWiNFO a cada ${INTERVALO_VIGIA_MS / 1000} s e fecha o FurMark sozinho se a placa de vídeo chegar a ${LIMITE_TEMP_GPU_C} °C (ou o hotspot a ${LIMITE_HOTSPOT_C} °C), ou se o log parar. Deixe o PC parado até o FurMark fechar.`;
/** Rodar é o 0; Recusar, o 1, é o padrão (Enter) e o do Esc. */
export const BOTOES_CONFIRMACAO = ['Rodar', 'Recusar'] as const;

/** As opções do `dialog.showMessageBox` (a forma do Electron, sem importar o Electron). */
export interface OpcoesConfirmacao {
  type: 'question';
  title: string;
  message: string;
  detail: string;
  buttons: string[];
  defaultId: number;
  cancelId: number;
  noLink: true;
  signal: AbortSignal;
}

/** O `dialog` do Electron, só a parte usada (a janela do app é a dona da caixa). */
export interface DialogoConfirmacao<J> {
  showMessageBox(janela: J, opcoes: OpcoesConfirmacao): Promise<{ response: number }>;
}

export function opcoesDaConfirmacao(sinal: AbortSignal): OpcoesConfirmacao {
  return {
    type: 'question',
    title: 'Benchmaxxing',
    message: TEXTO_CONFIRMACAO,
    detail: DETALHE_CONFIRMACAO,
    buttons: [...BOTOES_CONFIRMACAO],
    defaultId: 1,
    cancelId: 1,
    noLink: true,
    signal: sinal,
  };
}

/**
 * A janela nativa de confirmação, com a janela do app como dona. Sem janela, ou fechada pelo
 * cancelamento (`sinal`): não roda. Só o clique em Rodar devolve true.
 */
export async function confirmarNaJanela<J>(dialogo: DialogoConfirmacao<J>, janela: J | null, sinal: AbortSignal): Promise<boolean> {
  if (janela === null || sinal.aborted) return false;
  const { response } = await dialogo.showMessageBox(janela, opcoesDaConfirmacao(sinal));
  return response === 0 && !sinal.aborted;
}

/* ------------------------------------------------------------------ */
/* A pontuação do _scores.csv                                          */
/* ------------------------------------------------------------------ */

/** O `_scores.csv` passa disto: não é o do FurMark (cada teste é uma linha curta). */
const LIMITE_SCORES_BYTES = 10 * 1024 * 1024;

/** A pontuação e o FPS médio da última linha do `_scores.csv` (o importador de sempre). */
export async function pontosDoScores(caminho: string): Promise<{ pontos: number | null; fpsMedio: number | null }> {
  const info = await fs.promises.stat(caminho);
  if (!info.isFile() || info.size > LIMITE_SCORES_BYTES) return { pontos: null, fpsMedio: null };
  const lido = lerFurmark(new Uint8Array(await fs.promises.readFile(caminho)), '_scores.csv');
  if (!lido.ok) return { pontos: null, fpsMedio: null };
  return { pontos: lido.valores.pontos ?? null, fpsMedio: lido.valores.fpsMedio ?? null };
}

/* ------------------------------------------------------------------ */
/* O condutor                                                          */
/* ------------------------------------------------------------------ */

export interface DepsBateriaMcp {
  /** A chave "O Claude pode pedir testes" do perfil (lida a cada pedido). */
  chaveLigada(): boolean;
  /** O FurMark 2 da lista fixa de `benchs.ts`, ou null. */
  acharFurmark(): string | null;
  /** O FurMark já está rodando pelo botão do app? */
  furmarkOcupado(): boolean;
  /** Outro teste do app carregando a GPU (a bateria do Blender rodando)? Padrão: nenhum. */
  outroTesteRodando?(): boolean;
  /** O log do HWiNFO agora (`verLogHwinfo` com a pasta do perfil). */
  verLog(agoraMs: number): Promise<LogVisto>;
  /** A janela de confirmação; `sinal` fecha a janela (cancelar_teste). */
  confirmar(sinal: AbortSignal): Promise<boolean>;
  /**
   * Roda o FurMark (`rodarFurmark` com a vez do botão do app); null = o botão do app pegou a vez antes.
   * `sinal` mata a árvore do processo.
   */
  rodar(exe: string, sinal: AbortSignal): Promise<ResultadoFurmark> | null;
  /** A pontuação do `_scores.csv` do fim (padrão: `pontosDoScores`). */
  lerPontos?(arquivo: ScoresDoFurmark): Promise<{ pontos: number | null; fpsMedio: number | null }>;
  /** Concluído: o app avisa a tela (a Nova rodada aberta no FurMark pega o resultado). */
  aoConcluir?(arquivo: ScoresDoFurmark): void;
  registrar(mensagem: string): void;
  agora?(): number;
  novoId?(): string;
  /** De quanto em quanto tempo ler o log durante o teste (padrão: `INTERVALO_VIGIA_MS`). */
  intervaloMs?: number;
  /** Quanto o `cancelar` espera o FurMark fechar antes de responder (padrão 5 s). */
  esperaCancelarMs?: number;
}

export interface BateriaMcp {
  /** Atende uma ação do pipe (nunca lança: o erro vira a frase). */
  tratar(pedido: PedidoPonte): Promise<RespostaPonte>;
  estado(): Promise<EstadoBateriaApp>;
  /** O pedido mais novo (o em andamento, ou o último que terminou). */
  pedidoAtual(): PedidoTeste | null;
  /** O fluxo do pedido em andamento (resolve quando ele termina; já terminado, na hora). */
  fimDoPedido(): Promise<void>;
  /** O app está fechando: fecha a janela de confirmação e para o FurMark pedido pelo Claude. */
  encerrar(): void;
  /**
   * A pessoa desligou "O Claude pode pedir testes": cancela o pedido em andamento (a janela fecha ou o
   * FurMark é fechado), como o cancelar_teste. Sem nada em andamento, não faz nada.
   */
  chaveDesligada(): Promise<void>;
}

function esperar(ms: number): Promise<void> {
  return new Promise((pronto) => setTimeout(pronto, ms));
}

function erro(frase: string): RespostaPonte {
  return { ok: false, erro: frase };
}

export function criarBateriaMcp(deps: DepsBateriaMcp): BateriaMcp {
  const agora = deps.agora ?? (() => Date.now());
  const novoId = deps.novoId ?? (() => randomUUID());
  const intervalo = deps.intervaloMs ?? INTERVALO_VIGIA_MS;
  const lerPontos = deps.lerPontos ?? ((a: ScoresDoFurmark) => pontosDoScores(a.caminho));

  let pedido: PedidoTeste | null = null;
  let controle: AbortController | null = null;
  let fluxo: Promise<void> = Promise.resolve();
  /** Um pedido entre o "pedir" e a janela abrir (as conferências esperam o disco): o segundo é recusado. */
  let conferindo = false;
  /**
   * O fluxo do último pedido ainda não terminou (a janela cancelada ainda fechando, o FurMark ainda
   * morrendo): um pedido novo é recusado até ele terminar, mesmo com o anterior já num estado final.
   */
  let fluxoVivo = false;
  const outroTesteRodando = () => deps.outroTesteRodando?.() === true;

  /** Muda o pedido `alvo` (pelo id): o fluxo de um pedido antigo nunca mexe no pedido novo. */
  function mudar(alvo: string, e: EventoPedido): void {
    if (pedido && pedido.id === alvo) pedido = avancarPedido(pedido, e, new Date(agora()));
  }

  function emAndamento(): PedidoTeste | null {
    return pedido && !pedidoTerminou(pedido) ? pedido : null;
  }

  /**
   * A leitura do log do `estado` em andamento: os `estado` que chegam enquanto ela não volta usam a mesma
   * (o Claude consulta o estado em sequência; com a pasta do log numa unidade de rede que trava, as
   * leituras não se acumulam).
   */
  let logDoEstado: Promise<LogVisto> | null = null;

  async function estado(): Promise<EstadoBateriaApp> {
    if (!logDoEstado) {
      const lendo = deps.verLog(agora());
      logDoEstado = lendo;
      const soltar = () => {
        if (logDoEstado === lendo) logDoEstado = null;
      };
      lendo.then(soltar, soltar);
    }
    const log = await logDoEstado;
    return {
      chaveLigada: deps.chaveLigada(),
      furmarkInstalado: deps.acharFurmark() !== null,
      log: { gravando: log.gravando, atualizadoHaS: log.atualizadoHaS, tempGpu: log.tempGpu, hotspot: log.hotspot },
      pedido,
    };
  }

  /** Vigia o log durante o FurMark: devolve a parada (quando houver) e a função que para de vigiar. */
  function vigiar(meu: string, log: LogVisto, sinal: AbortController): { parada: () => Parada | null; parar: () => void } {
    let parada: Parada | null = null;
    let ultimaLeituraMs = Math.min(agora(), log.modificadoMs ?? agora());
    let anterior = { modificadoMs: log.modificadoMs, tamanho: log.tamanho, dataHora: log.dataHora };
    let lendo = false;
    const parar = (decidida: Parada) => {
      parada = decidida;
      deps.registrar(
        decidida.motivo === 'temperatura'
          ? `mcp: FurMark 2 parado por temperatura (GPU ${decidida.tempGpu ?? '-'} °C, hotspot ${decidida.hotspot ?? '-'} °C)`
          : 'mcp: FurMark 2 parado (o log do HWiNFO parou)',
      );
      sinal.abort();
    };
    const relogio = setInterval(() => {
      if (parada || sinal.signal.aborted) return;
      if (lendo) {
        // A leitura anterior ainda presa no disco (uma unidade de rede, por exemplo): o tempo sem leitura
        // conta do mesmo jeito, e a regra do log parado vale.
        const semLeitura = decidirParada(null, ultimaLeituraMs, agora());
        if (semLeitura) parar(semLeitura);
        return;
      }
      lendo = true;
      void (async () => {
        let leitura: { tempGpu: number | null; hotspot: number | null } | null = null;
        try {
          const visto = await deps.verLog(agora());
          // Linha nova: o arquivo mudou (data ou tamanho), a última linha é outra (a data e a hora dela
          // mudaram: o arquivo crescendo com a mesma última linha lida não é leitura nova) e tem temperatura.
          const mudou = visto.modificadoMs !== anterior.modificadoMs || visto.tamanho !== anterior.tamanho;
          const outraLinha = visto.dataHora !== null && visto.dataHora !== anterior.dataHora;
          anterior = { modificadoMs: visto.modificadoMs, tamanho: visto.tamanho, dataHora: visto.dataHora ?? anterior.dataHora };
          if (mudou && outraLinha && temTemperatura(visto)) leitura = { tempGpu: visto.tempGpu, hotspot: visto.hotspot };
        } catch {
          // Leitura que falhou conta como sem linha nova.
        }
        try {
          if (parada || sinal.signal.aborted) return;
          if (leitura) {
            ultimaLeituraMs = agora();
            mudar(meu, { tipo: 'leitura', ...leitura });
          }
          const decidida = decidirParada(leitura, ultimaLeituraMs, agora());
          if (decidida) parar(decidida);
        } finally {
          lendo = false;
        }
      })();
    }, intervalo);
    return { parada: () => parada, parar: () => clearInterval(relogio) };
  }

  /** Do clique na janela até o FurMark fechar (só mexe no pedido `meu`). Nunca lança. */
  async function conduzir(meu: string, sinal: AbortController): Promise<void> {
    // A janela que falhou conta como recusada.
    const confirmou = await deps.confirmar(sinal.signal).catch(() => false);
    if (sinal.signal.aborted) {
      mudar(meu, { tipo: 'cancelado' });
      return;
    }
    if (!confirmou) {
      deps.registrar('mcp: o pedido do FurMark 2 foi recusado na janela');
      mudar(meu, { tipo: 'recusado' });
      return;
    }
    // A janela pode ter ficado aberta um tempo: confere tudo de novo antes de rodar.
    const exe = deps.acharFurmark();
    const log = await deps.verLog(agora()).catch(() => null);
    // Cancelado durante a conferência (cancelar_teste ou o app fechando): não abre o FurMark.
    if (sinal.signal.aborted) {
      mudar(meu, { tipo: 'cancelado' });
      return;
    }
    const recusa = log
      ? motivoDaRecusa({
          chaveLigada: deps.chaveLigada(),
          pedidoEmAndamento: null,
          furmarkOcupado: deps.furmarkOcupado(),
          outroTesteRodando: outroTesteRodando(),
          furmarkInstalado: exe !== null,
          log,
        })
      : ERRO_FURMARK_FALHOU;
    if (recusa || !exe || !log) {
      deps.registrar('mcp: o FurMark 2 não começou (mudou algo durante a confirmação)');
      mudar(meu, { tipo: 'erro', motivo: recusa ?? ERRO_SEM_FURMARK });
      return;
    }
    const execucao = deps.rodar(exe, sinal.signal);
    if (!execucao) {
      mudar(meu, { tipo: 'erro', motivo: ERRO_JA_RODANDO });
      return;
    }
    deps.registrar('mcp: FurMark 2 aberto pelo pedido do Claude');
    mudar(meu, { tipo: 'confirmado' });
    mudar(meu, { tipo: 'leitura', tempGpu: log.tempGpu, hotspot: log.hotspot });
    const vigia = vigiar(meu, log, sinal);
    let fim: ResultadoFurmark;
    try {
      fim = await execucao;
    } catch {
      fim = { ok: false, motivo: 'falhou' };
    } finally {
      vigia.parar();
    }
    const parada = vigia.parada();
    if (parada) {
      mudar(meu, { tipo: 'parado', parada });
      return;
    }
    if (fim.ok) {
      const pontos = await lerPontos(fim.arquivo).catch(() => ({ pontos: null, fpsMedio: null }));
      mudar(meu, { tipo: 'concluido', pontos: pontos.pontos, fpsMedio: pontos.fpsMedio });
      deps.registrar('mcp: FurMark 2 pedido pelo Claude concluído');
      try {
        deps.aoConcluir?.(fim.arquivo);
      } catch {
        // Avisar a tela é extra: o resultado fica no estado e na procura de arquivos de hoje.
      }
      return;
    }
    deps.registrar(`mcp: FurMark 2 pedido pelo Claude terminou sem pontuação (${fim.motivo})`);
    if (fim.motivo === 'cancelado') mudar(meu, { tipo: 'cancelado' });
    else if (fim.motivo === 'tempo') mudar(meu, { tipo: 'erro', motivo: ERRO_FURMARK_TEMPO });
    else mudar(meu, { tipo: 'erro', motivo: fim.motivo === 'sem-furmark' ? ERRO_SEM_FURMARK : ERRO_FURMARK_FALHOU });
  }

  async function pedir(teste: string): Promise<RespostaPonte> {
    if (!ehTestePedivel(teste)) return erro(ERRO_TESTE_NAO_PEDIVEL);
    // As recusas que não precisam do disco saem antes (e um segundo pedido no meio das conferências também),
    // na mesma ordem do `motivoDaRecusa`.
    const andamento = emAndamento();
    const rapida = !deps.chaveLigada()
      ? ERRO_CHAVE_DESLIGADA
      : conferindo || andamento?.estado === 'aguardando-confirmacao'
        ? ERRO_AGUARDANDO
        : andamento || deps.furmarkOcupado()
          ? ERRO_JA_RODANDO
          : fluxoVivo
            ? ERRO_AGUARDANDO
            : outroTesteRodando()
              ? ERRO_OUTRO_TESTE
              : null;
    if (rapida) {
      deps.registrar('mcp: pedido do Claude recusado antes da janela');
      return erro(rapida);
    }
    conferindo = true;
    try {
      const exe = deps.acharFurmark();
      const log = await deps.verLog(agora());
      const recusa = motivoDaRecusa({
        chaveLigada: deps.chaveLigada(),
        pedidoEmAndamento: emAndamento(),
        furmarkOcupado: deps.furmarkOcupado(),
        outroTesteRodando: outroTesteRodando(),
        furmarkInstalado: exe !== null,
        log,
      });
      if (recusa) {
        deps.registrar('mcp: pedido do Claude recusado antes da janela');
        return erro(recusa);
      }
      const novo = novoPedido(novoId(), teste, new Date(agora()));
      pedido = novo;
      const sinal = new AbortController();
      controle = sinal;
      deps.registrar('mcp: o Claude pediu o FurMark 2 (janela de confirmação aberta)');
      fluxoVivo = true;
      fluxo = conduzir(novo.id, sinal)
        .catch(() => {
          mudar(novo.id, { tipo: 'erro', motivo: ERRO_FURMARK_FALHOU });
        })
        .finally(() => {
          fluxoVivo = false;
        });
      return { ok: true, dados: { pedido: novo.id, estado: novo.estado } };
    } finally {
      conferindo = false;
    }
  }

  async function cancelar(origem: 'claude' | 'chave' = 'claude'): Promise<RespostaPonte> {
    const atual = emAndamento();
    if (!atual || !controle) return erro(ERRO_NADA_PRA_CANCELAR);
    deps.registrar(origem === 'chave' ? 'mcp: a chave foi desligada; o teste pedido pelo Claude foi cancelado' : 'mcp: o Claude cancelou o teste');
    if (atual.estado === 'aguardando-confirmacao') {
      // A janela fecha como se a pessoa tivesse recusado; o estado já fica cancelado.
      mudar(atual.id, { tipo: 'cancelado' });
      controle.abort();
      return { ok: true, dados: { pedido: atual.id, estado: 'cancelado' } };
    }
    controle.abort();
    // Espera o FurMark fechar (o taskkill leva um instante), sem prender a resposta além do teto.
    await Promise.race([fluxo, esperar(deps.esperaCancelarMs ?? 5000)]);
    return { ok: true, dados: { pedido: atual.id, estado: pedido?.estado ?? 'cancelado' } };
  }

  return {
    async tratar(p) {
      try {
        if (p.acao === 'estado') return { ok: true, dados: await estado() };
        if (p.acao === 'pedir') return await pedir(p.teste);
        return await cancelar();
      } catch {
        deps.registrar(`mcp: a ação ${p.acao} falhou`);
        return erro(ERRO_INTERNO_PONTE);
      }
    },
    estado,
    pedidoAtual: () => pedido,
    fimDoPedido: () => fluxo,
    encerrar() {
      controle?.abort();
    },
    async chaveDesligada() {
      if (!emAndamento()) return;
      await cancelar('chave');
    },
  };
}
