/**
 * Transição entre temas (v0.11.0): a troca feita pelo usuário entra com a View Transitions API na
 * raiz, cada tema com a sua (o tipo vem do tema de destino, em `domain/temas.ts`; o desenho, de
 * `styles/transicao.css`). Aqui ficam as contas e a ordem das coisas, sem DOM de verdade: o documento,
 * o tamanho da janela, o `flushSync` e o ouvinte de clique chegam de fora (`src/tema.ts` passa os
 * reais; o teste, os de mentira). Enquanto a transição dura, o clique do ponteiro cai em `<html>`: ele
 * pula a transição e vai pra quem está embaixo, menos o segundo clique de um clique duplo, que é
 * ignorado (ver `trocarComTransicao`).
 */
import { transicaoDoTema } from './domain/temas';
import type { IdTema } from './domain/tipos';

/** Um ponto da janela, em px (como o `clientX`/`clientY` do ponteiro). */
export interface Ponto {
  x: number;
  y: number;
}

/** O retângulo de um elemento na janela (o que o `getBoundingClientRect` devolve). */
export interface Caixa {
  left: number;
  top: number;
  width: number;
  height: number;
}

function dentro(ponto: Ponto, caixa: Caixa): boolean {
  return (
    ponto.x >= caixa.left &&
    ponto.x <= caixa.left + caixa.width &&
    ponto.y >= caixa.top &&
    ponto.y <= caixa.top + caixa.height
  );
}

/**
 * De onde o círculo abre: onde o ponteiro clicou, se foi no cartão escolhido; sem ponteiro (a troca
 * veio do teclado) ou com o ponto fora do cartão (sobra de outro clique), o centro do cartão. Sem
 * cartão: o ponteiro, ou o centro da janela.
 */
export function origemDaTransicao(
  ponteiro: Ponto | null,
  cartao: Caixa | null,
  largura: number,
  altura: number,
): Ponto {
  if (ponteiro && (!cartao || dentro(ponteiro, cartao))) return { x: ponteiro.x, y: ponteiro.y };
  if (cartao) return { x: cartao.left + cartao.width / 2, y: cartao.top + cartao.height / 2 };
  return { x: largura / 2, y: altura / 2 };
}

/**
 * O raio do círculo que, aberto na origem, cobre a janela inteira: a distância até o canto mais
 * distante (arredondada pra cima). Vale também com a origem fora da janela (cartão rolado pra fora).
 */
export function raioDaTransicao(origem: Ponto, largura: number, altura: number): number {
  return Math.ceil(Math.hypot(Math.max(origem.x, largura - origem.x), Math.max(origem.y, altura - origem.y)));
}

export interface CondicoesTransicao {
  /** O navegador tem `document.startViewTransition`. */
  temApi: boolean;
  /** `prefers-reduced-motion: reduce`. */
  movimentoReduzido: boolean;
  atual: IdTema;
  novo: IdTema;
}

/** Anima ou troca na hora? Na hora: sem a API, com movimento reduzido ou sem mudar de tema. */
export function deveAnimarTransicao({ temApi, movimentoReduzido, atual, novo }: CondicoesTransicao): boolean {
  return temApi && !movimentoReduzido && atual !== novo;
}

/** O que a troca usa de um `ViewTransition`. */
export interface TransicaoVisual {
  ready: Promise<unknown>;
  finished: Promise<unknown>;
  /** Acaba a transição na hora: o tema novo fica na tela e o `finished` chega. */
  skipTransition(): void;
}

/**
 * O que a troca usa de quem está embaixo do ponteiro. O `click()` só existe em elemento HTML: o de
 * SVG (um ícone) não tem, e o clique sobe pro pai.
 */
export interface AlvoClique {
  click?: () => void;
  parentElement: AlvoClique | null;
}

/** O que a troca usa de um `click` da janela. */
export interface CliqueJanela {
  target: unknown;
  clientX: number;
  clientY: number;
  /**
   * O `detail` do evento: quantos cliques seguidos do ponteiro (1 no simples, 2 no segundo do duplo);
   * 0 no clique do teclado e no do `click()`.
   */
  detail?: number;
}

/**
 * O clique é a repetição de um clique duplo (ou triplo) do ponteiro? Vale pelo `detail` do evento:
 * acima de 1. O clique do teclado e o do `click()` (0) e o clique simples (1) não são. Quem troca de
 * tema ignora o repetido (v0.11.0): entre o primeiro e o segundo clique o tema novo já mudou o lugar
 * dos cartões (o Mangá põe 150 px acima do painel), e o segundo cairia no cartão da linha vizinha.
 */
export function ehCliqueRepetido(detail: number | undefined): boolean {
  return (detail ?? 0) > 1;
}

/** O que a troca usa do `document` (o de verdade serve; o teste passa um de mentira). */
export interface DocumentoTransicao {
  documentElement: {
    dataset: Record<string, string | undefined>;
    style: { setProperty(nome: string, valor: string): void; removeProperty(nome: string): unknown };
  };
  /** Não existe em navegador antigo. */
  startViewTransition?: (atualizar: () => void) => TransicaoVisual;
  /** Quem está num ponto da janela. Durante a transição é o `<html>`: a foto cobre tudo. */
  elementFromPoint(x: number, y: number): AlvoClique | null;
}

export interface PedidoTroca {
  atual: IdTema;
  novo: IdTema;
  /** De onde o círculo abre (ver `origemDaTransicao`). */
  origem: Ponto;
  /** Troca o tema de verdade (o perfil). Roda uma vez só: na hora, ou dentro da foto da transição. */
  aplicar: () => void;
}

export interface AmbienteTroca {
  documento: DocumentoTransicao;
  /** A janela (viewport) em px. */
  largura: number;
  altura: number;
  movimentoReduzido: boolean;
  /** O `flushSync` do React: o `data-tema` e o que o React troca entram na mesma foto. */
  sincrono: (fn: () => void) => void;
  /** Ouve o `click` na janela, na captura (antes de todo mundo). Devolve como parar de ouvir. */
  ouvirClique: (fn: (clique: CliqueJanela) => void) => () => void;
}

/** A origem e o raio do círculo, em `<html style>` enquanto a transição dura. */
export const VARIAVEIS_TRANSICAO = ['--transicao-x', '--transicao-y', '--transicao-raio'] as const;

/**
 * Conta as transições começadas: só a mais nova tira o `data-transicao` quando acaba. Uma troca no
 * meio de outra faz a velha acabar depois de a nova já ter posto o tipo dela; a velha não mexe.
 */
let ultima = 0;

/**
 * Troca o tema com a transição do tema de destino. Antes de começar, `<html data-transicao>` leva o
 * tipo e as variáveis levam a origem e o raio do círculo; os dois saem quando a transição acaba (o
 * `finished`, que também chega quando ela é pulada ou interrompida). Sem a API, com movimento
 * reduzido ou sem mudar de tema: troca na hora e não deixa nada em `<html>`. Transição pulada não é
 * erro: o `ready` rejeitado (AbortError) é engolido. Um erro do próprio `aplicar` não é escondido:
 * sai pelo `updateCallbackDone`, como rejeição sem dono.
 *
 * O clique no meio da transição: do `startViewTransition` até o `finished` a foto cobre a janela e o
 * clique do ponteiro cai em `<html>`, não em quem está embaixo (outro cartão, uma aba). Ele não se
 * perde: pula a transição e vai pra quem está no ponto. Esse clique não passou pelo ponteiro do
 * grupo de cartões, então a troca que ele faz abre o círculo do centro do cartão. A exceção é o
 * segundo clique de um clique duplo (`ehCliqueRepetido`): esse é ignorado, sem pular nem reentregar, e
 * a transição vai até o fim com o tema escolhido. Reentregue, ele cairia em quem o tema novo pôs
 * embaixo do ponteiro (outro cartão), e não em quem o usuário clicou.
 */
export function trocarComTransicao(pedido: PedidoTroca, ambiente: AmbienteTroca): void {
  const { documento, largura, altura, movimentoReduzido } = ambiente;
  const temApi = typeof documento.startViewTransition === 'function';
  if (!deveAnimarTransicao({ temApi, movimentoReduzido, atual: pedido.atual, novo: pedido.novo })) {
    pedido.aplicar();
    return;
  }

  const raiz = documento.documentElement;
  const esta = ++ultima;
  raiz.dataset.transicao = transicaoDoTema(pedido.novo);
  raiz.style.setProperty('--transicao-x', `${pedido.origem.x}px`);
  raiz.style.setProperty('--transicao-y', `${pedido.origem.y}px`);
  raiz.style.setProperty('--transicao-raio', `${raioDaTransicao(pedido.origem, largura, altura)}px`);

  const limpar = () => {
    if (esta !== ultima) return;
    delete raiz.dataset.transicao;
    for (const nome of VARIAVEIS_TRANSICAO) raiz.style.removeProperty(nome);
  };

  let aplicado = false;
  const atualizar = () => {
    aplicado = true;
    ambiente.sincrono(pedido.aplicar);
  };

  let transicao: TransicaoVisual | undefined;
  try {
    transicao = documento.startViewTransition?.(atualizar);
  } catch {
    transicao = undefined;
  }
  if (!transicao) {
    // O navegador não começou a transição: o tema troca do mesmo jeito, na hora.
    limpar();
    if (!aplicado) pedido.aplicar();
    return;
  }
  const viva = transicao;
  const pararDeOuvir = ambiente.ouvirClique((clique) => {
    if (clique.target !== raiz) return;
    // O segundo clique de um clique duplo não pula nem vai pra ninguém (ver acima).
    if (ehCliqueRepetido(clique.detail)) return;
    // Pula antes de procurar: com a foto na tela, quem está no ponto é o próprio `<html>`.
    viva.skipTransition();
    let alvo = documento.elementFromPoint(clique.clientX, clique.clientY);
    while (alvo && !alvo.click) alvo = alvo.parentElement;
    // Embaixo só o `<html>` (clique no vazio): nada a clicar, e clicar nele chamaria isto de novo.
    if (alvo?.click && alvo !== clique.target) alvo.click();
  });
  // Fora da guarda do `limpar`: cada transição para de ouvir o seu clique, mesmo com outra mais nova.
  const fim = () => {
    pararDeOuvir();
    limpar();
  };
  viva.ready.catch(() => undefined);
  viva.finished.then(fim, fim);
}
