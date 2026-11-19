import { Fragment, useState, type AnimationEvent, type CSSProperties } from 'react';
import { Button } from '@/components/ui/button';
import { fmt, fmtPosicao } from '../domain/formato';
import { NOTA_MAXIMA } from '../domain/nota';
import type { Build, TipoPeca } from '../domain/tipos';
import { estiloCorPeca } from './corPeca';
import { usePrefereMenosMovimento } from './movimento';
import './Placar.css';

export interface LinhaPlacar {
  id: string;
  nome: string;
  nota: number;
  /** Ausente na linha do seu PC. */
  build?: Build;
}

interface Props {
  linhas: readonly LinhaPlacar[];
  idSeuPc: string;
  iniciais: string;
}

const ROTULO_PECA: Record<TipoPeca, string> = {
  cpu: 'CPU',
  gpu: 'GPU',
  ram: 'RAM',
  armazenamento: 'Armazenamento',
  fonte: 'Fonte',
  placa: 'Placa-mãe',
};

const ORDEM_PECAS: TipoPeca[] = ['cpu', 'gpu', 'ram', 'armazenamento', 'fonte'];

/**
 * Placar de 16 linhas. A sua linha entra uma vez: desliza da última posição até a dela,
 * empurrando as de baixo (translateY; o estado final é o normal da linha).
 */
export function Placar({ linhas, idSeuPc, iniciais }: Props) {
  const reduzido = usePrefereMenosMovimento();
  const [entrou, setEntrou] = useState(false);
  const [aberta, setAberta] = useState<string | null>(null);

  const indiceSeu = linhas.findIndex((l) => l.id === idSeuPc);
  const saltos = indiceSeu >= 0 ? linhas.length - 1 - indiceSeu : 0;
  const animar = !reduzido && !entrou && saltos > 0;

  function aoEntrar(e: AnimationEvent<HTMLTableRowElement>) {
    if (e.target === e.currentTarget) setEntrou(true);
  }

  return (
    <table
      className={['placar', animar ? 'placar--entrando' : ''].filter(Boolean).join(' ')}
      style={{ '--saltos': saltos } as CSSProperties}
    >
      <caption className="sr-only">Placar: 15 builds de exemplo e o seu PC, da maior para a menor pontuação</caption>
      <colgroup>
        <col className="placar-col-pos" />
        <col />
        <col className="placar-col-pts" />
      </colgroup>
      <thead>
        <tr>
          <th scope="col">Pos.</th>
          <th scope="col">Build</th>
          <th scope="col" className="placar-pts">
            Pontuação
          </th>
        </tr>
      </thead>
      <tbody>
        {linhas.map((l, i) => {
          const seu = l.id === idSeuPc;
          const empurrada = indiceSeu >= 0 && i > indiceSeu;
          const idDetalhe = `placar-detalhe-${l.id}`;
          const estaAberta = aberta === l.id;
          const classes = ['placar-linha', seu ? 'placar-linha--seu' : '', empurrada ? 'placar-linha--empurrada' : '']
            .filter(Boolean)
            .join(' ');
          return (
            <Fragment key={l.id}>
              <tr
                className={classes}
                onAnimationEnd={seu ? aoEntrar : undefined}
                onClick={l.build ? () => setAberta(estaAberta ? null : l.id) : undefined}
              >
                <td className="placar-pos">{fmtPosicao(i + 1)}</td>
                <th scope="row" className="placar-nome">
                  {seu ? null : (
                    <span
                      className="placar-prop"
                      style={{ width: `${(Math.min(NOTA_MAXIMA, Math.max(0, l.nota)) / NOTA_MAXIMA) * 100}%` }}
                      aria-hidden="true"
                    />
                  )}
                  {l.build ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="texto"
                      className="placar-botao"
                      aria-expanded={estaAberta}
                      aria-controls={estaAberta ? idDetalhe : undefined}
                    >
                      {l.nome}
                    </Button>
                  ) : (
                    <span className="placar-nome-texto">{seu ? `${iniciais} · seu PC` : l.nome}</span>
                  )}
                </th>
                <td className="placar-pts">{fmt(l.nota)}</td>
              </tr>
              {l.build && estaAberta ? (
                <tr className="placar-detalhe">
                  <td colSpan={3} id={idDetalhe}>
                    <Detalhe build={l.build} />
                  </td>
                </tr>
              ) : null}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}

function Detalhe({ build }: { build: Build }) {
  const pecas = ORDEM_PECAS.flatMap((tipo) => build.pecas.filter((p) => p.tipo === tipo));
  return (
    <div className="detalhe">
      {build.referencia ? <p className="detalhe-ref">Referência da escala</p> : null}
      <dl className="detalhe-pecas">
        {pecas.map((p) => (
          <div key={`${p.tipo}-${p.nome}`} className="detalhe-peca">
            <dt>
              <span className="marca-peca" style={estiloCorPeca(p.tipo)} aria-hidden="true" />
              {ROTULO_PECA[p.tipo]}
            </dt>
            <dd>{p.nome}</dd>
          </div>
        ))}
      </dl>
      <p className="detalhe-subtitulo">Fontes da nota</p>
      <ul className="detalhe-fontes">
        {build.fontes.map((f) => (
          <li key={f}>{f}</li>
        ))}
      </ul>
    </div>
  );
}
