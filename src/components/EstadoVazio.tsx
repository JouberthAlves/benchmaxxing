import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { useDados } from '../dados';
import { useIrPara } from '../navegacao';

/** Estado vazio (v0.7.0): título, texto e ações, dentro de um painel. */
export function EstadoVazio({ titulo, children, acoes }: { titulo?: ReactNode; children: ReactNode; acoes?: ReactNode }) {
  return (
    <div className="vazio">
      {titulo ? <p className="vazio-titulo">{titulo}</p> : null}
      <div className="vazio-texto">{children}</div>
      {acoes ? <div className="botoes">{acoes}</div> : null}
    </div>
  );
}

/**
 * "Ver com dados de exemplo": liga a chave do pé da coluna de abas. O botão some com a troca de
 * conteúdo: o foco vai pro painel da tela (o mesmo lugar das outras navegações), não pro body.
 */
export function BotaoVerExemplo({
  variante = 'outline',
  tamanho = 'default',
}: {
  variante?: 'default' | 'outline';
  tamanho?: 'default' | 'sm';
}) {
  const { setVerExemplo } = useDados();
  return (
    <Button
      type="button"
      variant={variante}
      size={tamanho}
      onClick={(e) => {
        const painel = e.currentTarget.closest<HTMLElement>('[role="tabpanel"]');
        setVerExemplo(true);
        // Depois do React trocar o conteúdo (o painel em si continua o mesmo).
        requestAnimationFrame(() => {
          if (painel?.isConnected) painel.focus({ preventScroll: true });
        });
      }}
    >
      Ver com dados de exemplo
    </Button>
  );
}

/** Enquanto a primeira leitura das rodadas não volta: nada de "Nenhuma rodada" pra quem já tem. */
export function CarregandoRodadas() {
  return (
    <p className="mudo" role="status">
      Carregando as rodadas…
    </p>
  );
}

/** v0.9.0: a nota sai da primeira rodada (texto do estado vazio da Nota e das barras). */
export const TEXTO_NOTA_SEM_RODADA = 'A nota sai da sua primeira rodada.';

/**
 * O que depende de nota quando não há nenhuma rodada (v0.9.0; no lugar do antigo "a nota ainda não
 * existe"). `texto` troca a frase (o Ranking diz como o PC entra no placar). `compacto`: só o botão
 * pequeno de ver o exemplo, pra painéis menores.
 */
export function NotaSemRodada({ texto = TEXTO_NOTA_SEM_RODADA, compacto = false }: { texto?: string; compacto?: boolean }) {
  const { carregando, verExemplo } = useDados();
  const irPara = useIrPara();

  if (carregando && !compacto) return <CarregandoRodadas />;

  if (compacto) {
    return (
      <EstadoVazio acoes={verExemplo ? undefined : <BotaoVerExemplo tamanho="sm" />}>
        <p className="mudo">{texto}</p>
      </EstadoVazio>
    );
  }

  return (
    <EstadoVazio
      acoes={
        <>
          <Button type="button" onClick={() => irPara('nova-rodada')}>
            Fazer a primeira rodada
          </Button>
          {verExemplo ? null : <BotaoVerExemplo />}
        </>
      }
    >
      <p>{texto}</p>
    </EstadoVazio>
  );
}
