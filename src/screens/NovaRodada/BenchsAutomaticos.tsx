import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { fmt } from '../../domain/formato';
import { avaliarPeca, type PecaPontuada } from '../../domain/metodologia';
import type { BackendBlender } from '../../domain/referencias';
import { SITES_OFICIAIS } from '../../domain/sitesOficiais';
import type { ResultadoBench } from '../../domain/tipos';
import type { Plataforma } from '../../platform/plataforma';
import type { EstadoBenchs, IdExecutavel, ProgressoBench } from '../../platform/ponte';

interface Props {
  plataforma: Plataforma;
  /** Resultados do Blender já rodados nesta rodada. */
  executados: ResultadoBench[];
  /** O item do FurMark 2 da bateria já tem números (o FurMark rodado aqui é lido de lá). */
  furmarkFeito?: boolean;
  aoResultado: (r: ResultadoBench) => void;
  /** O FurMark terminou: a tela procura o _scores.csv de hoje e importa no item da bateria. */
  aoFurmarkTerminar: () => void;
}

const TESTES: { id: IdExecutavel; nome: string; mede: string; peca?: PecaPontuada }[] = [
  { id: 'blenderCpu', nome: 'Blender Benchmark · processador', mede: '3 cenas na CPU, uns 5 minutos', peca: 'cpu' },
  { id: 'blenderGpu', nome: 'Blender Benchmark · placa de vídeo', mede: '3 cenas na GPU, uns 3 minutos', peca: 'gpu' },
  { id: 'furmark2', nome: 'FurMark 2', mede: 'OpenGL, 1920×1080, 60 segundos (preenche o item do FurMark acima)' },
];

/** "melhor que 62% dos AMD Ryzen 7 5700X · 37º de 506 modelos" */
function resumoComparacao(r: ResultadoBench, peca: PecaPontuada): string {
  if (!r.blender) return '';
  const a = avaliarPeca(peca, {
    pontuacao: r.valores.pontuacao ?? 0,
    backend: r.blender.backend as BackendBlender,
    versaoBlender: r.blender.versao,
    nomePeca: r.blender.dispositivo,
  });
  if (!a) return 'Resultado fora das condições da base (versão ou modo diferente): sem comparação.';
  const partes = [];
  if (a.percentil !== null && a.modelo) partes.push(`melhor que ${a.percentil}% dos ${a.modelo.modelo}`);
  partes.push(`${a.posicao}º de ${a.totalModelos} modelos`);
  return partes.join(' · ');
}

export function BenchsAutomaticos({ plataforma, executados, furmarkFeito = false, aoResultado, aoFurmarkTerminar }: Props) {
  const [estado, setEstado] = useState<EstadoBenchs | null>(null);
  const [rodando, setRodando] = useState<string | null>(null);
  const [progresso, setProgresso] = useState<ProgressoBench | null>(null);
  const [erro, setErro] = useState<{ id: string; texto: string } | null>(null);

  const { estadoBenchs, baixarBlender, executarBench, cancelarBench, aoProgressoBench, abrirSiteOficial } = plataforma;

  useEffect(() => {
    if (!estadoBenchs) return;
    let vivo = true;
    void estadoBenchs().then((e) => vivo && setEstado(e));
    const parar = aoProgressoBench?.((p) => setProgresso(p));
    return () => {
      vivo = false;
      parar?.();
    };
  }, [estadoBenchs, aoProgressoBench]);

  // Navegador: os testes automáticos só existem no app de desktop.
  if (!estadoBenchs || !baixarBlender || !executarBench) return null;

  async function atualizar() {
    if (estadoBenchs) setEstado(await estadoBenchs());
  }

  async function baixar() {
    if (!baixarBlender) return;
    setRodando('blender');
    setErro(null);
    setProgresso(null);
    try {
      const r = await baixarBlender();
      if (!r.ok) setErro({ id: 'blender', texto: r.erro });
    } catch {
      setErro({ id: 'blender', texto: 'O download do Blender falhou. Tente de novo.' });
    }
    setRodando(null);
    setProgresso(null);
    await atualizar();
  }

  async function rodar(id: IdExecutavel) {
    if (!executarBench) return;
    setRodando(id);
    setErro(null);
    setProgresso(null);
    let fim: Awaited<ReturnType<typeof executarBench>>;
    try {
      fim = await executarBench(id);
    } catch {
      fim = { ok: false, erro: 'O teste falhou. Tente de novo.' };
    }
    setRodando(null);
    setProgresso(null);
    if (!fim.ok) {
      setErro({ id, texto: fim.erro });
      return;
    }
    if (fim.resultado) aoResultado(fim.resultado);
    if (id === 'furmark2') aoFurmarkTerminar();
  }

  const ocupado = rodando !== null;
  const blenderPronto = estado?.blender === true;

  return (
    <section className="automaticos" aria-labelledby="automaticos-titulo">
      <div className="bateria-topo">
        <h3 id="automaticos-titulo" className="automaticos-titulo">
          Testes automáticos <span className="etiqueta etiqueta--mudo">opcional</span>
        </h3>
        <p className="mudo">
          O app roda o teste, lê o resultado e compara com milhares de PCs do Blender Open Data. Feche jogos e
          programas pesados antes.
        </p>
      </div>

      <div className="bench-acoes">
        <Button type="button" disabled={ocupado || blenderPronto} onClick={() => void baixar()}>
          {blenderPronto ? 'Benchmarks baixados' : 'Baixar benchmarks'}
        </Button>
        <Collapsible className="automaticos-avancado">
          <CollapsibleTrigger asChild>
            <Button type="button" variant="outline">
              Avançado
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="automaticos-lista">
              <li>
                <span>Blender Benchmark (cerca de 1 GB, do site oficial do Blender)</span>
                <Button type="button" size="sm" variant="outline" disabled={ocupado || blenderPronto} onClick={() => void baixar()}>
                  {blenderPronto ? 'Baixado' : 'Baixar'}
                </Button>
              </li>
              <li>
                <span>FurMark 2 (instalado pelo site oficial)</span>
                {estado?.furmark ? (
                  <span className="etiqueta etiqueta--ok">instalado</span>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => void abrirSiteOficial?.(SITES_OFICIAIS.furmark2).then(atualizar)}
                  >
                    Abrir o site oficial
                  </Button>
                )}
              </li>
            </ul>
          </CollapsibleContent>
        </Collapsible>
      </div>

      {ocupado ? (
        <div className="automaticos-progresso">
          <p role="status" className="mudo">
            {progresso?.texto ?? 'Começando…'}
          </p>
          <progress max={1} {...(progresso?.fracao === undefined ? {} : { value: progresso.fracao })} aria-label="Progresso do teste" />
          <Button type="button" variant="outline" size="sm" onClick={() => void cancelarBench?.()}>
            Cancelar
          </Button>
        </div>
      ) : null}
      {erro?.id === 'blender' ? (
        <p className="bench-erro" role="alert">
          {erro.texto}
        </p>
      ) : null}

      <ul className="bateria">
        {TESTES.map((t) => {
          const feito = executados.find((r) => r.bench === t.id);
          const pronto = feito !== undefined || (t.id === 'furmark2' && furmarkFeito);
          const disponivel = t.id === 'furmark2' ? estado?.furmark === true : blenderPronto;
          return (
            <li key={t.id} className="bench">
              <div className="bench-cab">
                <div className="bench-texto">
                  <p className="bench-nome">{t.nome}</p>
                  <p className="bench-mede">{t.mede}</p>
                </div>
                <p className="bench-estado">
                  <span className={`etiqueta ${pronto ? 'etiqueta--ok' : 'etiqueta--mudo'}`}>
                    {rodando === t.id ? 'rodando…' : pronto ? 'feito' : 'pendente'}
                  </span>
                </p>
              </div>
              {feito && t.peca ? (
                <p className="automaticos-resultado">
                  <strong>{fmt(Math.round(feito.valores.pontuacao ?? 0))}</strong> amostras por minuto ·{' '}
                  {resumoComparacao(feito, t.peca)}
                </p>
              ) : null}
              {erro?.id === t.id ? (
                <p className="bench-erro" role="alert">
                  {erro.texto}
                </p>
              ) : null}
              <div className="bench-acoes">
                <Button type="button" variant="outline" disabled={ocupado || !disponivel} onClick={() => void rodar(t.id)}>
                  {pronto ? 'Rodar de novo' : 'Rodar'}
                </Button>
                {!disponivel ? (
                  <span className="mudo bench-marca-texto">
                    {t.id === 'furmark2' ? 'Instale o FurMark 2 (Avançado).' : 'Baixe os benchmarks primeiro.'}
                  </span>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
