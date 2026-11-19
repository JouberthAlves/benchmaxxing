import { useId } from 'react';

/** `useId` sem os ":" (e outros caracteres fora de [A-Za-z0-9_-]), para usar em `id` e `url(#…)` de SVG. */
export function useIdSvg(prefixo: string): string {
  const bruto = useId();
  return `${prefixo}-${bruto.replace(/[^A-Za-z0-9_-]/g, '')}`;
}
