import * as React from 'react';
import { Checkbox as CheckboxPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';
import { IconeCheck } from './icones';

/*
 * Caixa de 16 px (o tamanho do checkbox nativo da v1.1), borda --line-controle; marcada: fundo e
 * borda --brand, check em --brand-fg. Movimento: o fundo entra com fade (transição de cor, 120 ms),
 * o check se desenha em 180 ms e some com fade em 100 ms (index.css); no clique, scale(0.92).
 */
function Checkbox({ className, ...props }: React.ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      className={cn(
        'peer relative flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-[3px] border border-input bg-background text-primary-foreground transition-[background-color,border-color,scale] duration-120 ease-app active:scale-[0.92] disabled:cursor-not-allowed data-[state=checked]:border-primary data-[state=checked]:bg-primary',
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator data-slot="checkbox-indicator" className="grid place-content-center text-current">
        <IconeCheck className="size-3.5" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

export { Checkbox };
