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

/**
 * O que depende de nota, com dados reais: a nota só existe na 0.9.0 (base de peças). `compacto`:
 * uma linha só, pra painéis menores (as barras de nota por peça).
 */
export function NotaAindaNaoExiste({ compacto = false }: { compacto?: boolean }) {
  const { rodadas, carregando } = useDados();
  const irPara = useIrPara();
  const semRodada = rodadas.length === 0;

  if (carregando && !compacto) return <CarregandoRodadas />;

  if (compacto) {
    return (
      <EstadoVazio acoes={<BotaoVerExemplo tamanho="sm" />}>
        <p className="mudo">A nota ainda não existe: ela sai com a base de peças (versão 0.9.0).</p>
      </EstadoVazio>
    );
  }

  return (
    <EstadoVazio
      titulo="A nota ainda não existe"
      acoes={
        <>
          {semRodada ? (
            <Button type="button" onClick={() => irPara('nova-rodada')}>
              Fazer a primeira rodada
            </Button>
          ) : null}
          <BotaoVerExemplo variante={semRodada ? 'outline' : 'default'} />
        </>
      }
    >
      <p>
        {semRodada ? 'Nenhuma rodada salva ainda.' : 'Sua rodada está salva.'} A nota de cada peça sai quando a base de
        peças estiver pronta (versão 0.9.0). Até lá, veja como vai ficar com os dados de exemplo.
      </p>
    </EstadoVazio>
  );
}
