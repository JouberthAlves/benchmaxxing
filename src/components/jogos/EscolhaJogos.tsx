import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { CampoSelect, CampoTexto } from '../Campo';
import { useDados } from '../../dados';
import {
  ehResolucao,
  idDoJogo,
  idNovoJogo,
  JOGOS_CONHECIDOS,
  MAX_NOME_JOGO,
  MAX_TRECHO,
  mesmoNome,
  presetsPara,
  RESOLUCOES_JOGO,
  sugerirJogo,
} from '../../domain/jogos';
import type { JogoAcompanhado, Rodada } from '../../domain/tipos';
import { ConfirmarPararDialogo } from './ConfirmarParar';
import './jogos.css';

interface Props {
  jogos: readonly JogoAcompanhado[];
  aoMudar: (jogos: JogoAcompanhado[]) => void;
  /**
   * Ids dos jogos que já estão no perfil: desligar o chip deles pede a mesma confirmação do
   * "Parar de acompanhar" (no diálogo de jogos). Sem isso (boas-vindas), desliga direto.
   */
  confirmarDesligar?: ReadonlySet<string>;
}

/** Jogos medidos em alguma rodada (inclusive os que não são mais acompanhados): id e nome guardado. */
function jogosMedidos(rodadas: readonly Rodada[]): { id: string; nome: string }[] {
  return rodadas.flatMap((r) => (r.jogos ?? []).map((m) => ({ id: m.jogoId, nome: m.nome })));
}

/**
 * Escolha dos jogos acompanhados: chips dos 7 jogos do FPS estimado, "+ Outro jogo" com nome livre
 * e, para cada jogo escolhido, resolução, preset e trecho (já sugeridos). Usado no passo 3 da
 * boas-vindas e no diálogo "+ Acompanhar outro jogo".
 */
export function EscolhaJogos({ jogos, aoMudar, confirmarDesligar }: Props) {
  const id = useId();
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
    if (confirmarDesligar?.has(jogo.id)) setDesligando(jogo);
    else aoMudar(jogos.filter((j) => j.id !== jogo.id));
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
    const nome = outroNome.trim().replace(/\s+/g, ' ');
    if (!nome) {
      setErroOutro('Digite o nome do jogo.');
      return;
    }
    // Repetido só quando o nome já existe (sem diferença de maiúsculas), não quando o id coincide.
    if (JOGOS_CONHECIDOS.some((j) => mesmoNome(j.nome, nome))) {
      setErroOutro('Esse jogo já está na lista: é só ligar o chip dele.');
      return;
    }
    if (jogos.some((j) => mesmoNome(j.nome, nome))) {
      setErroOutro('Esse jogo já está na lista.');
      return;
    }
    // Voltou a acompanhar um jogo que já foi medido: usa o mesmo id, pra comparação seguir.
    const medidos = jogosMedidos(rodadas);
    const antigo = medidos.find((m) => mesmoNome(m.nome, nome) && !escolhidos.has(m.id));
    const ocupados = new Set([...escolhidos, ...idsConhecidos, ...medidos.map((m) => m.id)]);
    aoMudar([...jogos, sugerirJogo(nome, antigo?.id ?? idNovoJogo(nome, ocupados))]);
    setOutroNome('');
    setErroOutro(undefined);
    setOutroAberto(false);
  }

  return (
    <div className="escolha-jogos">
      <div className="chips" role="group" aria-labelledby={`${id}-chips`}>
        <span className="sr-only" id={`${id}-chips`}>
          Jogos que você quer acompanhar
        </span>
        {JOGOS_CONHECIDOS.map((j) => {
          const ligado = escolhidos.has(idDoJogo(j.nome));
          return (
            <button key={j.nome} type="button" className="chip" aria-pressed={ligado} onClick={() => alternar(j.nome)}>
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
            onClick={() => desligar(j)}
          >
            {j.nome}
          </button>
        ))}
        <button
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
        />
      ) : null}
    </div>
  );
}
