import { useEffect, useLayoutEffect, useRef } from 'react';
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
import { CONFIRMAR_RECOMECAR } from './recomecar';

interface Props {
  /** Salvando a rodada: o botão espera (recomeçar no meio do salvar não desfaria nada). */
  desabilitado?: boolean;
  /** O diálogo abriu ou fechou: aberto, a tela mantém o botão mesmo se o rascunho ficar sem nada. */
  aoMudarAberto?: (aberto: boolean) => void;
  /**
   * O botão saiu da tela com o foco nele (o download do Blender acabou e o rascunho ficou sem nada), ou o
   * diálogo fechou sem recomeçar depois que ele saiu: quem chama leva o foco, em vez de deixar cair no <body>.
   */
  focarSemBotao?: () => void;
  /** "Recomeçar" confirmado: a tela para o que roda, limpa o rascunho e volta pro passo 1. */
  aoRecomecar: () => void;
}

/**
 * v0.12.1 (item 7, opção A): "Recomeçar rodada" no topo da Nova rodada (outline, como o "Voltar"), com a
 * confirmação no mesmo diálogo da troca de bateria das Configurações. O foco começa em "Continuar a
 * rodada"; ele, o X, o Esc e o clique no véu mantêm a rodada e devolvem o foco ao botão. Ao recomeçar, a
 * tela inteira remonta e leva o foco pro título dela (o diálogo não devolve o foco a um botão que saiu).
 */
export function RecomecarRodada({ desabilitado = false, aoMudarAberto, focarSemBotao, aoRecomecar }: Props) {
  const gatilho = useRef<HTMLButtonElement>(null);
  const continuar = useRef<HTMLButtonElement>(null);
  const recomecando = useRef(false);
  // O último `focarSemBotao` (a limpeza abaixo roda uma vez só, quando o botão sai da tela).
  const focarFora = useRef(focarSemBotao);
  useEffect(() => {
    focarFora.current = focarSemBotao;
  }, [focarSemBotao]);
  // v0.12.1: o botão sai da tela com o foco nele. Na limpeza do layout o nó ainda está na página (o React
  // tira depois), então dá pra ver se o foco estava nele. No recomeço o foco está no diálogo: não entra.
  useLayoutEffect(() => {
    const botao = gatilho.current;
    return () => {
      if (botao && document.activeElement === botao) focarFora.current?.();
    };
  }, []);

  return (
    <Dialog onOpenChange={aoMudarAberto}>
      <DialogTrigger asChild>
        {/* O data-slot do botão (o do gatilho tiraria dele o chanfro da Garagem, que o "Voltar" tem). */}
        <Button ref={gatilho} type="button" variant="outline" data-slot="button" disabled={desabilitado}>
          Recomeçar rodada
        </Button>
      </DialogTrigger>
      <DialogContent
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          continuar.current?.focus();
        }}
        onCloseAutoFocus={(e) => {
          // Com o botão na tela, o Radix devolve o foco a ele. Recomeçou: a tela nova foca o título.
          if (gatilho.current && !recomecando.current) return;
          e.preventDefault();
          if (!recomecando.current) focarFora.current?.();
        }}
      >
        <DialogHeader>
          <DialogTitle>{CONFIRMAR_RECOMECAR.titulo}</DialogTitle>
          <DialogDescription>{CONFIRMAR_RECOMECAR.texto}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <DialogClose asChild>
            <Button ref={continuar} type="button" variant="outline">
              {CONFIRMAR_RECOMECAR.continuar}
            </Button>
          </DialogClose>
          <DialogClose asChild>
            <Button
              type="button"
              onClick={() => {
                recomecando.current = true;
                aoRecomecar();
              }}
            >
              {CONFIRMAR_RECOMECAR.acao}
            </Button>
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
