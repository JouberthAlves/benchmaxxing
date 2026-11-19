import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import type { JogoAcompanhado } from '../../domain/tipos';

/**
 * Confirmação de "Parar de acompanhar" (texto único): usada pelo botão de cada jogo e pelo chip
 * desligado no diálogo de jogos. Sem `gatilho`, é controlada por `aberto`.
 */
export function ConfirmarPararDialogo({
  jogo,
  aberto,
  aoMudarAberto,
  aoConfirmar,
  gatilho,
  aoFecharFoco,
}: {
  jogo: Pick<JogoAcompanhado, 'nome'>;
  aberto?: boolean;
  aoMudarAberto?: (aberto: boolean) => void;
  aoConfirmar: () => void;
  gatilho?: ReactNode;
  /** onCloseAutoFocus do Radix: quem chama pode mandar o foco pra outro lugar. */
  aoFecharFoco?: (e: Event) => void;
}) {
  return (
    <Dialog open={aberto} onOpenChange={aoMudarAberto}>
      {gatilho ? <DialogTrigger asChild>{gatilho}</DialogTrigger> : null}
      <DialogContent onCloseAutoFocus={aoFecharFoco}>
        <DialogHeader>
          <DialogTitle>Parar de acompanhar {jogo.nome}?</DialogTitle>
          <DialogDescription>
            O jogo sai da Nova rodada. As medições antigas continuam guardadas nas rodadas e no Comparar. Dá pra voltar
            a acompanhar quando quiser.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancelar
            </Button>
          </DialogClose>
          <DialogClose asChild>
            <Button type="button" onClick={aoConfirmar}>
              Parar de acompanhar
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
