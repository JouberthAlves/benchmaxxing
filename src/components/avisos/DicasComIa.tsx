import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useDados } from '../../dados';
import { BASE } from '../../domain/base';
import { candidatosDeUpgrade } from '../../domain/ia/candidatos';
import { contextoIaDaRodada } from '../../domain/ia/doApp';
import { provedorDoPerfil } from '../../domain/ia/provedor';
import type { DicasIa, Rodada, SpecsPerfil } from '../../domain/tipos';
import { useIrPara } from '../../navegacao';
import { usePerfil } from '../../perfil';
import { usePlataforma, type StatusIaPorProvedor } from '../../platform/plataforma';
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
  textoComChaveDicas,
  textoDasDicas,
  textoOutroProvedor,
  textoSemChaveDicas,
} from './logicaAvisos';

/** v0.14.0: o texto do progresso (o pedido espera até 10 min; quase sempre volta bem antes). */
const TEXTO_PEDINDO = 'Pedindo as dicas… costuma levar de 10 segundos a 2 minutos.';

/**
 * v0.14.0: as dicas com IA no painel de avisos da Nota. Só no desktop (no navegador, nada) e só nas
 * rodadas salvas (com os dados de exemplo, uma linha dizendo isso). Sem chave: a linha pra
 * Configurações. Com chave: "Pedir dicas com IA", o progresso com "Cancelar" e a resposta em texto
 * (nunca HTML), guardada na rodada pra não cobrar de novo, com "Pedir de novo". Sair da tela (ou trocar
 * de rodada) cancela o pedido.
 * v0.15.0: o pedido vai pro provedor escolhido nas Configurações (o "Pedir de novo" também). Sem a chave
 * dele, o botão fica travado (aria-disabled, continua no Tab) com a dica pra Configurações; a resposta
 * guardada diz de quem veio e com que modelo.
 */
export function DicasComIa({ rodada, exemplo }: { rodada: Rodada; exemplo: boolean }) {
  const plataforma = usePlataforma();
  const { rodadas: salvas, atualizarRodada } = useDados();
  const { perfil } = usePerfil();
  const irPara = useIrPara();
  const temIa = plataforma.iaStatus !== undefined && plataforma.iaPedirDicas !== undefined;
  // v0.15.0: o provedor escolhido nas Configurações (a chave e o pedido são dele).
  const provedor = provedorDoPerfil(perfil);
  const [statusTodos, setStatusTodos] = useState<StatusIaPorProvedor | null>(null);
  const status = statusTodos?.[provedor] ?? null;
  const idDica = useId();
  const configRef = useRef<HTMLButtonElement>(null);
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
        if (ativo) setStatusTodos(s);
      },
      () => {
        const sem = { chaveSalva: false, final: null };
        if (ativo) setStatusTodos({ anthropic: sem, openai: sem, google: sem });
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
  const semChave = modo === 'sem-chave';
  const outroProvedor = dicas && !exemplo ? textoOutroProvedor(dicas, provedor) : null;

  async function pedir() {
    const pedirDicas = plataforma.iaPedirDicas;
    if (!pedirDicas || pendente.current) return;
    setErro('');
    setNaoGuardou(false);
    setAnunciarPronto(false);
    setPedindo(true);
    pendente.current = true;
    try {
      const fim = await pedirDicas(provedor, contextoIaDaRodada(rodada, salvasRef.current, perfil));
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

      {outroProvedor && !pedindo ? <p className="mudo dicas-ia-linha">{outroProvedor}</p> : null}

      {semChave ? (
        <p className="mudo dicas-ia-linha" id={idDica}>
          {textoSemChaveDicas(provedor)}{' '}
          <Button
            ref={configRef}
            type="button"
            variant="ghost"
            size="texto"
            className="dicas-ia-link"
            onClick={() => irPara('configuracoes')}
          >
            Configurações
          </Button>
          .
        </p>
      ) : null}

      {modo === 'com-chave' && !dicas && !pedindo ? <p className="mudo dicas-ia-linha">{textoComChaveDicas(provedor)}</p> : null}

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

      {modo === 'com-chave' || semChave ? (
        <div className="botoes">
          {pedindo ? (
            <Button type="button" variant="outline" size="sm" onClick={() => void plataforma.iaCancelar?.()}>
              Cancelar
            </Button>
          ) : (
            // v0.15.0: sem a chave do provedor escolhido, travado com aria-disabled (não disabled): continua
            // no Tab, o leitor lê a dica e o clique leva o foco pro "Configurações" da dica.
            <Button
              type="button"
              variant={dicas ? 'outline' : 'default'}
              size="sm"
              aria-disabled={semChave ? true : undefined}
              aria-describedby={semChave ? idDica : undefined}
              onClick={() => (semChave ? configRef.current?.focus() : void pedir())}
            >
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
