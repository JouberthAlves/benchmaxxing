import { useEffect, useState } from 'react';
import Shuffle from '../../components/Shuffle';
import { usePrefereMenosMovimento } from '../../components/movimento';
import { useIdSvg } from '../../components/useIdSvg';

/** O nome começa 260 ms depois do logo. */
const ATRASO_NOME_MS = 260;

/**
 * Logo grande (o mesmo desenho de assets/benchmaxxing-icon-escuro.svg, em SVG inline para animar as
 * lâminas) e o nome "Benchmaxxing" com o Shuffle do React Bits. As cores vêm dos tokens.
 * Movimento: a lâmina listrada entra com fade (300 ms); a cheia com scaleY 0,15 → 1 a partir de
 * baixo (520 ms, atraso 160 ms); o nome embaralha 260 ms depois. "maxx" sai em --brand-hi dentro do
 * mesmo Shuffle (CSS sobre as letras que ele gera, ver BoasVindas.css).
 */
export function LogoNome() {
  const reduzido = usePrefereMenosMovimento();
  const idListra = useIdSvg('bv-listra');
  const [nomeLigado, setNomeLigado] = useState(false);

  useEffect(() => {
    if (reduzido) return;
    const t = window.setTimeout(() => setNomeLigado(true), ATRASO_NOME_MS);
    return () => window.clearTimeout(t);
  }, [reduzido]);

  return (
    <div className="bv-marca">
      <svg className="bv-logo" viewBox="0 0 256 256" aria-hidden="true" focusable="false">
        <defs>
          <pattern id={idListra} width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="14" fill="var(--brand)" />
          </pattern>
        </defs>
        <rect width="256" height="256" rx="22" fill="var(--bg)" />
        <g transform="translate(-4 -8) translate(128 128) skewX(-14) translate(-128 -128)">
          <g className="bv-lamina1">
            <path d="M58 132 H112 V210 H58 Z" fill={`url(#${idListra})`} />
            <path d="M58 132 H112 V210 H58 Z" fill="none" stroke="var(--brand)" strokeWidth="10" />
          </g>
          <path className="bv-lamina2" d="M128 92 L196 40 V210 H128 Z" fill="var(--brand)" />
        </g>
      </svg>
      {reduzido ? (
        // Sem movimento: o nome já parado, sem o Shuffle (que nem dividiria as letras).
        <p className="bv-nome">
          Bench<span className="bv-maxx">maxx</span>ing
        </p>
      ) : nomeLigado ? (
        <Shuffle
          text="Benchmaxxing"
          tag="p"
          className="bv-nome font-sans"
          textAlign="left"
          shuffleDirection="right"
          duration={0.35}
          animationMode="evenodd"
          stagger={0.03}
          shuffleTimes={1}
          rootMargin="0px"
          threshold={0}
          triggerOnce
          respectReducedMotion
          triggerOnHover
        />
      ) : (
        // Antes do Shuffle começar: o mesmo texto, invisível, segurando o espaço (sem pulo de layout).
        <p className="bv-nome bv-nome--reserva" aria-hidden="true">
          Benchmaxxing
        </p>
      )}
    </div>
  );
}
