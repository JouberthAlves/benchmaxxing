import { lazy, Suspense } from 'react';
import { App } from './App';
import { pedidoDoRelatorio } from './domain/relatorio';

/** v0.10.0: o modo relatório (`?relatorio=<id>`) só carrega quando é pedido. */
const ModoRelatorio = lazy(() =>
  import('./screens/Relatorio/ModoRelatorio').then((m) => ({ default: m.ModoRelatorio })),
);

/** O pedido do modo relatório, lido uma vez da URL (a página não muda de modo depois de abrir). */
const relatorio = pedidoDoRelatorio(window.location.search);

/**
 * A raiz da página: o app, ou só a folha do relatório (v0.10.0) quando a URL pede
 * (`?relatorio=<id>`, na janela oculta do PDF no desktop ou na janela de impressão do navegador).
 */
export function Raiz() {
  if (!relatorio) return <App />;
  return (
    <Suspense fallback={null}>
      <ModoRelatorio rodadaId={relatorio.rodadaId} exemplo={relatorio.exemplo} />
    </Suspense>
  );
}
