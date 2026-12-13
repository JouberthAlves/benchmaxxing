import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useDados } from '../../dados';
import { BASE } from '../../domain/base';
import { candidatosDeUpgrade } from '../../domain/ia/candidatos';
import { contextoIaDaRodada } from '../../domain/ia/doApp';
import type { DicasIa, Rodada, SpecsPerfil } from '../../domain/tipos';
import { useIrPara } from '../../navegacao';
import { usePerfil } from '../../perfil';
import { usePlataforma, type StatusIa } from '../../platform/plataforma';
import {
  dicasDoFim,
  mensagemDeErro,
  modoIa,
  nomeDoUpgrade,
  respostaVazia,
  rodadaComDicas,
  ROTULO_CONFIANCA,
  ROTULO_GARGALO,
  TEXTO_DICA_NAO_GUARDADA,
  TEXTO_RESPOSTA_VAZIA,
  textoDasDicas,
} from './logicaAvisos';

/** v0.14.0: o texto do progresso (o pedido espera até 10 min; quase sempre volta bem antes). */
const TEXTO_PEDINDO = 'Pedindo as dicas… costuma levar de 10 segundos a 2 minutos.';

/**
 * v0.14.0: as dicas com IA no painel de avisos da Nota. Só no desktop (no navegador, nada) e só nas
 * rodadas salvas (com os dados de exemplo, uma linha dizendo isso). Sem chave: a linha pra
 * Configurações. Com chave: "Pedir dicas com IA", o progresso com "Cancelar" e a resposta em texto
 * (nunca HTML), guardada na rodada pra não cobrar de novo, com "Pedir de novo". Sair da tela (ou trocar
 * de rodada) cancela o pedido.
 */
export function DicasComIa({ rodada, exemplo }: { rodada: Rodada; exemplo: boolean }) {
  const plataforma = usePlataforma();
  const { rodadas: salvas, atualizarRodada } = useDados();
  const { perfil } = usePerfil();
  const irPara = useIrPara();
  const temIa = plataforma.iaStatus !== undefined && plataforma.iaPedirDicas !== undefined;
  const [status, setStatus] = useState<StatusIa | null>(null);
  const [pedindo, setPedindo] = useState(false);
  const [erro, setErro] = useState('');
  // A dica que chegou nesta tela (vale mesmo se não deu pra guardar na rodada).
  const [nova, setNova] = useState<DicasIa | null>(null);
  const [naoGuardou, setNaoGuardou] = useState(false);
  // v0.14.0: o leitor de tela ouve quando as dicas chegam (a região viva fica sempre na tela).
  const [anunciarPronto, setAnunciarPronto] = useState(false);
  const pendente = useRef(false);
  const vivo = useRef(true);
  // As rodadas salvas mais recentes (a ressalva gravada durante o pedido não se perde ao guardar a dica).
  const salvasRef = useRef(salvas);
  useEffect(() => {
    salvasRef.current = salvas;
  }, [salvas]);

  useEffect(() => {
    if (!temIa || exemplo) return;
    let ativo = true;
    plataforma.iaStatus?.().then(
      (s) => {
        if (ativo) setStatus(s);
      },
      () => {
        if (ativo) setStatus({ chaveSalva: false, final: null });
      },
    );
    return () => {
      ativo = false;
    };
  }, [plataforma, temIa, exemplo]);

  // Sair da tela (ou da rodada: a Nota troca o painel pela `key`) cancela o pedido em andamento.
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
      if (pendente.current) void plataforma.iaCancelar?.();
    };
  }, [plataforma]);

  const modo = modoIa({ temIa, exemplo, status });
  const dicas = nova ?? (exemplo ? null : (rodada.dicasIa ?? null));

  async function pedir() {
    const pedirDicas = plataforma.iaPedirDicas;
    if (!pedirDicas || pendente.current) return;
    setErro('');
    setNaoGuardou(false);
    setAnunciarPronto(false);
    setPedindo(true);
    pendente.current = true;
    try {
      const fim = await pedirDicas(contextoIaDaRodada(rodada, salvasRef.current, perfil));
      if (!vivo.current) return;
      if (!fim.ok) {
        if (!fim.cancelado) setErro(fim.erro);
        return;
      }
      const recebidas = dicasDoFim(fim, new Date());
      setNova(recebidas);
      setAnunciarPronto(true);
      try {
        const atual = salvasRef.current.find((r) => r.id === rodada.id) ?? rodada;
        await atualizarRodada(rodadaComDicas(atual, recebidas));
      } catch {
        if (vivo.current) setNaoGuardou(true);
      }
    } catch (e) {
      if (vivo.current) setErro(mensagemDeErro(e, 'Não deu pra pedir as dicas. Tente de novo.'));
    } finally {
      pendente.current = false;
      if (vivo.current) setPedindo(false);
    }
  }

  if (modo === 'oculto' || modo === 'carregando') return null;

  return (
    <section className="dicas-ia" aria-label="Dicas com IA">
      <h3 className="dicas-ia-titulo">Dicas com IA</h3>
      {modo === 'exemplo' ? (
        <p className="mudo dicas-ia-linha">As dicas com IA são só pras suas rodadas: desligue os dados de exemplo pra pedir.</p>
      ) : null}

      {dicas ? <RespostaDicas dicas={dicas} specs={rodada.pecas ?? perfil.specs} /> : null}

      {modo === 'sem-chave' ? (
        <p className="mudo dicas-ia-linha">
          Pra pedir dicas sobre esta rodada, salve a sua chave da Anthropic em{' '}
          <Button type="button" variant="ghost" size="texto" className="dicas-ia-link" onClick={() => irPara('configuracoes')}>
            Configurações
          </Button>
          .
        </p>
      ) : null}

      {modo === 'com-chave' && !dicas && !pedindo ? (
        <p className="mudo dicas-ia-linha">
          A IA lê os números desta rodada, os avisos e as peças e diz o que fazer primeiro. Usa a sua conta da Anthropic
          (uns centavos por dica).
        </p>
      ) : null}

      {pedindo ? (
        <div className="dicas-ia-pedindo" aria-hidden="true">
          <span className="dicas-ia-barra" />
          <p>{TEXTO_PEDINDO}</p>
        </div>
      ) : null}

      {erro ? (
        <p className="dicas-ia-erro cor-erro" role="alert">
          {erro}
        </p>
      ) : null}
      {/* v0.14.0: uma região viva só, sempre montada: o começo, a chegada e o "não deu pra guardar". */}
      <p className={naoGuardou && !pedindo ? 'dicas-ia-linha cor-aviso' : 'sr-only'} role="status">
        {pedindo ? TEXTO_PEDINDO : naoGuardou ? TEXTO_DICA_NAO_GUARDADA : anunciarPronto ? 'As dicas chegaram.' : ''}
      </p>

      {modo === 'com-chave' ? (
        <div className="botoes">
          {pedindo ? (
            <Button type="button" variant="outline" size="sm" onClick={() => void plataforma.iaCancelar?.()}>
              Cancelar
            </Button>
          ) : (
            <Button type="button" variant={dicas ? 'outline' : 'default'} size="sm" onClick={() => void pedir()}>
              {dicas ? 'Pedir de novo' : 'Pedir dicas com IA'}
            </Button>
          )}
        </div>
      ) : null}
    </section>
  );
}

/** A resposta em texto: até 3 itens (o que viu → por que importa → o que fazer, e a confiança), o gargalo e o upgrade. */
function RespostaDicas({ dicas, specs }: { dicas: DicasIa; specs: SpecsPerfil }) {
  const { itens, gargalo, upgrade } = dicas.resposta;
  const candidatos = useMemo(() => (upgrade ? candidatosDeUpgrade({ specs }) : []), [upgrade, specs]);
  return (
    <div className="dicas-ia-resposta">
      {respostaVazia(dicas.resposta) ? <p>{TEXTO_RESPOSTA_VAZIA}</p> : null}
      {itens.length > 0 ? (
        <ol className="dicas-ia-itens">
          {itens.map((i, n) => (
            <li key={n} className="dica-ia">
              <div className="dica-ia-cab">
                <h4 className="dica-ia-titulo">{i.titulo}</h4>
                <span className="etiqueta etiqueta--mudo">{ROTULO_CONFIANCA[i.confianca]}</span>
              </div>
              <dl className="aviso-item-corpo">
                <div>
                  <dt>O que viu</dt>
                  <dd>{i.viu}</dd>
                </div>
                <div>
                  <dt>Por que importa</dt>
                  <dd>{i.porque}</dd>
                </div>
                <div>
                  <dt>O que fazer</dt>
                  <dd>{i.fazer}</dd>
                </div>
              </dl>
            </li>
          ))}
        </ol>
      ) : null}
      {gargalo ? (
        <p className="dicas-ia-extra">
          <strong>Gargalo: {ROTULO_GARGALO[gargalo.peca]}.</strong> {gargalo.explicacao}
        </p>
      ) : null}
      {upgrade ? (
        <p className="dicas-ia-extra">
          <strong>Peça que encaixaria melhor: {nomeDoUpgrade(upgrade.id, candidatos, BASE)}.</strong> {upgrade.motivo}
        </p>
      ) : null}
      <p className="dicas-ia-rodape">{textoDasDicas(dicas)}</p>
    </div>
  );
}
