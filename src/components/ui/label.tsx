import * as React from 'react';
import { Label as LabelPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

/* Rótulo de campo. Tamanho e peso da v1.1 vêm da classe .campo-rotulo de quem usa. */
function Label({ className, ...props }: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      className={cn('font-medium peer-disabled:cursor-not-allowed', className)}
      {...props}
    />
  );
}

export { Label };
