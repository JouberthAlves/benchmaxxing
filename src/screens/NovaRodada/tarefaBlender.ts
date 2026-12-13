/**
 * v0.12.0: o download e a bateria do Blender em andamento, fora do React (uma tarefa por vez, como o
 * processo principal). A Nova rodada remonta a cada visita: o download continua se a pessoa sai da aba
 * e, na volta, o item mostra o andamento. O fim que a tela ainda não aplicou fica guardado até ela
 * pegar (`esquecerFimRodada`). As contas do andamento são as de blender.ts. v0.12.1: o Blender pronto
 * (baixado agora ou dito pelo status) vale pra esta abertura do app inteira.
 */
import { useSyncExternalStore } from 'react';
import type {
  FimBaixarBlender,
  FimBlender,
  PlanoBlender,
  ProgressoBaixarBlender,
  ProgressoBlender,
} from '../../platform/plataforma';
import { aplicarProgresso, filaDoPlano, type CenaNaFila, type RotulosBlender } from './blender';

export type TarefaBlender =
  | { tipo: 'livre' }
  | { tipo: 'baixando'; progresso: ProgressoBaixarBlender | null; cancelando: boolean }
  | {
      tipo: 'rodando';
      /** Muda a cada bateria (a tela cheia recomeça do zero). */
      id: number;
      plano: PlanoBlender;
      rotulos: RotulosBlender;
      fila: CenaNaFila[];
      /** Quando a bateria começou (ms). */
      inicio: number;
      cancelando: boolean;
    };

export interface EstadoTarefaBlender {
  tarefa: TarefaBlender;
  /** O fim do último download (o item mostra o erro, ou que ficou pronto); null depois de "Tentar de novo". */
  fimDownload: FimBaixarBlender | null;
  /**
   * O Blender 4.5.0 e as cenas estão no PC desde que o app abriu: um download deu certo ou (v0.12.1) o
   * status disse que sim (`marcarBlenderPronto`). Um status de depois que não soube dizer (pedido com o
   * launcher ocupado, por exemplo com a lista de dispositivos) não desfaz; uma bateria que achou os
   * arquivos faltando, sim.
   */
  pronto: boolean;
  /** A bateria que terminou e a Nova rodada ainda não aplicou (`id` = o da tarefa que rodou). */
  fimRodada: { id: number; fim: FimBlender } | null;
}

const INICIAL: EstadoTarefaBlender = { tarefa: { tipo: 'livre' }, fimDownload: null, pronto: false, fimRodada: null };

let estado: EstadoTarefaBlender = INICIAL;
let proximoId = 1;
/** v0.12.1: a tarefa em andamento foi descartada ("Recomeçar rodada"): o fim dela, quando vier, não fica. */
let descartarFim = false;
const ouvintes = new Set<() => void>();

function mudar(novo: Partial<EstadoTarefaBlender>): void {
  estado = { ...estado, ...novo };
  for (const ouvir of ouvintes) ouvir();
}

function assinar(ouvir: () => void): () => void {
  ouvintes.add(ouvir);
  return () => {
    ouvintes.delete(ouvir);
  };
}

export function lerTarefaBlender(): EstadoTarefaBlender {
  return estado;
}

/** O estado da tarefa, re-renderizando quem usa a cada mudança. */
export function useTarefaBlender(): EstadoTarefaBlender {
  return useSyncExternalStore(assinar, lerTarefaBlender, lerTarefaBlender);
}

/** Só pros testes: volta tudo ao começo. */
export function reiniciarTarefaBlender(): void {
  estado = INICIAL;
  proximoId = 1;
  descartarFim = false;
  ouvintes.clear();
}

/** A tarefa que terminou agora foi descartada? Lê e zera (uma tarefa por vez: vale só pra que estava rodando). */
function fimDescartado(): boolean {
  const descartado = descartarFim;
  descartarFim = false;
  return descartado;
}

export const ERRO_BAIXAR = 'Não deu pra baixar o Blender. Confira a internet e o espaço no disco e tente de novo.';
export const ERRO_RODAR = 'Não deu pra rodar o Blender. Tente de novo.';

/** O progresso de bytes chega muito rápido: a tela muda no máximo a cada isto (a troca de etapa, na hora). */
const INTERVALO_PROGRESSO_MS = 150;

/**
 * Baixa o que falta (o `blenderBaixar` da plataforma, só depois do "sim" da pessoa). Outra tarefa em
 * andamento: não faz nada. Nunca lança: a falha vira o `fimDownload`.
 */
export async function baixarBlender(baixar: (aoProgresso: (p: ProgressoBaixarBlender) => void) => Promise<FimBaixarBlender>): Promise<void> {
  if (estado.tarefa.tipo !== 'livre') return;
  mudar({ tarefa: { tipo: 'baixando', progresso: null, cancelando: false }, fimDownload: null });
  let ultimo = 0;
  let pendente: ProgressoBaixarBlender | null = null;
  let espera: ReturnType<typeof setTimeout> | null = null;
  const mostrar = (p: ProgressoBaixarBlender) => {
    const t = estado.tarefa;
    if (t.tipo !== 'baixando') return;
    ultimo = Date.now();
    mudar({ tarefa: { ...t, progresso: p } });
  };
  const aoProgresso = (p: ProgressoBaixarBlender) => {
    const t = estado.tarefa;
    if (t.tipo !== 'baixando') return;
    const trocouEtapa = t.progresso?.etapa !== p.etapa;
    if (trocouEtapa || Date.now() - ultimo >= INTERVALO_PROGRESSO_MS) {
      pendente = null;
      mostrar(p);
      return;
    }
    pendente = p;
    espera ??= setTimeout(() => {
      espera = null;
      if (pendente) mostrar(pendente);
      pendente = null;
    }, INTERVALO_PROGRESSO_MS);
  };
  let fim: FimBaixarBlender;
  try {
    fim = await baixar(aoProgresso);
  } catch {
    fim = { ok: false, erro: ERRO_BAIXAR };
  }
  if (espera) clearTimeout(espera);
  // v0.12.1: descartado ("Recomeçar rodada"), o fim não vira aviso no item; o pronto vale (o Blender está no PC).
  const descartado = fimDescartado();
  mudar({ tarefa: { tipo: 'livre' }, fimDownload: descartado ? null : fim, pronto: estado.pronto || fim.ok });
}

/** Esquece o fim do download (o item volta ao cartão de preparo, sem o erro). */
export function esquecerFimDownload(): void {
  if (estado.fimDownload) mudar({ fimDownload: null });
}

/**
 * v0.12.1: o status disse que o Blender 4.5.0 e as cenas estão no PC (`prontoParaRodar` true). Vale pra
 * esta abertura do app: a Nova rodada vai direto pro plano e não pergunta o status de novo (pedido com o
 * launcher ocupado, ele volta sem saber, e o item ofereceria o download à toa).
 */
export function marcarBlenderPronto(): void {
  if (!estado.pronto) mudar({ pronto: true });
}

/**
 * Roda a bateria (o `blenderRodar` da plataforma): a tela cheia abre com o plano e acompanha cada cena
 * (v0.12.1: e as fases dela, aquecendo e renderizando). Outra tarefa em andamento: não faz nada. Nunca
 * lança: a falha vira um fim com a falha geral. v0.12.1: a falha geral `arquivos-faltando` (o launcher,
 * o Blender ou as cenas sumiram do PC) desfaz o pronto: o item confere o status de novo e oferece o download.
 */
export async function rodarBlender(
  rodar: (plano: PlanoBlender, aoProgresso: (p: ProgressoBlender) => void) => Promise<FimBlender>,
  plano: PlanoBlender,
  rotulos: RotulosBlender,
): Promise<void> {
  if (estado.tarefa.tipo !== 'livre') return;
  const id = proximoId++;
  mudar({
    tarefa: { tipo: 'rodando', id, plano, rotulos, fila: filaDoPlano(plano), inicio: Date.now(), cancelando: false },
    fimRodada: null,
  });
  const aoProgresso = (p: ProgressoBlender) => {
    const t = estado.tarefa;
    if (t.tipo !== 'rodando' || t.id !== id) return;
    mudar({ tarefa: { ...t, fila: aplicarProgresso(t.fila, p, Date.now()) } });
  };
  let fim: FimBlender;
  try {
    fim = await rodar(plano, aoProgresso);
  } catch {
    fim = { cenas: [], cancelado: false, falhaGeral: 'desconhecida', erroGeral: ERRO_RODAR, execucoes: [] };
  }
  const faltaArquivo = fim.falhaGeral === 'arquivos-faltando';
  // v0.12.1: descartada ("Recomeçar rodada"), o fim não chega à Nova rodada (nem resultado, nem aviso).
  const descartada = fimDescartado();
  mudar({
    tarefa: { tipo: 'livre' },
    fimRodada: descartada ? null : { id, fim },
    ...(faltaArquivo ? { pronto: false } : {}),
  });
}

/** A Nova rodada aplicou o fim: ele sai daqui (só se ainda é o mesmo). */
export function esquecerFimRodada(id?: number): void {
  if (estado.fimRodada && (id === undefined || estado.fimRodada.id === id)) mudar({ fimRodada: null });
}

/**
 * Pede pra cancelar o download ou a bateria (o processo principal mata a árvore do launcher); a tarefa
 * termina quando a plataforma responder. Nunca lança.
 */
export function cancelarTarefaBlender(cancelar: (() => Promise<void>) | undefined): void {
  const t = estado.tarefa;
  if (t.tipo === 'livre' || t.cancelando) return;
  mudar({ tarefa: { ...t, cancelando: true } });
  void cancelar?.().catch(() => undefined);
}

/**
 * v0.12.1 ("Recomeçar rodada"): cancela o download ou a bateria em andamento, como o "Cancelar", e o fim
 * dela, quando a plataforma responder, não vira resultado nem aviso: a rodada recomeçada não herda o
 * "Download cancelado" nem os avisos da bateria que parou. O fim que já tinha chegado e ninguém aplicou
 * também sai (`esquecerFimRodada` e o fim do download, como no salvar). O pronto fica: o Blender continua
 * no PC. Nunca lança.
 */
export function descartarTarefaBlender(cancelar: (() => Promise<void>) | undefined): void {
  if (estado.tarefa.tipo !== 'livre') {
    descartarFim = true;
    cancelarTarefaBlender(cancelar);
  }
  esquecerFimRodada();
  esquecerFimDownload();
}
