import { useIdSvg } from './useIdSvg';

/** Rodada 1 (a base) = listras a 45° com contorno; rodada 2 = cor cheia. */
export type EstiloRodada = 'listrada' | 'cheia';

/**
 * Listras a 45°: faixa de 2,2 px a cada 6 px, com fundo da mesma cor a 14%.
 * Vai dentro de um `<defs>`; o `id` tem que ser único por instância de gráfico.
 */
export function PadraoListras({ id, cor }: { id: string; cor: string }) {
  return (
    <pattern id={id} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width={6} height={6} style={{ fill: cor, fillOpacity: 0.14 }} />
      <rect width={2.2} height={6} style={{ fill: cor }} />
    </pattern>
  );
}

interface Props {
  estilo: EstiloRodada;
  /** Padrão: listrada em --muted, cheia em --fg (a cor de verdade é a da peça). */
  cor?: string;
  tamanho?: number;
}

/** Amostra de legenda (ou de cabeçalho de tabela) do estilo de cada rodada. */
export function AmostraRodada({ estilo, cor, tamanho = 12 }: Props) {
  const id = useIdSvg('amostra');
  const c = cor ?? (estilo === 'listrada' ? 'var(--muted)' : 'var(--fg)');
  return (
    <svg
      className="amostra-rodada"
      width={tamanho}
      height={tamanho}
      viewBox={`0 0 ${tamanho} ${tamanho}`}
      aria-hidden="true"
      focusable="false"
    >
      {estilo === 'listrada' ? (
        <>
          <defs>
            <PadraoListras id={id} cor={c} />
          </defs>
          <rect
            x={0.75}
            y={0.75}
            width={tamanho - 1.5}
            height={tamanho - 1.5}
            rx={1.5}
            style={{ fill: `url(#${id})`, stroke: c, strokeWidth: 1.5 }}
          />
        </>
      ) : (
        <rect width={tamanho} height={tamanho} rx={2} style={{ fill: c }} />
      )}
    </svg>
  );
}
