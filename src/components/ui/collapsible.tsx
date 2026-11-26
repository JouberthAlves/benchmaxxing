import * as React from 'react';
import { Collapsible as CollapsiblePrimitive } from 'radix-ui';

/*
 * Collapsible do shadcn (v0.8.0, "Como pegar o arquivo"). Sem visual próprio: quem usa dá a classe.
 * Movimento (tutoriais.css): o conteúdo entra com fade e translateY de -4 px em 160 ms (sem animar a
 * altura) e o chevron do gatilho gira 180° com o bloco aberto.
 */
function Collapsible({ ...props }: React.ComponentProps<typeof CollapsiblePrimitive.Root>) {
  return <CollapsiblePrimitive.Root data-slot="collapsible" {...props} />;
}

function CollapsibleTrigger({ ...props }: React.ComponentProps<typeof CollapsiblePrimitive.CollapsibleTrigger>) {
  return <CollapsiblePrimitive.CollapsibleTrigger data-slot="collapsible-trigger" {...props} />;
}

function CollapsibleContent({ ...props }: React.ComponentProps<typeof CollapsiblePrimitive.CollapsibleContent>) {
  return <CollapsiblePrimitive.CollapsibleContent data-slot="collapsible-content" {...props} />;
}

export { Collapsible, CollapsibleTrigger, CollapsibleContent };
