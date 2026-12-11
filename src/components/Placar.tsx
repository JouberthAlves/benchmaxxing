import { Fragment, useState, type AnimationEvent, type CSSProperties, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { modeloDaNota, selosDaNota, titulosDosSelos, type LinhaPlacar } from '../data/derivados';
import { textoFonteDasBuilds, type BuildDaBase } from '../domain/builds';
import { fmt, fmtPosicao } from '../domain/formato';
import { NOTA_MAXIMA, ROTULO_NOTA, textoNotaGeral } from '../domain/nota';
import { estiloCorPeca } from './corPeca';
import { usePrefereMenosMovimento } from './movimento';
import { SelosNota } from './SeloNota';
import './Placar.css';

interface Props {
  linhas: readonly LinhaPlacar[];
  idSeuPc: string;
  iniciais: string;
  /** v0.12.0: de onde saíram as notas das builds (o rodapé do detalhe). Padrão: a base de peças. */
  fonte?: string;
  /** v0.12.0: a legenda da tabela pro leitor de tela (o placar de cada bateria tem a dele). */
  legenda?: string;
  /** v0.12.0: um selo depois do nome da sua linha (no placar Blender sem rodada dela: "pela base"). */
  seloSeuPc?: ReactNode;
}

/**
 * Placar: as builds da base (15 de PC comum e a Threadripper, v0.9.0) e o seu PC, quando ele tem
 * nota. A sua linha entra uma vez: desliza da última posição até a dela,
 * empurrando as de baixo (translateY; o estado final é o normal da linha).
 */
export function Placar({
  linhas,
  idSeuPc,
  iniciais,
  fonte = textoFonteDasBuilds(),
  legenda = 'Placar: 15 builds montadas com a base de peças e o seu PC.',
  seloSeuPc,
}: Props) {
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
      <caption className="sr-only">{legenda}</caption>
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
                    <span className="placar-nome-texto">
                      {seu ? `${iniciais} · seu PC` : l.nome}
                      {seu && seloSeuPc ? <span className="placar-nome-selo">{seloSeuPc}</span> : null}
                    </span>
                  )}
                </th>
                <td className="placar-pts">{l.acimaDoTopo ? textoNotaGeral(l.nota) : fmt(l.nota)}</td>
              </tr>
              {l.build && estaAberta ? (
                <tr className="placar-detalhe">
                  <td colSpan={3} id={idDetalhe}>
                    <Detalhe build={l.build} fonte={fonte} />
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

/** As peças da build com a nota de cada uma (e o selo da métrica que usou) e a versão da base. */
function Detalhe({ build, fonte }: { build: BuildDaBase; fonte: string }) {
  return (
    <div className="detalhe">
      {build.acimaDoTopo ? <p className="detalhe-ref">Acima da escala (+10.000)</p> : null}
      <dl className="detalhe-pecas">
        {build.notas.map((n) => (
          <div key={n.tipo} className="detalhe-peca">
            <dt>
              <span className="marca-peca" style={estiloCorPeca(n.tipo)} aria-hidden="true" />
              {ROTULO_NOTA[n.tipo]}
            </dt>
            <dd>
              {n.tipo === 'temperatura' ? n.explicacao : modeloDaNota(n, build.specs)}
              <span className="detalhe-nota">
                <span className="num">{n.selo === 'sem-dado' ? '—' : fmt(n.nota)}</span>
                <SelosNota tipos={selosDaNota(n, { build: true })} titulos={titulosDosSelos(n)} />
              </span>
            </dd>
          </div>
        ))}
      </dl>
      <p className="detalhe-subtitulo">{fonte}</p>
    </div>
  );
}
