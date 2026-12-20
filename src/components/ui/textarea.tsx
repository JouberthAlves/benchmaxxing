import * as React from 'react';
import { cn } from '@/lib/utils';

/*
 * Textarea do shadcn no estilo do Input da v1.1: borda --line-controle (hover --muted, inválido --erro),
 * fundo --bg, raio 4 px, anel de foco de 2 px --brand com transição de 120 ms. v1.4.0: cresce com o
 * conteúdo (`field-sizing: content`), pro comando do Claude Code aparecer inteiro.
 */
function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'field-sizing-content min-h-[34px] w-full min-w-0 resize-none rounded-md border border-input bg-background px-[10px] py-[6px] text-foreground outline-2 outline-offset-2 outline-transparent transition-[border-color,outline-color] duration-120 ease-app placeholder:text-muted-foreground hover:border-muted-foreground focus-visible:outline-ring disabled:cursor-not-allowed aria-invalid:border-destructive',
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
