import { useEffect, useRef, useState } from 'react';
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
import { usePlataforma } from '../../platform/plataforma';
import { ERRO_FURMARK } from '../../platform/ponte';

type Fase = 'parado' | 'confirmando' | 'rodando' | 'lendo';

interface Props {
  aoArquivo: (arquivo: File) => void;
  /**
   * v0.12.1: o FurMark começou (true) ou parou (false) de rodar pelo app, contando a leitura da
   * pontuação; sair da tela no meio também avisa o false. A Nova rodada usa no "Recomeçar rodada".
   */
  aoMudarRodando?: (rodando: boolean) => void;
}

/**
 * v0.9.1: "Rodar pelo app" no item do FurMark 2 (só no desktop e com o FurMark 2 achado nos caminhos
 * fixos; senão, nada). Pede confirmação, roda (até 60 s em tela cheia, com "Cancelar") e, no fim,
 * entrega o `_scores.csv` ao mesmo caminho de um arquivo solto no item (o importador de sempre, os
 * mesmos avisos).
 * Se o componente sai da tela no meio do teste (troca de passo, o item ficou feito por outro caminho
 * ou, v0.12.1, a rodada recomeçou), o FurMark é cancelado: sem isso, ele seguiria rodando sem
 * "Cancelar" na tela e com o resultado jogado fora.
 * v1.5.0: o FurMark pedido pelo Claude (MCP) que terminou com pontuação entra aqui como o resultado
 * deste botão, enquanto o item do FurMark está na tela; fora dela, o `_scores.csv` fica achável pela
 * procura de arquivos de hoje. Nada é salvo como rodada sem a pessoa salvar.
 */
export function RodarFurmark({ aoArquivo, aoMudarRodando }: Props) {
  const plataforma = usePlataforma();
  const { furmarkStatus, rodarFurmark, cancelarFurmark, lerArquivoAchado, aoFurmarkDoClaude } = plataforma;
  const disponivel = plataforma.tipo === 'desktop' && Boolean(furmarkStatus && rodarFurmark && lerArquivoAchado);
  const [instalado, setInstalado] = useState(false);
  const [fase, setFase] = useState<Fase>('parado');
  const [erro, setErro] = useState('');
  const montado = useRef(true);
  // v0.13.0: pra onde o foco volta quando a confirmação fecha (ver o onCloseAutoFocus).
  const rodarRef = useRef<HTMLButtonElement>(null);
  const cancelarRodandoRef = useRef<HTMLButtonElement>(null);
  // Execução em curso (do clique em "Rodar" até o main responder): trava o segundo clique e diz se
  // precisa cancelar ao sair da tela.
  const emCurso = useRef(false);
  const cancelar = useRef(cancelarFurmark);
  useEffect(() => {
    cancelar.current = cancelarFurmark;
  }, [cancelarFurmark]);

  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
      if (emCurso.current) void cancelar.current?.().catch(() => undefined);
    };
  }, []);

  // v0.12.1: quem está em volta fica sabendo enquanto roda (até a pontuação ser lida, ou sair da tela).
  const ocupado = fase === 'rodando' || fase === 'lendo';
  const avisarRodando = useRef(aoMudarRodando);
  useEffect(() => {
    avisarRodando.current = aoMudarRodando;
  }, [aoMudarRodando]);
  useEffect(() => {
    if (!ocupado) return;
    avisarRodando.current?.(true);
    return () => avisarRodando.current?.(false);
  }, [ocupado]);

  // v1.5.0: o resultado do FurMark pedido pelo Claude segue o mesmo caminho do "Rodar pelo app".
  const entregar = useRef(aoArquivo);
  useEffect(() => {
    entregar.current = aoArquivo;
  }, [aoArquivo]);
  useEffect(() => {
    if (!disponivel || !aoFurmarkDoClaude || !lerArquivoAchado) return;
    return aoFurmarkDoClaude((achado) => {
      setErro('');
      lerArquivoAchado(achado).then(
        (arquivo) => {
          if (montado.current) entregar.current(arquivo);
        },
        () => {
          if (montado.current) setErro(ERRO_FURMARK);
        },
      );
    });
  }, [disponivel, aoFurmarkDoClaude, lerArquivoAchado]);

  useEffect(() => {
    if (!disponivel || !furmarkStatus) return;
    let vivo = true;
    void furmarkStatus().then((s) => {
      if (vivo) setInstalado(s.instalado);
    });
    return () => {
      vivo = false;
    };
  }, [disponivel, furmarkStatus]);

  if (!disponivel || !instalado) return null;

  async function rodar() {
    // Clique duplo no "Rodar" (ou Enter segurado) não abre um segundo pedido.
    if (!rodarFurmark || !lerArquivoAchado || emCurso.current) return;
    emCurso.current = true;
    setErro('');
    setFase('rodando');
    let fim: Awaited<ReturnType<typeof rodarFurmark>>;
    try {
      fim = await rodarFurmark();
    } finally {
      emCurso.current = false;
    }
    if (!montado.current) return;
    if (!fim.ok) {
      setFase('parado');
      if (!fim.cancelado) setErro(fim.erro ?? ERRO_FURMARK);
      return;
    }
    setFase('lendo');
    try {
      const arquivo = await lerArquivoAchado(fim.arquivo);
      if (!montado.current) return;
      aoArquivo(arquivo);
    } catch {
      if (montado.current) setErro(ERRO_FURMARK);
    } finally {
      if (montado.current) setFase('parado');
    }
  }

  return (
    <div className="bench-marca bench-furmark">
      {ocupado ? (
        <>
          <span className="bench-marca-texto" role="status">
            {fase === 'rodando' ? 'Rodando o FurMark… (até 60 s)' : 'Lendo a pontuação do FurMark…'}
          </span>
          {fase === 'rodando' && cancelarFurmark ? (
            <Button
              ref={cancelarRodandoRef}
              type="button"
              variant="outline"
              onClick={() => void cancelarFurmark().catch(() => undefined)}
            >
              Cancelar
            </Button>
          ) : null}
        </>
      ) : (
        <Button ref={rodarRef} type="button" variant="outline" onClick={() => setFase('confirmando')}>
          Rodar pelo app
        </Button>
      )}
      {erro && !ocupado ? (
        <p className="campo-erro bench-furmark-erro" role="alert">
          {erro}
        </p>
      ) : null}
      <Dialog open={fase === 'confirmando'} onOpenChange={(aberto) => !aberto && setFase((f) => (f === 'confirmando' ? 'parado' : f))}>
        <DialogContent
          onCloseAutoFocus={(e) => {
            // v0.13.0: sem DialogTrigger, o Radix mandaria o foco pro <body>. Vai pro botão que estiver na
            // tela ao fechar: o Cancelar da medição (depois de "Rodar") ou o "Rodar pelo app" (Esc, Cancelar).
            e.preventDefault();
            (cancelarRodandoRef.current ?? rodarRef.current)?.focus();
          }}
        >
          <DialogHeader>
            <DialogTitle>Rodar o FurMark 2 pelo app?</DialogTitle>
            <DialogDescription>
              O FurMark vai abrir em tela cheia por 60 s e esquentar a placa de vídeo. Deixe o PC parado até ele fechar.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button type="button" onClick={() => void rodar()}>
              Rodar
            </Button>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancelar
              </Button>
            </DialogClose>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
