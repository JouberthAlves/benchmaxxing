import { useLayoutEffect, useRef, useState } from 'react';

/** Mede a largura do elemento (para os gráficos SVG desenharem em px reais, sem esticar texto). */
export function useLargura<T extends HTMLElement>(inicial: number) {
  const ref = useRef<T>(null);
  const [largura, setLargura] = useState(inicial);

  // Mede antes de pintar, para o gráfico não aparecer um quadro na largura errada.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const primeira = Math.floor(el.getBoundingClientRect().width);
    if (primeira > 0) setLargura(primeira);
    if (typeof ResizeObserver === 'undefined') return;
    const observador = new ResizeObserver((entradas) => {
      const w = entradas[0]?.contentRect.width;
      if (w && w > 0) setLargura(Math.floor(w));
    });
    observador.observe(el);
    return () => observador.disconnect();
  }, []);

  return [ref, largura] as const;
}
