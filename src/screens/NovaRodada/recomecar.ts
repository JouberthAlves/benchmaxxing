/**
 * v0.12.1 (item 7, opção A): "Recomeçar rodada" no topo da Nova rodada. O botão só aparece quando o
 * rascunho (`useEstadoGuardado('nova.*')`) tem algo que o recomeço jogaria fora, ou quando um teste
 * roda pelo app. Funções puras e os textos da confirmação.
 */
import type { MudancasRascunho } from '../../domain/mudancas';
import type { EstadoBlender, EstadoTeste } from '../../domain/rodada';

/** Um teste da bateria ou um jogo no rascunho: o estado e o arquivo solto (mesmo o que não deu pra ler). */
type ItemDoRascunho = Pick<EstadoTeste, 'estado' | 'arquivo'>;

/** O rascunho da Nova rodada como a tela guarda, mais as tarefas que rodam pelo app agora. */
export interface RascunhoDaRodada {
  /** O passo aberto (1 a 4). */
  passo: number;
  /** O checklist do passo 1: o que a pessoa marcou (true) ou desmarcou (false). */
  conferidos: Readonly<Record<string, boolean>>;
  /** O que o checklist marca sozinho (o plano e o driver iguais aos da base): a escolha igual a isso não conta. */
  conferidosPadrao: Readonly<Record<string, boolean>>;
  /** Os testes de arquivo ou digitados da bateria (HWiNFO, CPU-Z, FurMark 2, CrystalDiskMark). */
  estados: Readonly<Record<string, ItemDoRascunho>>;
  /** Os jogos que a pessoa mexeu (os outros nem entram no registro). */
  jogos: Readonly<Record<string, ItemDoRascunho>>;
  /** Os arquivos soltos, por chave (id do teste ou jogo:<id>). */
  arquivos: Readonly<Record<string, readonly unknown[]>>;
  /** A "Versão do programa" de cada teste (só valores de texto). */
  versoes: object;
  /** As condições desta rodada: null = a pessoa ainda não mexeu (vale o pré-preenchido da anterior). */
  condicoes: object | null;
  /** O plano de energia e o driver da GPU que a pessoa digitou (o lido do Windows não passa por cima). */
  camposDigitados: object;
  /** "O que você mudou desde a última rodada?". */
  mudancas: MudancasRascunho;
  nome: string;
  /** As marcas da bateria (o início do log e a hora de cada teste feito), em ISO. */
  marcas: object;
  blender: Pick<EstadoBlender, 'estado'>;
  /** Os avisos da última execução do Blender (as falhas, ou o cancelamento). */
  mensagensBlender: readonly string[];
  /** O download ou a bateria do Blender em andamento, sem contar o que já está sendo cancelado (`blenderEmAndamento`). */
  blenderRodando: boolean;
  /** O FurMark 2 rodando pelo app (até a pontuação ser lida). */
  furmarkRodando: boolean;
}

/** Algum valor que conta: true, ou texto com algo além de espaço (false, vazio e undefined não). */
function algumPreenchido(registro: object): boolean {
  return Object.values(registro).some((v) => (typeof v === 'string' ? v.trim() !== '' : v === true));
}

/**
 * v0.12.1: algum item do checklist diferente do que ele marca sozinho (sem padrão, desmarcado). Desmarcar o
 * plano igual ao da base conta; desmarcar e marcar de novo, não (o checklist fica como o de uma rodada nova).
 */
function checklistMexido(
  conferidos: Readonly<Record<string, boolean>>,
  padrao: Readonly<Record<string, boolean>>,
): boolean {
  return Object.entries(conferidos).some(([id, v]) => v !== (padrao[id] ?? false));
}

/** O item andou: feito (lido do arquivo ou digitado) ou com um arquivo solto, mesmo que não tenha dado pra ler. */
function itemMexido(item: ItemDoRascunho): boolean {
  return item.estado !== 'pendente' || Boolean(item.arquivo);
}

/** "Nada mudou" marcado, ou uma mudança com algo escolhido ou escrito (mudança em branco não conta). */
function mudancasComecadas(m: MudancasRascunho): boolean {
  return m.nadaMudou || m.itens.some((i) => i.tipo !== '' || i.pecas.length > 0 || i.detalhes.trim() !== '');
}

/**
 * O rascunho tem algo que o "Recomeçar rodada" jogaria fora? Passo além do 1, item do checklist diferente do
 * que ele marca sozinho, teste ou jogo feito (ou com arquivo), versão, condições ou "o que mudou" editados,
 * campo digitado, nome, marca da bateria, Blender feito ou com aviso, ou um teste rodando pelo app (o download
 * ou a bateria do Blender, o FurMark). O seletor do exemplo e o que a tela só lembra (o cartão dos achados, o
 * "Agora não" do download) não contam. Sem nada disso, o botão não aparece.
 */
export function rascunhoTemAlgo(r: RascunhoDaRodada): boolean {
  return (
    r.passo > 1 ||
    checklistMexido(r.conferidos, r.conferidosPadrao) ||
    Object.values(r.estados).some(itemMexido) ||
    Object.values(r.jogos).some(itemMexido) ||
    Object.values(r.arquivos).some((lista) => lista.length > 0) ||
    algumPreenchido(r.versoes) ||
    r.condicoes !== null ||
    algumPreenchido(r.camposDigitados) ||
    mudancasComecadas(r.mudancas) ||
    r.nome.trim() !== '' ||
    algumPreenchido(r.marcas) ||
    r.blender.estado !== 'pendente' ||
    r.mensagensBlender.length > 0 ||
    r.blenderRodando ||
    r.furmarkRodando
  );
}

/** O que o botão olha da tarefa do Blender (`TarefaBlender`, de tarefaBlender.ts): o tipo e o cancelamento. */
type TarefaDoBlender = { tipo: 'livre' } | { tipo: 'baixando' | 'rodando'; cancelando: boolean };

/**
 * O download ou a bateria do Blender conta como rodando: a tarefa em andamento, menos a que já está
 * sendo cancelada (pelo "Cancelar" ou por um recomeço). Essa para de qualquer jeito; contar com ela faria
 * a tela nova, logo depois do recomeço, oferecer recomeçar de novo até o launcher responder.
 */
export function blenderEmAndamento(tarefa: TarefaDoBlender): boolean {
  return tarefa.tipo !== 'livre' && !tarefa.cancelando;
}

/** A confirmação, no estilo da troca de bateria das Configurações. O foco começa em "Continuar a rodada". */
export const CONFIRMAR_RECOMECAR = {
  titulo: 'Recomeçar a rodada?',
  texto:
    'O que você já fez nesta rodada (condições, arquivos e números) é descartado e você volta pro passo 1. Se algum teste estiver rodando, ele para. As rodadas salvas não mudam.',
  continuar: 'Continuar a rodada',
  acao: 'Recomeçar',
} as const;

/** O que a região viva diz depois de recomeçar (o foco vai pro título da tela). */
export const AVISO_RECOMECADA = 'Rodada recomeçada: você voltou pro passo 1.';
