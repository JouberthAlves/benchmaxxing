/**
 * v0.13.0: as contas da lista de abas (App.tsx), sem React: testáveis no Vitest.
 */
import type { Aba } from './navegacao';

/**
 * A largura em que a coluna das abas vira a barra de cima (a mesma do @media de tokens.css): a lista de
 * abas passa a ser horizontal (aria-orientation).
 */
export const CONSULTA_ESTREITA = '(max-width: 760px)';

/**
 * A aba que uma tecla leva, na lista de `total` abas: as setas andam (e dão a volta nas pontas), Home vai
 * pra primeira e End pra última. As quatro setas valem na coluna (vertical) e na barra das telas
 * estreitas (horizontal). Outra tecla: null (o navegador cuida).
 */
export function proximaAba(indice: number, tecla: string, total: number): number | null {
  if (total <= 0) return null;
  switch (tecla) {
    case 'ArrowDown':
    case 'ArrowRight':
      return (indice + 1) % total;
    case 'ArrowUp':
    case 'ArrowLeft':
      return (indice - 1 + total) % total;
    case 'Home':
      return 0;
    case 'End':
      return total - 1;
    default:
      return null;
  }
}

/**
 * Se a Nova rodada aberta conta pra abrir a "Preparar a bateria" sozinha (antes da primeira rodada).
 * Chegando nela pelas setas, não: a preparação troca a tela inteira (a lista de abas some) e o foco não
 * pode mudar o contexto (WCAG 3.2.1). Ela abre no clique, no Enter ou no Espaço na aba, e pelos botões
 * "Nova rodada" das telas.
 */
export function novaRodadaPedePreparacao(aba: Aba, porSeta: boolean): boolean {
  return aba === 'nova-rodada' && !porSeta;
}

/** Um trecho na horizontal, em px da janela (o getBoundingClientRect). */
export interface Trecho {
  esquerda: number;
  direita: number;
}

/**
 * Quanto a faixa das abas (a barra das telas estreitas, que rola pro lado) tem de rolar pra mostrar a
 * aba inteira, com uma folga: negativo pra esquerda, positivo pra direita, 0 se já aparece.
 */
export function rolagemParaMostrar(item: Trecho, caixa: Trecho, folga = 8): number {
  if (item.esquerda < caixa.esquerda) return item.esquerda - caixa.esquerda - folga;
  if (item.direita > caixa.direita) {
    // Mais larga que a caixa: mostra o começo.
    if (item.direita - item.esquerda > caixa.direita - caixa.esquerda) return item.esquerda - caixa.esquerda - folga;
    return item.direita - caixa.direita + folga;
  }
  return 0;
}
