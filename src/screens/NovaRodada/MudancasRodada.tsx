import { useEffect, useId, useRef, useState, type AnimationEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { IconeFechar } from '@/components/ui/icones';
import { Label } from '@/components/ui/label';
import { CampoSelect, CampoTexto } from '../../components/Campo';
import { usePrefereMenosMovimento } from '../../components/movimento';
import {
  campoQueFalta,
  ehTipoMudanca,
  MAX_DETALHES_MUDANCA,
  mudancaEmBranco,
  MAX_MUDANCAS,
  ondeFalta,
  PECAS_AFETADAS,
  TIPOS_MUDANCA,
  type CampoQueFalta,
  type MudancaRascunho,
  type MudancasRascunho,
} from '../../domain/mudancas';
import type { PecaAfetada } from '../../domain/tipos';

/** Tempo máximo da saída de uma mudança (a animação é de 140 ms): depois disso ela sai de qualquer jeito. */
const SAIDA_MAX_MS = 260;

const OPCOES_TIPO = TIPOS_MUDANCA.map((t) => ({ valor: t.id, rotulo: t.rotulo }));

interface Props {
  rascunho: MudancasRascunho;
  aoMudar: (mudar: (r: MudancasRascunho) => MudancasRascunho) => void;
  /** Com "Dados de exemplo": o bloco é demonstração e não trava o passo. */
  exemplo: boolean;
  /**
   * Clicou num botão travado ("Continuar para a bateria" ou "Salvar rodada"): o foco vai pro primeiro
   * campo que falta e o bloco chama `aoFocado` (o pedido é atendido uma vez só).
   */
  focar?: boolean;
  aoFocado?: () => void;
}

/** Id do controle de um campo da mudança (o mesmo que o Select, os Checkbox e os detalhes usam). */
function idDoCampo(idItem: string, campo: CampoQueFalta): string {
  if (campo === 'pecas') return `${idItem}-peca-${PECAS_AFETADAS[0]?.id ?? 'cpu'}`;
  return `${idItem}-${campo}`;
}

/**
 * "O que você mudou desde a última rodada?" (v0.8.0, Parte 3), no passo 1 da Nova rodada, depois das
 * condições. Cada mudança: tipo (Select), peças afetadas (Checkbox) e detalhes (texto livre). Cada
 * mudança entra e sai com opacidade e altura curta (140 ms); com movimento reduzido, na hora.
 */
export function MudancasRodada({ rascunho, aoMudar, exemplo, focar = false, aoFocado }: Props) {
  const id = useId();
  const reduzido = usePrefereMenosMovimento();
  // Mudanças tocando a animação de saída (somem do rascunho no fim dela).
  const [saindo, setSaindo] = useState<string[]>([]);
  // Pra onde o foco vai depois do próximo render: a mudança nova (o Select do tipo) ou o "Adicionar".
  const focoPendente = useRef<{ chave: string } | 'adicionar' | null>(null);
  const adicionarRef = useRef<HTMLButtonElement>(null);
  const timers = useRef(new Map<string, number>());
  // "Mudança N removida.", pro leitor de tela (o foco vai pro "Adicionar" sem dizer o que saiu). `vez`
  // troca o nó, pra anunciar de novo um texto repetido.
  const [aviso, setAviso] = useState<{ texto: string; vez: number } | null>(null);

  useEffect(() => {
    const mapa = timers.current;
    return () => {
      for (const t of mapa.values()) window.clearTimeout(t);
      mapa.clear();
    };
  }, []);

  // Depois de adicionar, o foco vai pro Select do tipo da mudança nova; depois de remover (o botão
  // some com ela), pro "Adicionar outra mudança". Sem lista de dependências: roda a cada render.
  useEffect(() => {
    const alvo = focoPendente.current;
    if (!alvo) return;
    focoPendente.current = null;
    if (alvo === 'adicionar') adicionarRef.current?.focus();
    else document.getElementById(`${id}-${alvo.chave}-tipo`)?.focus();
  });

  // Botão travado: o foco vai pro campo que falta; sem nada começado, pro tipo da primeira mudança
  // (ou pro "Nada mudou", se a lista estiver vazia).
  useEffect(() => {
    if (!focar) return;
    aoFocado?.();
    const falta = ondeFalta(rascunho);
    const primeira = rascunho.nadaMudou ? undefined : rascunho.itens.find((m) => !saindo.includes(m.chave));
    const alvo = falta
      ? idDoCampo(`${id}-${falta.chave}`, falta.campo)
      : primeira
        ? idDoCampo(`${id}-${primeira.chave}`, 'tipo')
        : `${id}-nada`;
    document.getElementById(alvo)?.focus();
  }, [focar, aoFocado, rascunho, saindo, id]);

  const itens = rascunho.itens;
  const visiveis = itens.filter((m) => !saindo.includes(m.chave));
  const podeAdicionar = visiveis.length < MAX_MUDANCAS;

  function mudarItem(chave: string, mudar: Partial<MudancaRascunho>) {
    aoMudar((r) => ({ ...r, itens: r.itens.map((m) => (m.chave === chave ? { ...m, ...mudar } : m)) }));
  }

  function alternarPeca(chave: string, peca: PecaAfetada, marcado: boolean) {
    aoMudar((r) => ({
      ...r,
      itens: r.itens.map((m) => {
        if (m.chave !== chave) return m;
        const sem = m.pecas.filter((p) => p !== peca);
        return { ...m, pecas: marcado ? [...sem, peca] : sem };
      }),
    }));
  }

  function adicionar() {
    if (!podeAdicionar) return;
    setAviso(null);
    const nova = mudancaEmBranco();
    aoMudar((r) => ({ ...r, itens: [...r.itens, nova] }));
    focoPendente.current = { chave: nova.chave };
  }

  /** Tira a mudança do rascunho de vez (no fim da animação de saída, ou na hora). */
  function tirar(chave: string) {
    const t = timers.current.get(chave);
    if (t !== undefined) window.clearTimeout(t);
    timers.current.delete(chave);
    setSaindo((s) => s.filter((c) => c !== chave));
    aoMudar((r) => ({ ...r, itens: r.itens.filter((m) => m.chave !== chave) }));
  }

  function remover(chave: string) {
    focoPendente.current = 'adicionar';
    const n = visiveis.findIndex((m) => m.chave === chave) + 1;
    setAviso((a) => ({ texto: `Mudança ${n} removida.`, vez: (a?.vez ?? 0) + 1 }));
    if (reduzido) {
      tirar(chave);
      return;
    }
    setSaindo((s) => (s.includes(chave) ? s : [...s, chave]));
    // Se a animação não tocar (aba em segundo plano, movimento desligado no CSS), sai do mesmo jeito.
    timers.current.set(
      chave,
      window.setTimeout(() => tirar(chave), SAIDA_MAX_MS),
    );
  }

  function aoFimDaAnimacao(chave: string, e: AnimationEvent<HTMLLIElement>) {
    if (e.target === e.currentTarget && saindo.includes(chave)) tirar(chave);
  }

  const idTitulo = `${id}-titulo`;
  const idNada = `${id}-nada`;

  return (
    <fieldset className="condicoes mudancas" aria-describedby={`${id}-sub`}>
      <legend className="condicoes-titulo" id={idTitulo}>
        O que você mudou desde a última rodada?
      </legend>
      <p className="mudo condicoes-sub" id={`${id}-sub`}>
        {exemplo
          ? 'Demonstração: com os dados de exemplo, isto não trava o botão. Nas suas rodadas, é obrigatório.'
          : 'Obrigatório. Fica guardado com a rodada e explica a diferença na hora de comparar.'}
      </p>

      <div className="checklist-item">
        <Checkbox
          id={idNada}
          checked={rascunho.nadaMudou}
          onCheckedChange={(v) => aoMudar((r) => ({ ...r, nadaMudou: v === true }))}
        />
        <Label htmlFor={idNada} className="checklist-texto">
          Nada mudou, só quero medir de novo
        </Label>
      </div>

      <p className="sr-only" role="status">
        {aviso ? <span key={aviso.vez}>{aviso.texto}</span> : null}
      </p>

      {rascunho.nadaMudou ? null : (
        <div className="mudancas-corpo">
          <ul className="mudancas-lista">
            {itens.map((m) => {
              const n = visiveis.indexOf(m) + 1;
              const sai = saindo.includes(m.chave);
              const idItem = `${id}-${m.chave}`;
              const outro = m.tipo === 'outro';
              // Com os dados de exemplo o bloco não trava: nada fica marcado como faltando.
              const falta = exemplo || sai ? null : campoQueFalta(m);
              return (
                <li
                  key={m.chave}
                  className={sai ? 'mudanca mudanca--saindo' : 'mudanca'}
                  onAnimationEnd={(e) => aoFimDaAnimacao(m.chave, e)}
                  aria-hidden={sai || undefined}
                  inert={sai || undefined}
                >
                  <div className="mudanca-dobra">
                    <div className="mudanca-caixa" role="group" aria-labelledby={`${idItem}-nome`}>
                      <div className="mudanca-cab">
                        <p className="mudanca-nome" id={`${idItem}-nome`}>
                          Mudança {sai ? '' : n}
                        </p>
                        {visiveis.length > 1 && !sai ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            aria-label={`Remover a mudança ${n}`}
                            onClick={() => remover(m.chave)}
                          >
                            <IconeFechar />
                            Remover
                          </Button>
                        ) : null}
                      </div>
                      <div className="mudanca-campos">
                        <CampoSelect
                          className="mudanca-tipo"
                          idControle={`${idItem}-tipo`}
                          rotulo="Tipo"
                          valor={m.tipo}
                          placeholder="Escolha o tipo"
                          opcoes={OPCOES_TIPO}
                          invalido={falta === 'tipo'}
                          aoMudar={(v) => {
                            if (ehTipoMudanca(v)) mudarItem(m.chave, { tipo: v });
                          }}
                        />
                        <div
                          className="mudanca-pecas"
                          role="group"
                          aria-labelledby={`${idItem}-pecas`}
                          aria-invalid={falta === 'pecas' || undefined}
                        >
                          <p className="campo-rotulo" id={`${idItem}-pecas`}>
                            Peças afetadas
                          </p>
                          <ul className="mudanca-pecas-lista">
                            {PECAS_AFETADAS.map((p) => {
                              const idPeca = `${idItem}-peca-${p.id}`;
                              return (
                                <li key={p.id} className="checklist-item">
                                  <Checkbox
                                    id={idPeca}
                                    checked={m.pecas.includes(p.id)}
                                    onCheckedChange={(v) => alternarPeca(m.chave, p.id, v === true)}
                                  />
                                  <Label htmlFor={idPeca} className="checklist-texto">
                                    {p.rotulo}
                                  </Label>
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      </div>
                      <CampoTexto
                        className="mudanca-detalhes"
                        idControle={idDoCampo(idItem, 'detalhes')}
                        obrigatorio={outro}
                        invalido={falta === 'detalhes'}
                        rotulo={outro ? 'Detalhes' : 'Detalhes (opcional)'}
                        valor={m.detalhes}
                        maxLength={MAX_DETALHES_MUDANCA}
                        aoMudar={(v) => mudarItem(m.chave, { detalhes: v })}
                        placeholder={
                          outro ? 'Ex.: troquei o cabo da fonte da GPU' : 'Ex.: pasta nova só na GPU, curva do fan mais forte'
                        }
                        dica={`${outro ? 'Obrigatório no tipo "Outro". ' : ''}${m.detalhes.length} de ${MAX_DETALHES_MUDANCA} caracteres.`}
                      />
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="mudancas-pe">
            <Button
              ref={adicionarRef}
              type="button"
              variant="outline"
              size="sm"
              disabled={!podeAdicionar}
              onClick={adicionar}
            >
              + Adicionar outra mudança
            </Button>
            {podeAdicionar ? null : <span className="mudo mudancas-limite">Até {MAX_MUDANCAS} mudanças por rodada.</span>}
          </div>
        </div>
      )}
    </fieldset>
  );
}
