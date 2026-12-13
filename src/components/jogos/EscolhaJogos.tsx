import { useId, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Button } from '@/components/ui/button';
import { CampoSelect, CampoTexto } from '../Campo';
import { useDados } from '../../dados';
import {
  ehResolucao,
  idDoJogo,
  JOGOS_CONHECIDOS,
  MAX_NOME_JOGO,
  MAX_TRECHO,
  presetsPara,
  RESOLUCOES_JOGO,
  sugerirJogo,
} from '../../domain/jogos';
import type { JogoAcompanhado } from '../../domain/tipos';
import { ConfirmarPararDialogo } from './ConfirmarParar';
import { jogosParaSalvar, novoOutroJogo } from './outroJogo';
import './jogos.css';

interface Props {
  jogos: readonly JogoAcompanhado[];
  aoMudar: (jogos: JogoAcompanhado[]) => void;
  /**
   * Ids dos jogos que já estão no perfil: desligar o chip deles pede a mesma confirmação do
   * "Parar de acompanhar" (no diálogo de jogos). Sem isso (boas-vindas), desliga direto.
   */
  confirmarDesligar?: ReadonlySet<string>;
  /** v0.13.0: o "Salvar jogos" e o "Concluir" pedem a lista por aqui (ver EscolhaJogosAlca). */
  ref?: Ref<EscolhaJogosAlca>;
}

/** v0.13.0: o que o diálogo de jogos e a boas-vindas pedem antes de gravar. */
export interface EscolhaJogosAlca {
  /**
   * A lista a gravar, com o nome digitado em "+ Outro jogo" (e ainda não adicionado) já dentro. null
   * se esse nome não vale: o erro aparece no campo e o foco vai pra ele.
   */
  jogosParaSalvar(): JogoAcompanhado[] | null;
}

/**
 * Escolha dos jogos acompanhados: chips dos 7 jogos do FPS estimado, "+ Outro jogo" com nome livre
 * e, para cada jogo escolhido, resolução, preset e trecho (já sugeridos). Usado no passo 3 da
 * boas-vindas e no diálogo "+ Acompanhar outro jogo".
 */
export function EscolhaJogos({ jogos, aoMudar, confirmarDesligar, ref }: Props) {
  const id = useId();
  const idOutroNome = `${id}-outro-nome`;
  // v0.13.0: o "+ Outro jogo" (sempre montado) e os chips: pra onde o foco vai quando o campo fecha,
  // um chip sai ou a confirmação de "Parar de acompanhar" fecha (sem isso, cai no body).
  const outroRef = useRef<HTMLButtonElement>(null);
  const chipsRef = useRef<HTMLDivElement>(null);
  const idDaConfirmacao = useRef<string | null>(null);
  // O perfil é sempre real: o jogo já medido se procura nas rodadas salvas, mesmo com a chave de exemplo.
  const { rodadas } = useDados();
  const [outroAberto, setOutroAberto] = useState(false);
  const [outroNome, setOutroNome] = useState('');
  const [erroOutro, setErroOutro] = useState<string>();
  const [desligando, setDesligando] = useState<JogoAcompanhado | null>(null);

  const escolhidos = new Set(jogos.map((j) => j.id));
  const idsConhecidos = new Set(JOGOS_CONHECIDOS.map((j) => idDoJogo(j.nome)));
  const extras = jogos.filter((j) => !idsConhecidos.has(j.id));

  function desligar(jogo: JogoAcompanhado) {
    if (confirmarDesligar?.has(jogo.id)) {
      idDaConfirmacao.current = jogo.id;
      setDesligando(jogo);
      return;
    }
    // O chip de um jogo do "+ Outro jogo" some junto: o foco vai antes pro "+ Outro jogo".
    if (!idsConhecidos.has(jogo.id)) outroRef.current?.focus();
    aoMudar(jogos.filter((j) => j.id !== jogo.id));
  }

  function alternar(nome: string) {
    const idJogo = idDoJogo(nome);
    const ligado = jogos.find((j) => j.id === idJogo);
    if (ligado) desligar(ligado);
    else aoMudar([...jogos, sugerirJogo(nome)]);
  }

  function mudarJogo(idJogo: string, parcial: Partial<JogoAcompanhado>) {
    aoMudar(jogos.map((j) => (j.id === idJogo ? { ...j, ...parcial } : j)));
  }

  function adicionarOutro() {
    const novo = novoOutroJogo(outroNome, jogos, rodadas);
    if (typeof novo === 'string') {
      setErroOutro(novo);
      return;
    }
    aoMudar([...jogos, novo]);
    setOutroNome('');
    setErroOutro(undefined);
    setOutroAberto(false);
    // v0.13.0: o campo some com o foco nele: o foco vai pro "+ Outro jogo" (não pro body nem pro diálogo).
    outroRef.current?.focus();
  }

  // v0.13.0: "Salvar jogos" e "Concluir" levam o nome digitado e não adicionado; se ele não vale, o
  // erro aparece no campo e nada é gravado (antes o nome sumia sem aviso).
  useImperativeHandle(ref, () => ({
    jogosParaSalvar() {
      const r = jogosParaSalvar(outroAberto ? outroNome : null, jogos, rodadas);
      if ('jogos' in r) return r.jogos;
      setErroOutro(r.erro);
      document.getElementById(idOutroNome)?.focus();
      return null;
    },
  }));

  return (
    <div className="escolha-jogos">
      <div className="chips" role="group" aria-labelledby={`${id}-chips`} ref={chipsRef}>
        <span className="sr-only" id={`${id}-chips`}>
          Jogos que você quer acompanhar
        </span>
        {JOGOS_CONHECIDOS.map((j) => {
          const ligado = escolhidos.has(idDoJogo(j.nome));
          return (
            <button
              key={j.nome}
              type="button"
              className="chip"
              aria-pressed={ligado}
              data-jogo={idDoJogo(j.nome)}
              onClick={() => alternar(j.nome)}
            >
              {j.nome}
            </button>
          );
        })}
        {extras.map((j) => (
          <button
            key={j.id}
            type="button"
            className="chip"
            aria-pressed
            data-jogo={j.id}
            onClick={() => desligar(j)}
          >
            {j.nome}
          </button>
        ))}
        <button
          ref={outroRef}
          type="button"
          className="chip chip--acao"
          aria-expanded={outroAberto}
          aria-controls={outroAberto ? `${id}-outro` : undefined}
          onClick={() => setOutroAberto((a) => !a)}
        >
          + Outro jogo
        </button>
      </div>

      {outroAberto ? (
        <div
          className="outro-jogo"
          id={`${id}-outro`}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              adicionarOutro();
            }
          }}
        >
          <CampoTexto
            idControle={idOutroNome}
            rotulo="Nome do jogo"
            valor={outroNome}
            aoMudar={(v) => {
              setOutroNome(v);
              setErroOutro(undefined);
            }}
            maxLength={MAX_NOME_JOGO}
            autoFocus
            placeholder="Ex.: Elden Ring"
            dica={`Até ${MAX_NOME_JOGO} caracteres.`}
            erro={erroOutro}
            erroAlerta
          />
          <div className="botoes">
            <Button type="button" variant="outline" onClick={adicionarOutro}>
              Adicionar jogo
            </Button>
          </div>
        </div>
      ) : null}

      {jogos.length > 0 ? (
        <ul className="jogos-config">
          {jogos.map((j) => (
            <li key={j.id} className="jogo-config">
              <p className="jogo-config-nome" id={`${id}-${j.id}`}>
                {j.nome}
              </p>
              <div className="jogo-config-campos" role="group" aria-labelledby={`${id}-${j.id}`}>
                <CampoSelect
                  rotulo="Resolução"
                  valor={j.resolucao}
                  aoMudar={(v) => {
                    if (ehResolucao(v)) mudarJogo(j.id, { resolucao: v });
                  }}
                  opcoes={RESOLUCOES_JOGO.map((r) => ({ valor: r, rotulo: r }))}
                />
                <CampoSelect
                  rotulo="Preset"
                  valor={j.preset}
                  aoMudar={(v) => mudarJogo(j.id, { preset: v })}
                  opcoes={presetsPara(j.nome, j.preset).map((p) => ({ valor: p, rotulo: p }))}
                />
                <CampoTexto
                  className="jogo-config-trecho"
                  rotulo="Trecho medido"
                  valor={j.trecho}
                  aoMudar={(v) => mudarJogo(j.id, { trecho: v })}
                  maxLength={MAX_TRECHO}
                  placeholder="Ex.: benchmark do jogo"
                />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mudo">Nenhum jogo escolhido. Dá pra escolher depois, na Nova rodada ou no Meu PC.</p>
      )}

      {desligando ? (
        <ConfirmarPararDialogo
          jogo={desligando}
          aberto
          aoMudarAberto={(a) => {
            if (!a) setDesligando(null);
          }}
          aoConfirmar={() => {
            aoMudar(jogos.filter((j) => j.id !== desligando.id));
            setDesligando(null);
          }}
          aoFecharFoco={(e) => {
            // v0.13.0: sem gatilho, o Radix deixaria o foco no body (e o diálogo de jogos, aberto por
            // baixo, perderia a armadilha de foco). Volta pro chip; se ele saiu (jogo do "+ Outro
            // jogo" confirmado), vai pro "+ Outro jogo".
            e.preventDefault();
            const chip = chipsRef.current?.querySelector<HTMLElement>(`[data-jogo="${CSS.escape(idDaConfirmacao.current ?? '')}"]`);
            (chip ?? outroRef.current)?.focus();
          }}
        />
      ) : null}
    </div>
  );
}
