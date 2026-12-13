import { Fragment, useId, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Painel } from '../../components/Painel';
import { useDados } from '../../dados';
import { BASE_BLENDER } from '../../domain/blender/baseBlenderDados';
import { bateriaDe, ehTipoBateria } from '../../domain/perfil';
import type { TipoBateria } from '../../domain/tipos';
import { usePerfil } from '../../perfil';
import { usePlataforma } from '../../platform/plataforma';
import { suporteBlenderDoPerfil } from '../NovaRodada/blender';
import {
  avisoDaTroca,
  cartoesDaBateria,
  confirmacaoDaTroca,
  motivoSemBlender,
  precisaConfirmar,
} from './cartoesBateria';

/**
 * v0.12.0 (Parte 2, escolha "B" do canvas): o bloco "Bateria de testes" da aba Configurações, acima do
 * "Tema". Dois cartões de rádio (Clássica e Blender) com o que cada uma roda, o tempo, a placa de vídeo
 * aceita e a base. Fica no perfil (`atualizarPerfil`), como o tema. O cartão Blender fica desabilitado,
 * com o motivo, quando a placa do perfil não roda no Blender 4.5; trocar com rodadas salvas pede
 * confirmação (rodadas de baterias diferentes não se comparam).
 */
export function EscolhaBateria() {
  const { perfil, atualizarPerfil } = usePerfil();
  // As rodadas salvas (as de exemplo não contam: não são do perfil).
  const { rodadas } = useDados();
  const plataforma = usePlataforma();
  const id = useId();
  const atual = bateriaDe(perfil);
  const suporte = useMemo(() => suporteBlenderDoPerfil(perfil.specs, BASE_BLENDER), [perfil.specs]);
  const motivo = motivoSemBlender(suporte);
  const cartoes = cartoesDaBateria({ desktop: plataforma.tipo === 'desktop', baseBlender: BASE_BLENDER });
  // A troca esperando o "sim" (só com rodadas salvas).
  const [pedida, setPedida] = useState<TipoBateria | null>(null);
  const [aviso, setAviso] = useState('');
  // v0.13.0: o grupo de rádios, pra devolver o foco ao marcado quando a confirmação fecha.
  const grupo = useRef<HTMLDivElement>(null);
  const confirmacao = pedida ? confirmacaoDaTroca(pedida) : null;

  function trocar(nova: TipoBateria) {
    atualizarPerfil((p) => ({ ...p, bateria: nova }));
    setAviso(avisoDaTroca(nova));
  }

  function escolher(valor: string) {
    if (!ehTipoBateria(valor) || valor === atual) return;
    if (valor === 'blender' && motivo) return;
    if (precisaConfirmar(atual, valor, rodadas.length)) setPedida(valor);
    else trocar(valor);
  }

  return (
    <Painel titulo="Bateria de testes">
      <p className="mudo bateria-escolha-texto">
        Escolha uma. Rodadas de baterias diferentes não se comparam: a nota, o placar e o Comparar ficam separados por
        bateria.
      </p>
      <RadioGroup
        ref={grupo}
        className="bateria-escolha-grade"
        aria-label="Bateria de testes"
        value={atual}
        onValueChange={escolher}
      >
        {cartoes.map((c) => {
          const desabilitado = c.id === 'blender' && motivo !== null;
          const idItem = `${id}-${c.id}`;
          return (
            <Label
              key={c.id}
              htmlFor={idItem}
              className={desabilitado ? 'bateria-cartao bateria-cartao--off' : 'bateria-cartao'}
            >
              <span className="bateria-cartao-topo">
                <RadioGroupItem
                  id={idItem}
                  value={c.id}
                  disabled={desabilitado}
                  aria-labelledby={`${idItem}-nome`}
                  aria-describedby={`${idItem}-desc`}
                />
                <span className="bateria-cartao-nome" id={`${idItem}-nome`}>
                  {c.nome}
                </span>
              </span>
              <span className="bateria-cartao-corpo" id={`${idItem}-desc`}>
                {desabilitado ? <span className="bateria-cartao-motivo">{motivo}</span> : null}
                <span className="bateria-cartao-texto">{c.texto}</span>
                <span className="bateria-ficha">
                  {c.ficha.map((l) => (
                    <Fragment key={l.rotulo}>
                      <span className="bateria-ficha-rotulo">
                        {l.rotulo}
                        <span className="sr-only">: </span>
                      </span>
                      <span className="bateria-ficha-valor">
                        {l.valor}
                        <span className="sr-only">. </span>
                      </span>
                    </Fragment>
                  ))}
                </span>
                {c.nota ? <span className="bateria-cartao-nota">{c.nota}</span> : null}
                {c.aviso ? <span className="bateria-cartao-aviso">{c.aviso}</span> : null}
              </span>
            </Label>
          );
        })}
      </RadioGroup>
      {/* Sempre no DOM (muda só o texto), pra o leitor de tela anunciar a troca. */}
      <p className={aviso ? 'mudo bateria-escolha-aviso' : 'sr-only'} role="status">
        {aviso}
      </p>

      <Dialog
        open={pedida !== null}
        onOpenChange={(aberto) => {
          if (!aberto) setPedida(null);
        }}
      >
        {confirmacao && pedida ? (
          <DialogContent
            onCloseAutoFocus={(e) => {
              // v0.13.0: sem DialogTrigger, o Radix deixaria o foco cair no <body>. Volta pro rádio
              // marcado (lido na hora de fechar: depois de "Trocar", já é o novo).
              e.preventDefault();
              grupo.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus();
            }}
          >
            <DialogHeader>
              <DialogTitle>{confirmacao.titulo}</DialogTitle>
              <DialogDescription>{confirmacao.texto}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  Cancelar
                </Button>
              </DialogClose>
              <DialogClose asChild>
                <Button type="button" onClick={() => trocar(pedida)}>
                  {confirmacao.acao}
                </Button>
              </DialogClose>
            </DialogFooter>
          </DialogContent>
        ) : null}
      </Dialog>
    </Painel>
  );
}
