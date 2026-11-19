import type { CSSProperties } from 'react';
import type { TipoNota } from '../domain/tipos';

/**
 * Cor fixa de cada peça (o único lugar que liga peça → token). Os valores são tokens de
 * `styles/tokens.css`; nenhum hex aqui. Fonte e placa-mãe usam a cor neutra.
 */
const TOKEN_PECA: Readonly<Record<TipoNota, string>> = {
  cpu: '--peca-cpu',
  gpu: '--peca-gpu',
  armazenamento: '--peca-ssd',
  ram: '--peca-ram',
  temperatura: '--peca-temp',
  fonte: '--peca-outra',
  placa: '--peca-outra',
};

/** `var(--peca-…)` da peça, para usar em `fill`, `stroke` ou `background`. */
export function corPeca(tipo: TipoNota): string {
  return `var(${TOKEN_PECA[tipo]})`;
}

/** Estilo que define `--cor-peca` num elemento (lido por `.barra-h-cheia` e `.marca-peca`). */
export function estiloCorPeca(tipo: TipoNota): CSSProperties {
  return { '--cor-peca': corPeca(tipo) } as CSSProperties;
}
