/**
 * v0.12.0: o download e a bateria do Blender em andamento, fora do React (uma tarefa por vez, como o
 * processo principal). A Nova rodada remonta a cada visita: o download continua se a pessoa sai da aba
 * e, na volta, o item mostra o andamento. O fim que a tela ainda não aplicou fica guardado até ela
 * pegar (`esquecerFimRodada`). As contas do andamento são as de blender.ts.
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
  /** Um download deu certo desde que o app abriu (o status ainda não sabe dizer se o Blender está baixado). */
  baixado: boolean;
  /** A bateria que terminou e a Nova rodada ainda não aplicou (`id` = o da tarefa que rodou). */
  fimRodada: { id: number; fim: FimBlender } | null;
}

const INICIAL: EstadoTarefaBlender = { tarefa: { tipo: 'livre' }, fimDownload: null, baixado: false, fimRodada: null };

let estado: EstadoTarefaBlender = INICIAL;
let proximoId = 1;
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
  ouvintes.clear();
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
  mudar({ tarefa: { tipo: 'livre' }, fimDownload: fim, baixado: estado.baixado || fim.ok });
}

/** Esquece o fim do download (o item volta ao cartão de preparo, sem o erro). */
export function esquecerFimDownload(): void {
  if (estado.fimDownload) mudar({ fimDownload: null });
}

/**
 * Roda a bateria (o `blenderRodar` da plataforma): a tela cheia abre com o plano e acompanha cada cena.
 * Outra tarefa em andamento: não faz nada. Nunca lança: a falha vira um fim com a falha geral.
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
  mudar({ tarefa: { tipo: 'livre' }, fimRodada: { id, fim } });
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
