import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { emOrdemDeData, notasDasRodadas } from '../../data/derivados';
import { perfilExemplo, rodadasExemplo, specsExemplo } from '../../data/exemplo';
import { BASE } from '../../domain/base';
import { dataLocalIso, montarRelatorio, type Relatorio } from '../../domain/relatorio';
import { criarPlataformaElectron } from '../../platform/electron';
import { criarPlataformaNavegador } from '../../platform/navegador';
import { RelatorioPdf } from './RelatorioPdf';

type Estado = { tipo: 'lendo' } | { tipo: 'pronto'; rel: Relatorio } | { tipo: 'erro'; texto: string };

/** Espera as fontes e dois quadros: o PDF (ou a impressão) sai com o relatório já pintado. */
async function esperarPintar(): Promise<void> {
  try {
    await document.fonts.ready;
  } catch {
    // Sem a API de fontes: segue com o que tem.
  }
  // Janela oculta pode não ter quadro de animação: o relógio garante a saída.
  await Promise.race([
    new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    new Promise<void>((r) => window.setTimeout(r, 400)),
  ]);
}

/**
 * O app em modo relatório (v0.10.0): só a folha do relatório, sempre clara. No desktop abre numa janela
 * oculta (o processo principal espera o "pronto" e tira o PDF); no navegador, numa janela nova que
 * chama a impressão ("Salvar como PDF"). Lê o perfil e as rodadas pela mesma plataforma do app; com
 * `exemplo`, as rodadas e as peças de exemplo, com a marca EXEMPLO.
 */
export function ModoRelatorio({ rodadaId, exemplo }: { rodadaId: string; exemplo: boolean }) {
  const plataforma = useMemo(
    () => (window.benchmaxxing ? criarPlataformaElectron(window.benchmaxxing) : criarPlataformaNavegador()),
    [],
  );
  const [estado, setEstado] = useState<Estado>({ tipo: 'lendo' });
  // O "pronto" sai uma vez só (o StrictMode roda os efeitos duas vezes no desenvolvimento).
  const avisado = useRef(false);

  useLayoutEffect(() => {
    const raiz = document.documentElement;
    raiz.dataset.tema = 'claro';
    raiz.dataset.relatorio = '';
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (meta) meta.content = 'light';
    document.title = 'Benchmaxxing · relatório';
  }, []);

  useEffect(() => {
    let vivo = true;
    (async () => {
      const perfil = (await plataforma.lerPerfil()) ?? perfilExemplo;
      const rodadas = exemplo ? rodadasExemplo : emOrdemDeData(await plataforma.listarRodadas());
      const notas = notasDasRodadas(rodadas, exemplo ? specsExemplo : perfil.specs);
      const rodada = rodadas.find((r) => r.id === rodadaId);
      const nota = rodada ? notas.get(rodada.id) : undefined;
      if (!vivo) return;
      if (!rodada || !nota) {
        setEstado({ tipo: 'erro', texto: 'Esta rodada não existe mais. Volte ao app e escolha outra.' });
        return;
      }
      const rel = montarRelatorio(rodada, nota, rodadas, notas, nota.specs, BASE, {
        hoje: dataLocalIso(new Date()),
        versaoApp: __VERSAO__,
        exemplo,
        iniciais: perfil.iniciais,
      });
      setEstado({ tipo: 'pronto', rel });
    })().catch((erro: unknown) => {
      console.warn('Não deu pra montar o relatório.', erro);
      if (vivo) setEstado({ tipo: 'erro', texto: 'Não deu pra montar o relatório. Volte ao app e tente de novo.' });
    });
    return () => {
      vivo = false;
    };
  }, [plataforma, rodadaId, exemplo]);

  useEffect(() => {
    if (estado.tipo === 'lendo' || avisado.current) return;
    avisado.current = true;
    if (estado.tipo === 'erro') {
      plataforma.relatorioPronto(false);
      return;
    }
    void esperarPintar().then(() => plataforma.relatorioPronto(true));
  }, [estado, plataforma]);

  if (estado.tipo === 'lendo') {
    return (
      <p className="rel-estado" role="status">
        Montando o relatório…
      </p>
    );
  }
  if (estado.tipo === 'erro') {
    return (
      <p className="rel-estado" role="alert">
        {estado.texto}
      </p>
    );
  }
  return (
    <>
      {plataforma.tipo === 'navegador' ? (
        <div className="rel-acoes">
          <Button type="button" onClick={() => window.print()}>
            Imprimir ou salvar em PDF
          </Button>
        </div>
      ) : null}
      <RelatorioPdf rel={estado.rel} />
    </>
  );
}
