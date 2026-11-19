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

function ler(): boolean {
  return lista()?.matches ?? false;
}

/**
 * Lê `prefers-reduced-motion` no JS (além do CSS). Com true, nada rola nem desliza:
 * os componentes já nascem no estado final.
 */
export function usePrefereMenosMovimento(): boolean {
  return useSyncExternalStore(assinar, ler, () => false);
}
