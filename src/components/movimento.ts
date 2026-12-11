import { useSyncExternalStore } from 'react';

const CONSULTA = '(prefers-reduced-motion: reduce)';

function lista(): MediaQueryList | null {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(CONSULTA) : null;
}

function assinar(aoMudar: () => void): () => void {
  const mq = lista();
  if (!mq) return () => undefined;
  mq.addEventListener('change', aoMudar);
  return () => mq.removeEventListener('change', aoMudar);
}

/**
 * A preferência lida na hora, fora do React (v0.11.0: a transição entre temas decide no clique). Sem
 * `matchMedia`: false.
 */
export function prefereMenosMovimento(): boolean {
  return lista()?.matches ?? false;
}

/**
 * Lê `prefers-reduced-motion` no JS (além do CSS). Com true, nada rola nem desliza:
 * os componentes já nascem no estado final.
 */
export function usePrefereMenosMovimento(): boolean {
  return useSyncExternalStore(assinar, prefereMenosMovimento, () => false);
}
