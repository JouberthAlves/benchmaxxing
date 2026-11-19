import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { cn } from '@/lib/utils';

/*
 * Botão da v1.1 em shadcn. default = primário (--brand, texto --brand-fg, hover --brand-hi);
 * outline = secundário (borda --line-controle, fundo --bg, hover --sel); ghost = botão de texto.
 * Sem sombra, sem opacidade nova: as cores vêm todas dos tokens via tema.
 * default desabilitado: fundo --sel (bg-accent), borda --line e texto --muted (contraste de 4,67:1 sobre o --sel).
 * Movimento: fundo e borda em 120 ms; no :active, scale(0.97) em 80 ms.
 */
const buttonVariants = cva(
  "inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md border text-center font-medium transition-[background-color,border-color,color,scale] duration-120 ease-app select-none enabled:active:scale-[0.97] enabled:active:duration-80 disabled:cursor-default disabled:border-border disabled:text-muted-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          'border-primary bg-primary font-semibold text-primary-foreground enabled:hover:border-brand-hi enabled:hover:bg-brand-hi disabled:border-border disabled:bg-accent disabled:text-muted-foreground',
        outline: 'border-input bg-background text-foreground enabled:hover:bg-accent',
        ghost: 'border-transparent bg-transparent text-inherit enabled:hover:bg-accent',
      },
      size: {
        default: 'min-h-[34px] px-[14px] py-[6px]',
        sm: 'min-h-[28px] px-[10px] py-[3px] text-[0.875rem]',
        /** Botão que é só texto (nome da build no placar): sem altura mínima nem respiro. */
        texto: 'min-h-0 border-0 p-0',
        /** Botão só com ícone (o X do Dialog): 28 × 28 px. */
        icone: 'size-7 p-0',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

function Button({
  className,
  variant = 'default',
  size = 'default',
  asChild = false,
  ...props
}: React.ComponentProps<'button'> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : 'button';

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button };
