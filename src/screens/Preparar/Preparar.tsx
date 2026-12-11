import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { useDados } from '../../dados';
import { ultimaVersaoPrograma } from '../../data/derivados';
import { bateriaDe } from '../../domain/perfil';
import type { IdPreparacao, Preparacao } from '../../domain/tipos';
import { usePerfil } from '../../perfil';
import { usePlataforma } from '../../platform/plataforma';
import { Desenho } from '../../tutoriais/DesenhoJanela';
import { BotaoSiteOficial, Caminho, ListaPassos, TextoMarcado } from '../../tutoriais/Tutorial';
import { cartoesDaPreparar, PASTA_LOG_PADRAO, type CartaoPreparar, type PassoTutorial } from '../../tutoriais/passos';
import { cartoesPelaBateria, notaBlenderPreparar } from './cartoes';
import './Preparar.css';

interface Props {
  /** "Concluir": a preparação fica concluída (não abre mais sozinha) e a tela fecha. */
  aoConcluir: () => void;
  /** "Pular por agora": fecha sem concluir (abre de novo pelo Meu PC, ou na próxima abertura do app). */
  aoPular: () => void;
}

const SEM_PREPARACAO: Preparacao = { feitos: [], concluida: false };

/**
 * A · "Preparar a bateria" (v0.8.0): tela cheia, sem aba própria. Abre antes da primeira rodada (ao
 * entrar na Nova rodada sem nenhuma rodada salva e sem a preparação concluída) e pelo botão do Meu
 * PC. Um cartão por programa, com o que baixar e o que acertar uma vez só; o estado fica no perfil.
 * v0.12.0: os cartões seguem a bateria do perfil (na Blender, o HWiNFO e o CrystalDiskMark; o Blender
 * o app baixa no item dele, na Nova rodada).
 */
export function Preparar({ aoConcluir, aoPular }: Props) {
  const { perfil, atualizarPerfil } = usePerfil();
  const plataforma = usePlataforma();
  // As rodadas salvas (não as de exemplo): a versão em uso é a que a pessoa informou.
  const { rodadas } = useDados();
  const titulo = useRef<HTMLHeadingElement>(null);
  const preparacao = perfil.preparacao ?? SEM_PREPARACAO;
  const bateria = bateriaDe(perfil);
  const cartoes = cartoesPelaBateria(cartoesDaPreparar(perfil.jogos), bateria);
  const prontos = cartoes.filter((c) => preparacao.feitos.includes(c.id)).length;
  const versaoCpuz = ultimaVersaoPrograma(rodadas, 'cpuz');
  const [erroPasta, setErroPasta] = useState('');
  const [escolhendo, setEscolhendo] = useState(false);

  // A tela abre no lugar do app: o foco vai pro título (o leitor de tela anuncia onde está).
  useEffect(() => {
    titulo.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, []);

  function mudar(mudanca: (p: Preparacao) => Preparacao) {
    atualizarPerfil((p) => ({ ...p, preparacao: mudanca(p.preparacao ?? SEM_PREPARACAO) }));
  }

  function marcar(id: IdPreparacao, feito: boolean) {
    mudar((p) => ({
      ...p,
      feitos: feito ? [...p.feitos.filter((f) => f !== id), id] : p.feitos.filter((f) => f !== id),
    }));
  }

  async function escolherPasta() {
    const escolher = plataforma.escolherPasta;
    if (!escolher) return;
    setErroPasta('');
    setEscolhendo(true);
    try {
      const pasta = await escolher(preparacao.pastaLogHwinfo);
      if (pasta) mudar((p) => ({ ...p, pastaLogHwinfo: pasta }));
    } catch {
      setErroPasta('Não deu pra usar essa pasta. Escolha uma pasta deste PC (não de rede nem um atalho).');
    } finally {
      setEscolhendo(false);
    }
  }

  /** O que entra embaixo de um passo: a pasta do log (HWiNFO) e a versão do benchmark (CPU-Z). */
  function extraDoPasso(passo: PassoTutorial) {
    if (passo.escolherPasta) {
      return (
        <div className="prep-pasta">
          <Caminho>{preparacao.pastaLogHwinfo ?? PASTA_LOG_PADRAO}</Caminho>
          {plataforma.escolherPasta ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void escolherPasta()}
              disabled={escolhendo}
              aria-busy={escolhendo}
            >
              {escolhendo ? 'Escolhendo…' : 'Escolher outra pasta'}
            </Button>
          ) : (
            <span className="mudo prep-pasta-nota">No app de desktop dá pra escolher outra pasta aqui.</span>
          )}
          {erroPasta ? (
            <span className="campo-erro" role="alert">
              {erroPasta}
            </span>
          ) : null}
        </div>
      );
    }
    if (passo.versaoCpuz && versaoCpuz) {
      return (
        <p className="prep-versao">
          Na sua última rodada: <strong className="num">{versaoCpuz}</strong>. Use a mesma.
        </p>
      );
    }
    return null;
  }

  return (
    <div className="prep-tela">
      <div className="prep-coluna">
        <header className="prep-cab">
          <p className="rotulo-caps">Antes de rodar</p>
          <h1 className="tela-titulo" ref={titulo} tabIndex={-1}>
            Preparar a bateria
          </h1>
          <p className="mudo prep-sub">
            Cada programa com o que baixar e o que acertar uma vez só. Dá pra pular e voltar depois pelo Meu PC.
          </p>
          {bateria === 'blender' ? (
            <p className="prep-sub prep-bateria">{notaBlenderPreparar(plataforma.tipo === 'desktop')}</p>
          ) : null}
        </header>

        <section className="painel prep-painel" aria-label="Programas da bateria">
          <div className="prep-progresso">
            <strong className="prep-contagem" aria-live="polite">
              {prontos} de {cartoes.length} prontos
            </strong>
            <div
              className="prep-barra"
              role="progressbar"
              aria-label="Programas prontos"
              aria-valuemin={0}
              aria-valuemax={cartoes.length}
              aria-valuenow={prontos}
            >
              <span className="prep-barra-cheia" style={{ transform: `scaleX(${cartoes.length ? prontos / cartoes.length : 0})` }} />
            </div>
            <Button type="button" variant="outline" size="sm" onClick={aoPular}>
              Pular por agora
            </Button>
          </div>

          <ul className="prep-grade">
            {cartoes.map((c, i) => (
              <CartaoPrograma
                key={c.id}
                cartao={c}
                indice={i}
                feito={preparacao.feitos.includes(c.id)}
                pastaLog={preparacao.pastaLogHwinfo}
                aoMarcar={(v) => marcar(c.id, v)}
                extraDoPasso={extraDoPasso}
              />
            ))}
          </ul>

          <div className="botoes prep-fim">
            <Button
              type="button"
              onClick={() => {
                mudar((p) => ({ ...p, concluida: true }));
                aoConcluir();
              }}
            >
              Concluir
            </Button>
            <p className="mudo prep-fim-nota">
              {prontos < cartoes.length
                ? 'Pode concluir mesmo com programa faltando: cada teste da Nova rodada também explica como pegar o arquivo.'
                : 'Tudo pronto. Na Nova rodada, cada teste explica de novo como pegar o arquivo.'}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}

function CartaoPrograma({
  cartao,
  indice,
  feito,
  pastaLog,
  aoMarcar,
  extraDoPasso,
}: {
  cartao: CartaoPreparar;
  indice: number;
  feito: boolean;
  pastaLog: string | undefined;
  aoMarcar: (feito: boolean) => void;
  extraDoPasso: (passo: PassoTutorial) => ReactNode;
}) {
  const id = useId();
  const etiqueta = feito
    ? { texto: 'pronto', classe: 'etiqueta--ok' }
    : cartao.opcional
      ? { texto: 'opcional', classe: 'etiqueta--mudo' }
      : { texto: 'falta', classe: 'etiqueta--mudo' };
  return (
    <li
      className={feito ? 'prep-item prep-item--feito' : 'prep-item'}
      style={{ animationDelay: `${indice * 40}ms` }}
      aria-labelledby={`${id}-nome`}
    >
      <div className="prep-topo">
        <h2 className="prep-nome" id={`${id}-nome`}>
          {cartao.nome}
        </h2>
        <span className={`etiqueta ${etiqueta.classe}`}>
          <span className="sr-only">Estado: </span>
          {etiqueta.texto}
        </span>
      </div>
      <p className="mudo prep-mede">
        <TextoMarcado texto={cartao.mede} />
      </p>
      <ListaPassos passos={cartao.passos} pastaLog={pastaLog} extra={extraDoPasso} />
      {cartao.desenho ? <Desenho desenho={cartao.desenho} /> : null}
      <div className="prep-acoes">
        {cartao.site ? <BotaoSiteOficial programa={cartao.site} nome={cartao.nome} /> : null}
        <div className="checklist-item prep-check">
          <Checkbox id={`${id}-feito`} checked={feito} onCheckedChange={(v) => aoMarcar(v === true)} />
          <Label htmlFor={`${id}-feito`} className="checklist-texto">
            Já fiz<span className="sr-only">: {cartao.nome}</span>
          </Label>
        </div>
      </div>
    </li>
  );
}
