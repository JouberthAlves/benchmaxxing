import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { CampoTexto } from '../../components/Campo';
import { BASE, cpusDaBase, discosDaBase, gpusDaBase, type PecaDaBase } from '../../domain/base';
import { detalheDaPecaBase, pecasSimilares } from '../../domain/pecas';

/** As peças que têm busca na base (v0.9.0): placa-mãe, RAM e fonte são digitadas. */
export type TipoBusca = 'cpu' | 'gpu' | 'armazenamento';

interface Props {
  id: string;
  tipo: TipoBusca;
  rotuloTipo: string;
  /** A peça atual: o nome (pra mostrar) e o id da base, quando ela casou ou foi escolhida. */
  atual: { nome: string; baseId?: string } | null;
  /** A peça atual não está na base (sem `baseId`): oferece logo as de desempenho parecido. */
  foraDaBase?: boolean;
  /**
   * Fora da base: o valor medido na última rodada (CPU-Z multi, FurMark, 4K de leitura), que serve de
   * referência para os "similares". Sem ele (e sem a peça na base), a busca não oferece similares.
   */
  referencia?: number;
  aoEscolher: (peca: PecaDaBase) => void;
}

/** Quantas peças a lista mostra de uma vez (a base tem perto de 100 de cada tipo). */
const MAX_LISTA = 25;

function normalizarBusca(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function pecasDoTipo(tipo: TipoBusca): readonly PecaDaBase[] {
  if (tipo === 'cpu') return cpusDaBase();
  if (tipo === 'gpu') return gpusDaBase();
  return discosDaBase();
}

/** Busca na base de peças real (v0.9.0). Sem resultado: oferece peças de desempenho parecido. */
export function BuscaPeca({ id, tipo, rotuloTipo, atual, foraDaBase = false, referencia, aoEscolher }: Props) {
  const [busca, setBusca] = useState('');
  const [verSimilares, setVerSimilares] = useState(false);

  const daBase = pecasDoTipo(tipo);
  const termo = normalizarBusca(busca);
  const achadas = termo
    ? daBase.filter((p) => normalizarBusca(`${p.nome} ${detalheDaPecaBase(p)} ${p.apelidos.join(' ')}`).includes(termo))
    : daBase;
  const parecidas = pecasSimilares(daBase, atual?.baseId, referencia);
  const contagem =
    achadas.length === 0
      ? 'Nenhuma peça encontrada.'
      : `${achadas.length} ${achadas.length === 1 ? 'peça' : 'peças'} na base (versão ${BASE.versao}).`;

  return (
    <div className="busca" id={id}>
      <CampoTexto
        tipo="search"
        rotulo={`Buscar ${/^[A-Z]{2,}/.test(rotuloTipo) ? rotuloTipo : rotuloTipo.toLowerCase()} na base de peças`}
        autoFocus
        valor={busca}
        aoMudar={(v) => {
          setBusca(v);
          setVerSimilares(false);
        }}
        placeholder="Digite o modelo"
      />
      <p className="busca-contagem" role="status">
        {contagem}
      </p>
      {foraDaBase && achadas.length > 0 && parecidas.length > 0 ? (
        <div className="busca-vazia">
          <p>A sua peça não está na base. Gostaria de procurar por uma com desempenho similar?</p>
          {verSimilares ? (
            <ListaPecas pecas={parecidas} atualId={atual?.baseId} aoEscolher={aoEscolher} />
          ) : (
            <div className="botoes">
              <Button type="button" variant="outline" size="sm" onClick={() => setVerSimilares(true)}>
                Sim, mostrar similares
              </Button>
            </div>
          )}
        </div>
      ) : null}
      {achadas.length > 0 ? (
        <>
          <ListaPecas pecas={achadas.slice(0, MAX_LISTA)} atualId={atual?.baseId} aoEscolher={aoEscolher} />
          {achadas.length > MAX_LISTA ? (
            <p className="busca-contagem">
              Mostrando {MAX_LISTA} de {achadas.length}: digite o modelo pra achar as outras.
            </p>
          ) : null}
        </>
      ) : parecidas.length > 0 ? (
        <div className="busca-vazia">
          <p>Não achou a sua peça? Gostaria de procurar por uma com desempenho similar?</p>
          {verSimilares ? (
            <ListaPecas pecas={parecidas} atualId={atual?.baseId} aoEscolher={aoEscolher} />
          ) : (
            <div className="botoes">
              <Button type="button" variant="outline" size="sm" onClick={() => setVerSimilares(true)}>
                Sim, mostrar similares
              </Button>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

function ListaPecas({
  pecas,
  atualId,
  aoEscolher,
}: {
  pecas: readonly PecaDaBase[];
  atualId: string | undefined;
  aoEscolher: (peca: PecaDaBase) => void;
}) {
  return (
    <ul className="busca-lista">
      {pecas.map((p) => {
        const ehAtual = p.id === atualId;
        return (
          <li key={p.id} className="busca-item">
            <span className="busca-item-texto">
              <span className="busca-item-nome">{p.nome}</span>
              <span className="busca-item-detalhe">{detalheDaPecaBase(p)}</span>
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={ehAtual}
              onClick={() => aoEscolher(p)}
              aria-label={ehAtual ? `Atual: ${p.nome}` : `Usar esta: ${p.nome}`}
            >
              {ehAtual ? 'Atual' : 'Usar esta'}
            </Button>
          </li>
        );
      })}
    </ul>
  );
}
