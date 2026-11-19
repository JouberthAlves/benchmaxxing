import * as React from 'react';
import { cn } from '@/lib/utils';

/*
 * Campo da v1.1 em shadcn: 34 px, borda --line-controle (hover --muted, inválido --erro),
 * fundo --bg, raio 4 px. Borda e anel de foco (2 px --brand) com transição de 120 ms.
 */
function Input({ className, type, ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'min-h-[34px] w-full min-w-0 rounded-md border border-input bg-background px-[10px] py-[6px] text-foreground outline-2 outline-offset-2 outline-transparent transition-[border-color,outline-color] duration-120 ease-app placeholder:text-muted-foreground hover:border-muted-foreground focus-visible:outline-ring disabled:cursor-not-allowed aria-invalid:border-destructive',
        className,
      )}
      {...props}
    />
  );
}

export { Input };
