import * as React from 'react';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

/*
 * Radio da v1.1 em shadcn: círculo de 16 px (o tamanho do nativo), borda --line-controle;
 * marcado: borda --brand e bolinha --brand no meio. Movimento (index.css): a bolinha cresce de
 * scale(0) a 1 com fade e some com fade (150 ms); a borda troca de cor em 150 ms.
 */
function RadioGroup({ className, ...props }: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return <RadioGroupPrimitive.Root data-slot="radio-group" className={cn('grid gap-2', className)} {...props} />;
}

function RadioGroupItem({ className, ...props }: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return (
    <RadioGroupPrimitive.Item
      data-slot="radio-group-item"
      className={cn(
        'relative flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full border border-input bg-background transition-[border-color] duration-150 ease-app disabled:cursor-not-allowed data-[state=checked]:border-primary',
        className,
      )}
      {...props}
    >
      <RadioGroupPrimitive.Indicator data-slot="radio-group-indicator" className="flex items-center justify-center">
        <span className="block size-2 rounded-full bg-primary" />
      </RadioGroupPrimitive.Indicator>
    </RadioGroupPrimitive.Item>
  );
}

export { RadioGroup, RadioGroupItem };
