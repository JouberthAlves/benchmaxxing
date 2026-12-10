import * as React from 'react';
import { DropdownMenu as MenuPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

/*
 * Menu suspenso (v0.10.0, o "Exportar" da Nota), Radix como o Select: a lista com o mesmo visual (fundo
 * --panel, borda --line, item em foco --sel) e o mesmo movimento (index.css: fade + escala 0,96 → 1
 * + 4 px do lado do gatilho em 140 ms; fecha com fade em 100 ms). Setas, Enter e Esc vêm do Radix.
 */

function DropdownMenu(props: React.ComponentProps<typeof MenuPrimitive.Root>) {
  return <MenuPrimitive.Root data-slot="menu" {...props} />;
}

function DropdownMenuTrigger(props: React.ComponentProps<typeof MenuPrimitive.Trigger>) {
  return <MenuPrimitive.Trigger data-slot="menu-trigger" {...props} />;
}

function DropdownMenuContent({
  className,
  sideOffset = 4,
  align = 'end',
  ...props
}: React.ComponentProps<typeof MenuPrimitive.Content>) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Content
        data-slot="menu-content"
        className={cn(
          'z-50 min-w-(--radix-dropdown-menu-trigger-width) overflow-hidden rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-(--sombra-lista) outline-hidden',
          className,
        )}
        sideOffset={sideOffset}
        align={align}
        {...props}
      />
    </MenuPrimitive.Portal>
  );
}

function DropdownMenuItem({ className, ...props }: React.ComponentProps<typeof MenuPrimitive.Item>) {
  return (
    <MenuPrimitive.Item
      data-slot="menu-item"
      className={cn(
        'relative flex w-full cursor-pointer items-center rounded-sm px-[10px] py-[6px] whitespace-nowrap outline-hidden transition-[background-color] duration-120 ease-app select-none focus:bg-accent focus:text-accent-foreground focus-visible:outline-solid focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring data-[disabled]:pointer-events-none data-[disabled]:text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

export { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger };
