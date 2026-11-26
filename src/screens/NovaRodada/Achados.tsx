import { useId, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';

/** Um item do cartão: o que a procura achou pra um teste (ou pro Cyberpunk 2077). */
export interface ItemAchado {
  /** Chave estável (o teste e o caminho do arquivo). */
  chave: string;
  /** "HWiNFO · log_bateria.CSV". */
  titulo: string;
  /** "Documentos\logs · 21:15 · 4,2 MB". */
  onde: string;
  /** Pra qual teste vai ("HWiNFO", "FurMark 2", "jogo"). */
  destino: string;
  jogo: boolean;
}

interface Props {
  itens: readonly ItemAchado[];
  usando: boolean;
  /** Uma linha embaixo da lista (o CrystalDiskMark que não foi achado). */
  nota?: string;
  aoUsar: (chaves: string[]) => void;
  aoEscolherAMao: () => void;
}

/**
 * C · "O app procura sozinho" (v0.8.0, só no desktop): no topo do passo 2, o cartão com os arquivos
 * de hoje que a procura achou, um Checkbox por arquivo (marcados). "Usar os N" lê cada um como se
 * tivesse sido solto; "Escolher à mão" fecha o cartão. Nada entra sem esse clique.
 */
export function Achados({ itens, usando, nota, aoUsar, aoEscolherAMao }: Props) {
  const id = useId();
  const [desmarcados, setDesmarcados] = useState<ReadonlySet<string>>(new Set());
  const marcados = itens.filter((i) => !desmarcados.has(i.chave));
  const n = itens.length;

  return (
    <section className="achados" aria-labelledby={`${id}-titulo`}>
      <h3 className="achados-titulo" id={`${id}-titulo`}>
        Achei {n} {n === 1 ? 'arquivo' : 'arquivos'} de hoje
      </h3>
      <ul className="achados-lista">
        {itens.map((item, i) => {
          const idItem = `${id}-${i}`;
          return (
            <li key={item.chave} className="achado" style={{ animationDelay: `${i * 40}ms` }}>
              <Checkbox
                id={idItem}
                checked={!desmarcados.has(item.chave)}
                disabled={usando}
                onCheckedChange={(v) =>
                  setDesmarcados((atual) => {
                    const novo = new Set(atual);
                    if (v === true) novo.delete(item.chave);
                    else novo.add(item.chave);
                    return novo;
                  })
                }
              />
              <div className="achado-texto">
                <Label htmlFor={idItem} className="achado-arquivo">
                  {item.titulo}
                </Label>
                <p className="achado-onde">{item.onde}</p>
              </div>
              <span className={`etiqueta ${item.jogo ? 'etiqueta--mudo' : 'etiqueta--ok'}`}>
                <span className="sr-only">vai para </span>
                {item.destino}
              </span>
            </li>
          );
        })}
      </ul>
      {nota ? <p className="achados-nota">{nota}</p> : null}
      <div className="botoes">
        <Button
          type="button"
          onClick={() => aoUsar(marcados.map((m) => m.chave))}
          disabled={usando || marcados.length === 0}
          aria-busy={usando}
        >
          {usando ? 'Lendo os arquivos…' : marcados.length === 1 ? 'Usar o arquivo' : `Usar os ${marcados.length}`}
        </Button>
        <Button type="button" variant="outline" onClick={aoEscolherAMao} disabled={usando}>
          Escolher à mão
        </Button>
      </div>
    </section>
  );
}
