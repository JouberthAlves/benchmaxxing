import type { SVGProps } from 'react';

/*
 * Ícones dos componentes shadcn, feitos à mão (o vault proíbe Lucide e qualquer biblioteca de
 * ícone): SVG inline de 16 px, traço de 2 px em currentColor, sem preenchimento.
 */
type Props = SVGProps<SVGSVGElement>;

function Base({ children, ...props }: Props) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={16}
      height={16}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

export function IconeChevronBaixo(props: Props) {
  return (
    <Base {...props}>
      <path d="M4 6l4 4 4-4" />
    </Base>
  );
}

export function IconeChevronCima(props: Props) {
  return (
    <Base {...props}>
      <path d="M4 10l4-4 4 4" />
    </Base>
  );
}

/** `pathLength` 1: o Checkbox desenha o check animando stroke-dashoffset de 1 a 0. */
export function IconeCheck(props: Props) {
  return (
    <Base {...props}>
      <path d="M3.5 8.5l3 3 6-7" pathLength={1} />
    </Base>
  );
}

/** X do botão de fechar do Dialog (no lugar do XIcon do Lucide). */
export function IconeFechar(props: Props) {
  return (
    <Base {...props}>
      <path d="M4 4l8 8M12 4l-8 8" />
    </Base>
  );
}
