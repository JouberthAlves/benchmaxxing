import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { CampoTexto } from '../../components/Campo';
import { basePecas, type PecaBase } from '../../data/exemplo';
import type { TipoPeca } from '../../domain/tipos';

interface Props {
  id: string;
  tipo: TipoPeca;
  rotuloTipo: string;
  nomeAtual: string;
  /** v0.7.0: a peça atual (lida do PC) não está na base: oferece logo as de desempenho parecido. */
  foraDaBase?: boolean;
  aoEscolher: (peca: PecaBase) => void;
}

function normalizar(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Busca na base de peças (exemplo). Sem resultado: oferece peças de desempenho parecido. */
export function BuscaPeca({ id, tipo, rotuloTipo, nomeAtual, foraDaBase = false, aoEscolher }: Props) {
  const [busca, setBusca] = useState('');
  const [verSimilares, setVerSimilares] = useState(false);

  const daBase = basePecas.filter((p) => p.tipo === tipo);
  const termo = normalizar(busca);
  const achadas = termo ? daBase.filter((p) => normalizar(`${p.nome} ${p.detalhe}`).includes(termo)) : daBase;
  const atual = daBase.find((p) => p.nome === nomeAtual);
  const referencia =
    atual?.desempenho ?? (daBase.length ? daBase.reduce((s, p) => s + p.desempenho, 0) / daBase.length : 0);
  const similares = daBase
    .filter((p) => p.nome !== nomeAtual)
    .sort((a, b) => Math.abs(a.desempenho - referencia) - Math.abs(b.desempenho - referencia))
    .slice(0, 3);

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
        {achadas.length === 0
          ? 'Nenhuma peça encontrada.'
          : `${achadas.length} ${achadas.length === 1 ? 'peça' : 'peças'} na base de exemplo.`}
      </p>
      {foraDaBase && achadas.length > 0 ? (
        <div className="busca-vazia">
          <p>A sua peça não está na base. Gostaria de procurar por uma com desempenho similar?</p>
          {verSimilares ? (
            <ListaPecas pecas={similares} nomeAtual={nomeAtual} aoEscolher={aoEscolher} />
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
        <ListaPecas pecas={achadas} nomeAtual={nomeAtual} aoEscolher={aoEscolher} />
      ) : (
        <div className="busca-vazia">
          <p>Não achou a sua peça? Gostaria de procurar por uma com desempenho similar?</p>
          {verSimilares ? (
            <ListaPecas pecas={similares} nomeAtual={nomeAtual} aoEscolher={aoEscolher} />
          ) : (
            <div className="botoes">
              <Button type="button" variant="outline" size="sm" onClick={() => setVerSimilares(true)}>
                Sim, mostrar similares
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ListaPecas({
  pecas,
  nomeAtual,
  aoEscolher,
}: {
  pecas: readonly PecaBase[];
  nomeAtual: string;
  aoEscolher: (peca: PecaBase) => void;
}) {
  return (
    <ul className="busca-lista">
      {pecas.map((p) => {
        const ehAtual = p.nome === nomeAtual;
        return (
          <li key={p.nome} className="busca-item">
            <span className="busca-item-texto">
              <span className="busca-item-nome">{p.nome}</span>
              <span className="busca-item-detalhe">{p.detalhe}</span>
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
