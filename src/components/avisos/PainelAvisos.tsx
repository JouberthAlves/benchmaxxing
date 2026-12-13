import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useDados, useNotasDaTela } from '../../dados';
import { comRessalva, desfazerDispensa, dispensar, type Aviso } from '../../domain/avisos';
import type { Rodada } from '../../domain/tipos';
import { usePerfil } from '../../perfil';
import { Painel } from '../Painel';
import { DicasComIa } from './DicasComIa';
import {
  acaoDoAviso,
  linhaSemAvisos,
  listaDoPainel,
  mensagemDeErro,
  ROTULO_ACAO,
  ROTULO_CLASSE,
  ROTULO_GRAVIDADE,
  rotuloDispensados,
  rotuloVerMais,
  TEXTO_EXEMPLO_ACAO,
} from './logicaAvisos';
import { useAvisosDaTela } from './useAvisosDaTela';
import './avisos.css';

interface Props {
  /** A rodada da Nota (a tela dá `key={rodada.id}`: trocar de rodada zera o que foi recolhido). */
  rodada: Rodada;
}

/**
 * v0.14.0: o painel "Avisos desta rodada" da Nota, acima de "Nota por peça": os avisos por regra (do
 * mais grave pro menos, no máximo 5 antes do "ver mais"), o botão de cada classe, os dispensados neste
 * PC num "dispensados (N)" recolhido e, no desktop com a chave salva, as dicas com IA. Com os dados de
 * exemplo, os avisos do exemplo com o selo EXEMPLO e botões que não salvam nada.
 */
export function PainelAvisos({ rodada }: Props) {
  const { rodadas, exemplo } = useNotasDaTela();
  const { avisos: porRodada, dispensas } = useAvisosDaTela();
  const { atualizarPerfil } = usePerfil();
  const { atualizarRodada } = useDados();
  const [verMais, setVerMais] = useState(false);
  const [verDispensados, setVerDispensados] = useState(false);
  // Os avisos C recolhidos com "Entendi" (só nesta tela).
  const [recolhidos, setRecolhidos] = useState<ReadonlySet<string>>(() => new Set());
  const [mensagem, setMensagem] = useState<{ erro: boolean; texto: string } | null>(null);
  const [gravando, setGravando] = useState(false);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const focarStatus = useRef(false);
  const idDispensados = useId();

  // Depois de desenhada (a linha vazia fica escondida), a linha de status recebe o foco.
  useEffect(() => {
    if (!mensagem || !focarStatus.current) return;
    focarStatus.current = false;
    statusRef.current?.focus();
  }, [mensagem]);

  const avisos = porRodada.get(rodada.id) ?? [];
  const lista = listaDoPainel(avisos, dispensas, rodada, rodadas, verMais);
  const semAvisos = lista.mostrados.length === 0 && lista.escondidos === 0;

  /** O botão some com o aviso (dispensado, aceito): o foco vai pra linha de status, que diz o que houve. */
  function avisar(texto: string, erro = false) {
    focarStatus.current = true;
    setMensagem({ erro, texto });
  }

  async function usarMesmoAssim(aviso: Aviso) {
    if (exemplo) return avisar(TEXTO_EXEMPLO_ACAO['usar-mesmo-assim']);
    setGravando(true);
    try {
      await atualizarRodada(comRessalva(rodada, aviso));
      avisar('Rodada marcada com ressalva: ela continua valendo, com o aviso guardado.');
    } catch (erro) {
      avisar(mensagemDeErro(erro, 'Não deu pra guardar a ressalva na rodada. Tente de novo.'), true);
    } finally {
      setGravando(false);
    }
  }

  function dispensarAviso(aviso: Aviso) {
    if (exemplo) return avisar(TEXTO_EXEMPLO_ACAO.dispensar);
    atualizarPerfil((p) => ({ ...p, avisosDispensados: dispensar(p.avisosDispensados, aviso, new Date()) }));
    avisar('Aviso dispensado neste PC. Ele volta se piorar ou se você marcar a peça no "o que mudou".');
  }

  function avisarDeNovo(aviso: Aviso) {
    if (exemplo) return avisar(TEXTO_EXEMPLO_ACAO['avisar-de-novo']);
    atualizarPerfil((p) => ({ ...p, avisosDispensados: desfazerDispensa(p.avisosDispensados, aviso.id) }));
    avisar('O aviso voltou pra lista.');
  }

  function alternarRecolhido(aviso: Aviso) {
    setRecolhidos((atual) => {
      const novo = new Set(atual);
      if (novo.has(aviso.id)) novo.delete(aviso.id);
      else novo.add(aviso.id);
      return novo;
    });
  }

  return (
    <Painel titulo="Avisos desta rodada" exemplo={exemplo} className="avisos-painel">
      {semAvisos ? <p className="avisos-ok">{linhaSemAvisos(lista.dispensados.length)}</p> : null}

      {lista.mostrados.length > 0 ? (
        <ul className="avisos-lista">
          {lista.mostrados.map((a) => (
            <ItemAviso
              key={a.id}
              aviso={a}
              ressalvas={rodada.ressalvas}
              recolhido={recolhidos.has(a.id)}
              gravando={gravando}
              aoUsar={() => void usarMesmoAssim(a)}
              aoDispensar={() => dispensarAviso(a)}
              aoRecolher={() => alternarRecolhido(a)}
            />
          ))}
        </ul>
      ) : null}

      {lista.escondidos > 0 || verMais ? (
        <div className="botoes avisos-mais">
          <Button type="button" variant="outline" size="sm" aria-expanded={verMais} onClick={() => setVerMais((v) => !v)}>
            {verMais ? 'Ver menos' : rotuloVerMais(lista.escondidos)}
          </Button>
        </div>
      ) : null}

      {lista.dispensados.length > 0 ? (
        <div className="avisos-dispensados">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={verDispensados}
            aria-controls={verDispensados ? idDispensados : undefined}
            onClick={() => setVerDispensados((v) => !v)}
          >
            {rotuloDispensados(lista.dispensados.length)}
          </Button>
          {verDispensados ? (
            <ul className="avisos-dispensados-lista" id={idDispensados}>
              {lista.dispensados.map((a) => (
                <li key={a.id} className="aviso-dispensado">
                  <div className="aviso-dispensado-texto">
                    <p className="aviso-dispensado-titulo">{a.titulo}</p>
                    <p className="aviso-dispensado-viu">{a.viu}</p>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={() => avisarDeNovo(a)}>
                    Avisar de novo
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <p
        ref={statusRef}
        tabIndex={-1}
        role="status"
        className={mensagem?.erro ? 'avisos-status cor-erro' : 'avisos-status'}
      >
        {mensagem?.texto ?? ''}
      </p>

      <DicasComIa rodada={rodada} exemplo={exemplo} />
    </Painel>
  );
}

function ItemAviso({
  aviso,
  ressalvas,
  recolhido,
  gravando,
  aoUsar,
  aoDispensar,
  aoRecolher,
}: {
  aviso: Aviso;
  ressalvas: readonly string[] | undefined;
  recolhido: boolean;
  gravando: boolean;
  aoUsar: () => void;
  aoDispensar: () => void;
  aoRecolher: () => void;
}) {
  const acao = acaoDoAviso(aviso, ressalvas);
  const idCorpo = useId();
  const grave = aviso.classe === 'C' || aviso.gravidade === 'grave';
  const classes = ['aviso-item', grave ? 'aviso-item--grave' : 'aviso-item--media', recolhido ? 'aviso-item--recolhido' : null]
    .filter(Boolean)
    .join(' ');
  return (
    <li className={classes}>
      <div className="aviso-item-cab">
        <h3 className="aviso-item-titulo">{aviso.titulo}</h3>
        <span className="aviso-item-etiquetas">
          <span className={`etiqueta ${grave ? 'aviso-etiqueta--grave' : 'etiqueta--aviso'}`}>
            {ROTULO_GRAVIDADE[aviso.gravidade]}
          </span>
          <span className="etiqueta etiqueta--mudo">{ROTULO_CLASSE[aviso.classe]}</span>
        </span>
      </div>
      {recolhido ? null : (
        <dl className="aviso-item-corpo" id={idCorpo}>
          <div>
            <dt>O que vi</dt>
            <dd>{aviso.viu}</dd>
          </div>
          <div>
            <dt>Por que importa</dt>
            <dd>{aviso.porque}</dd>
          </div>
          <div>
            <dt>O que fazer</dt>
            <dd>{aviso.fazer}</dd>
          </div>
        </dl>
      )}
      <div className="botoes aviso-item-botoes">
        {acao === 'aceito' ? (
          <span className="etiqueta etiqueta--aviso">aceito: rodada com ressalva</span>
        ) : acao === 'usar-mesmo-assim' ? (
          <Button type="button" variant="outline" size="sm" disabled={gravando} onClick={aoUsar}>
            {ROTULO_ACAO[acao]}
          </Button>
        ) : acao === 'dispensar' ? (
          <Button type="button" variant="outline" size="sm" onClick={aoDispensar}>
            {ROTULO_ACAO[acao]}
          </Button>
        ) : (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-expanded={!recolhido}
            aria-controls={recolhido ? undefined : idCorpo}
            onClick={aoRecolher}
          >
            {recolhido ? 'Mostrar de novo' : ROTULO_ACAO[acao]}
          </Button>
        )}
      </div>
    </li>
  );
}
