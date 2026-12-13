import { useRef, useState, type Ref } from 'react';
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
import { usePerfil } from '../../perfil';
import { ConfirmarPararDialogo } from './ConfirmarParar';
import { EscolhaJogos, type EscolhaJogosAlca } from './EscolhaJogos';

/** "+ Acompanhar outro jogo": o mesmo formulário do passo 3 da boas-vindas, num Dialog; grava no perfil. */
export function AcompanharJogoDialogo({
  tamanho = 'default',
  botaoRef,
}: {
  tamanho?: 'default' | 'sm';
  /** O botão "+ Acompanhar outro jogo": recebe o foco depois de "Parar de acompanhar". */
  botaoRef?: Ref<HTMLButtonElement>;
}) {
  const { perfil, atualizarPerfil } = usePerfil();
  const [aberto, setAberto] = useState(false);
  const [rascunho, setRascunho] = useState<JogoAcompanhado[]>(perfil.jogos);
  // v0.13.0: o "Salvar jogos" leva também o nome digitado em "+ Outro jogo" e não adicionado.
  const escolhaRef = useRef<EscolhaJogosAlca>(null);

  return (
    <Dialog
      open={aberto}
      onOpenChange={(a) => {
        if (a) setRascunho(perfil.jogos);
        setAberto(a);
      }}
    >
      <DialogTrigger asChild>
        <Button ref={botaoRef} type="button" variant="outline" size={tamanho}>
          + Acompanhar outro jogo
        </Button>
      </DialogTrigger>
      <DialogContent className="dialogo-jogos sm:max-w-[44rem]">
        <DialogHeader>
          <DialogTitle>Jogos acompanhados</DialogTitle>
          <DialogDescription>
            Ligue os jogos que você quer medir em cada rodada. Resolução, preset e trecho se repetem nas próximas
            rodadas, pra comparação valer. Os jogos ficam fora da nota.
          </DialogDescription>
        </DialogHeader>
        <EscolhaJogos
          ref={escolhaRef}
          jogos={rascunho}
          aoMudar={setRascunho}
          confirmarDesligar={new Set(perfil.jogos.map((j) => j.id))}
        />
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancelar
            </Button>
          </DialogClose>
          <Button
            type="button"
            onClick={() => {
              const jogos = escolhaRef.current ? escolhaRef.current.jogosParaSalvar() : rascunho;
              if (!jogos) return;
              atualizarPerfil((p) => ({ ...p, jogos }));
              setAberto(false);
            }}
          >
            Salvar jogos
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * "Parar de acompanhar": confirma no próprio diálogo. As medições antigas continuam nas rodadas.
 * Confirmado, o botão some com o jogo: no onCloseAutoFocus (o FocusScope do Radix dispara mesmo com o
 * diálogo desmontado), `focarDepois` leva o foco ao "+ Acompanhar outro jogo" da mesma seção, em vez
 * de deixá-lo cair no body.
 */
export function PararDeAcompanharDialogo({ jogo, focarDepois }: { jogo: JogoAcompanhado; focarDepois?: () => void }) {
  const { atualizarPerfil } = usePerfil();
  const confirmou = useRef(false);
  return (
    <ConfirmarPararDialogo
      jogo={jogo}
      gatilho={
        <Button type="button" variant="ghost" size="sm" aria-label={`Parar de acompanhar ${jogo.nome}`}>
          Parar de acompanhar
        </Button>
      }
      aoConfirmar={() => {
        confirmou.current = true;
        atualizarPerfil((p) => ({ ...p, jogos: p.jogos.filter((j) => j.id !== jogo.id) }));
      }}
      aoFecharFoco={(e) => {
        if (!confirmou.current || !focarDepois) return;
        e.preventDefault();
        focarDepois();
      }}
    />
  );
}
