import { useEffect, useMemo, useRef, useState } from 'react';
import { Dialog as DialogPrimitive } from 'radix-ui';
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
import { usePrefereMenosMovimento } from '../../components/movimento';
import { BASE_BLENDER } from '../../domain/blender/baseBlenderDados';
import { VERSAO_BLENDER } from '../../domain/blender/tipos';
import { usePerfil } from '../../perfil';
import { usePlataforma } from '../../platform/plataforma';
import {
  anuncioDoAndamento,
  cartaoMedia,
  cartaoProcessador,
  cenaDaVez,
  dispositivoDaCena,
  ENQUANTO_RODA,
  fracaoDoAndamento,
  linhaDoAndamento,
  processadorDoPerfil,
  rastreador,
  textoDaCena,
  ultimoAviso,
  type EstadoDaCena,
} from './blender';
import { cancelarTarefaBlender, useTarefaBlender, type TarefaBlender } from './tarefaBlender';

interface Props {
  /** A tela cheia fechou (a bateria terminou ou foi cancelada): o foco volta pro item Blender. */
  aoFechar: () => void;
}

/** O que o leitor de tela ouve de cada cena do rastreador, além do valor que aparece. */
const ESTADO_NO_LEITOR: Readonly<Record<EstadoDaCena, string>> = {
  fila: 'na fila',
  rodando: '',
  feita: '',
  falhou: '',
};

/**
 * v0.12.0 (artboard "2" do canvas, escolha do usuário): o Blender rodando em tela cheia, por cima do app
 * inteiro (não é outra janela). Fica montada enquanto a tarefa do Blender roda (`tarefaBlender.ts`).
 * É um diálogo modal do Radix num portal: `role="dialog"`, `aria-modal`, o foco preso aqui e o resto do
 * app inerte. No alto, o rastreador das cenas (Processador e Placa de vídeo); no meio, a cena da vez
 * grande, o dispositivo, o tempo, a barra e "Cena N de 6 · faltam uns X min"; embaixo, o processador
 * pronto (amostras por minuto e nota), a média do modelo no Open Data e o aviso do PC em 100%.
 * "Cancelar" e o Esc pedem confirmação. A região viva fala só quando a cena muda. Com movimento
 * reduzido, as barras e a cena trocam sem animação. v0.12.1: as fases da cena pelos avisos do launcher:
 * aquecendo ("Aquecendo · há 0:05", a barra da cena sem medida) e renderizando ("Renderizando: 0:12 de
 * 0:30", a barra no tempo sobre os 30 s); a região viva fala cada troca de fase uma vez.
 */
export function TelaBlender({ aoFechar }: Props) {
  const { tarefa } = useTarefaBlender();
  if (tarefa.tipo !== 'rodando') return null;
  // A chave recomeça a tela (o relógio e a confirmação) a cada bateria.
  return <TelaRodando key={tarefa.id} tarefa={tarefa} aoFechar={aoFechar} />;
}

function TelaRodando({ tarefa, aoFechar }: Props & { tarefa: Extract<TarefaBlender, { tipo: 'rodando' }> }) {
  const { blenderCancelar } = usePlataforma();
  const { perfil } = usePerfil();
  const reduzido = usePrefereMenosMovimento();
  const titulo = useRef<HTMLHeadingElement>(null);
  const [confirmando, setConfirmando] = useState(false);
  // O relógio da tela anda de segundo em segundo (o tempo da cena e o "faltam uns X min").
  const [relogioTela, setRelogioTela] = useState(tarefa.inicio);
  useEffect(() => {
    const t = window.setInterval(() => setRelogioTela(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  const cpu = useMemo(() => processadorDoPerfil(perfil.specs), [perfil.specs]);

  const { fila, rotulos } = tarefa;
  // Um aviso de cena (ou de fase) pode chegar entre dois tiques: o relógio nunca fica atrás dele.
  const agora = Math.max(relogioTela, ultimoAviso(fila, tarefa.inicio));
  const vez = cenaDaVez(fila);
  const grupos = rastreador(fila, rotulos, agora);
  const fracao = fracaoDoAndamento(fila, agora);
  const cartoes = [cartaoProcessador(fila, BASE_BLENDER, cpu), cartaoMedia(fila, BASE_BLENDER, cpu)];
  const ultima = fila[fila.length - 1];

  function pedirCancelar() {
    if (!tarefa.cancelando) setConfirmando(true);
  }

  function cancelar() {
    setConfirmando(false);
    cancelarTarefaBlender(blenderCancelar);
  }

  return (
    <DialogPrimitive.Root open>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="blender-tela-veu" />
        <DialogPrimitive.Content
          className={reduzido ? 'blender-tela sem-movimento' : 'blender-tela'}
          aria-modal="true"
          onOpenAutoFocus={(e) => {
            // O foco vai pro título (o leitor anuncia onde está); nunca no "Cancelar", pra um Enter
            // perdido não pedir o cancelamento.
            e.preventDefault();
            titulo.current?.focus();
          }}
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            aoFechar();
          }}
          onEscapeKeyDown={(e) => {
            e.preventDefault();
            pedirCancelar();
          }}
          onPointerDownOutside={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
        >
          <div className="blender-tela-coluna">
            <header className="blender-tela-cab">
              <DialogPrimitive.Title asChild>
                <h2 className="blender-tela-titulo" ref={titulo} tabIndex={-1}>
                  Bench<span className="blender-tela-maxx">maxx</span>ing{' '}
                  <span className="blender-tela-sub">· Bateria Blender {VERSAO_BLENDER}</span>
                </h2>
              </DialogPrimitive.Title>
              <Button
                type="button"
                variant="outline"
                className="blender-tela-cancelar"
                disabled={tarefa.cancelando || !blenderCancelar}
                onClick={pedirCancelar}
              >
                {tarefa.cancelando ? 'Cancelando…' : 'Cancelar'}
              </Button>
            </header>

            <div className="blender-rastreador">
              {grupos.map((g) => (
                <section key={g.alvo} className="blender-grupo" aria-label={`${g.titulo}: ${g.peca}`}>
                  <div className="blender-grupo-cab">
                    <span className="blender-grupo-titulo">{g.titulo}</span>
                    <span className="blender-grupo-peca">{g.peca}</span>
                  </div>
                  <ol className="blender-cenas">
                    {g.cenas.map((c) => (
                      <li
                        key={c.cena}
                        className={`blender-cena blender-cena--${c.estado}${c.fracao === null ? ' blender-cena--aquecendo' : ''}`}
                      >
                        <span className="blender-cena-barra" aria-hidden="true">
                          {/* v0.12.1: aquecendo, a barra sem medida (um trecho correndo). A chave troca o
                              elemento quando a medida chega (no render): sem ela, a transição de 1 s
                              sairia da barra inteira até o zero. */}
                          <span
                            key={c.fracao === null ? 'sem-medida' : 'medida'}
                            className="blender-cena-cheia"
                            style={c.fracao === null ? undefined : { transform: `scaleX(${c.fracao})` }}
                          />
                        </span>
                        <span className="blender-cena-linha">
                          <span className="blender-cena-nome">{c.cena}</span>
                          <span className="blender-cena-valor num">
                            {c.valor}
                            {c.estado === 'feita' && c.valor !== 'pronta' ? <span className="sr-only"> amostras por minuto</span> : null}
                            {ESTADO_NO_LEITOR[c.estado] ? <span className="sr-only">{ESTADO_NO_LEITOR[c.estado]}</span> : null}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
            </div>

            <div className="blender-centro">
              <p className="blender-centro-dispositivo">
                {dispositivoDaCena(vez?.cena.alvo ?? ultima?.alvo ?? 'cpu', rotulos)}
              </p>
              <p
                key={vez ? `${vez.cena.alvo}-${vez.cena.cena}` : 'fim'}
                className="blender-centro-cena"
              >
                {vez?.cena.cena ?? ultima?.cena ?? ''}
              </p>
              <p className="blender-centro-tempo num">{textoDaCena(vez?.cena ?? null, agora)}</p>
              <div className="blender-barra blender-barra--grande" aria-hidden="true">
                <span className="blender-barra-cheia" style={{ transform: `scaleX(${fracao})` }} />
              </div>
              <p className="blender-centro-andamento num">{linhaDoAndamento(fila, agora)}</p>
            </div>

            <div className="blender-cartoes">
              {cartoes.map((c) => (
                <div key={c.rotulo} className="painel blender-cartao">
                  <p className="blender-cartao-rotulo">{c.rotulo}</p>
                  <p className="blender-cartao-valor num">{c.valor}</p>
                  <p className="blender-cartao-detalhe">{c.detalhe}</p>
                </div>
              ))}
              <div className="painel blender-cartao">
                <p className="blender-cartao-rotulo">Enquanto roda</p>
                <DialogPrimitive.Description className="blender-cartao-texto">
                  {ENQUANTO_RODA}
                </DialogPrimitive.Description>
              </div>
            </div>

            {/* Região viva: muda só quando a cena muda (o tempo não é anunciado a cada segundo). */}
            <p className="sr-only" role="status">
              {tarefa.cancelando ? 'Cancelando o Blender.' : anuncioDoAndamento(fila)}
            </p>
          </div>

          <Dialog open={confirmando} onOpenChange={setConfirmando}>
            <DialogContent showCloseButton={false}>
              <DialogHeader>
                <DialogTitle>Cancelar o Blender?</DialogTitle>
                <DialogDescription>
                  O Blender para na hora e as cenas que faltam não rodam: nada do Blender desta vez vale. Dá pra rodar
                  de novo depois.
                </DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="outline">
                    Continuar rodando
                  </Button>
                </DialogClose>
                <Button type="button" onClick={cancelar}>
                  Cancelar o Blender
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
