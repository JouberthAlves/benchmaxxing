import * as React from 'react';
import { Switch as SwitchPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

/*
 * Switch do shadcn (v0.7.0) no visual do app: trilho de 32 × 18 px; desligado, trilho
 * --line-controle (bg-input) e polegar --fg; ligado, trilho --brand (bg-primary) e polegar
 * --brand-fg. Foco: o anel 2 px --brand de todo o app (index.css). Movimento: o polegar desliza em
 * 120 ms (translate) e o trilho troca de cor em 120 ms; instantâneo com movimento reduzido (regra
 * global de tokens.css).
 */
function Switch({ className, ...props }: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        'peer relative inline-flex h-[18px] w-8 shrink-0 cursor-pointer items-center rounded-full border border-transparent bg-input transition-[background-color] duration-120 ease-app disabled:cursor-not-allowed data-[state=checked]:bg-primary',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-[14px] translate-x-px rounded-full bg-foreground transition-[translate,background-color] duration-120 ease-app data-[state=checked]:translate-x-[15px] data-[state=checked]:bg-primary-foreground"
      />
    </SwitchPrimitive.Root>
  );
}

export { Switch };
