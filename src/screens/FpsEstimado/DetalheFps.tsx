import { useId, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Selo } from '../../components/Selo';
import { nomeCurto } from '../../data/derivados';
import { gpuPorId } from '../../domain/base';
import { faixaParaMostrar, type FpsEstimado, type FpsPublicado, type FpsSem } from '../../domain/fps';
import { DADOS_FPS } from '../../domain/fpsDados';
import { fmtData } from '../../domain/formato';
import type { MedicaoJogo, SpecsPerfil } from '../../domain/tipos';
import { useIrPara } from '../../navegacao';
import { usePlataforma } from '../../platform/plataforma';
import {
  conferenciaDaCelula,
  explicarSem,
  fmtFps,
  fmtIndice,
  fmtMesAno,
  fmtPeso,
  notaDoCyberpunk,
  resumoPublicado,
  type CelulaFps,
  type LinhaFps,
} from './tabela';

interface Props {
  /** Id do painel (as células da tabela apontam pra ele com aria-controls). */
  id: string;
  linha: LinhaFps;
  celula: CelulaFps;
  exemplo: boolean;
  /** As peças da tela (o nome do processador no aviso dele). */
  pecas: SpecsPerfil;
  /** O nome da placa de vídeo nos textos de "sem estimativa" (o da base, ou o do perfil fora dela). */
  placa: string;
  /** A medição mais recente do Cyberpunk 2077 (por que ela entrou ou não na conta). */
  cyberpunk: MedicaoJogo | null;
}

/**
 * O painel ao lado da tabela (v0.11.0, opção B): o número escolhido e de onde ele veio. Publicado: a
 * mediana e a lista de fontes, com o link de cada artigo. Estimativa: a força da placa, o peso do
 * jogo (as bancadas), a conta, a segunda estimativa, o teto e a validação. Sem número: o motivo e o
 * que fazer. v0.13.0: o painel não é mais região viva (lia o painel inteiro, até 1.200 caracteres, a
 * cada escolha); uma linha de status anuncia só o número escolhido, e o resto fica pra navegar.
 */
export function DetalheFps({ id, linha, celula, exemplo, pecas, placa, cyberpunk }: Props) {
  const idTitulo = useId();
  // O link que falhou, pela célula (trocou de número, o erro some).
  const [erroEm, setErroEm] = useState<string | null>(null);
  const chave = `${linha.jogoId}|${celula.resolucao}`;
  const aoFalhar = () => setErroEm(chave);
  const r = celula.resultado;
  const conferencia = conferenciaDaCelula(linha, celula);

  return (
    <aside id={id} className="painel fps-detalhe" data-tipo={r.tipo} aria-labelledby={idTitulo}>
      <p className="sr-only" role="status">
        {celula.rotulo}. Detalhes no painel ao lado.
      </p>
      <header className="fps-detalhe-cab">
        <h2 className="fps-detalhe-titulo" id={idTitulo}>
          {linha.nome} · {linha.preset} · {celula.resolucao}
        </h2>
        {exemplo ? <Selo /> : null}
      </header>

      {r.tipo === 'publicado' ? (
        <Publicado r={r} celula={celula} preset={linha.preset} aoFalhar={aoFalhar} />
      ) : r.tipo === 'estimativa' ? (
        <Estimativa r={r} celula={celula} nome={linha.nome} cyberpunk={cyberpunk} aoFalhar={aoFalhar} />
      ) : (
        <Sem r={r} nome={linha.nome} placa={placa} />
      )}

      {r.tipo !== 'sem' && r.avisoProcessador ? (
        <p className="fps-nota fps-nota--aviso">
          <strong>Seu processador pode segurar o FPS aqui.</strong> No {linha.nome} em {r.resolucao} quem limita costuma
          ser o processador. Os reviews usam processador topo de linha; com o {pecas.cpu.nome}, espere menos que o número
          mostrado.
        </p>
      ) : null}

      {r.tipo !== 'sem' && r.ressalva ? (
        <p className="fps-nota">
          <strong>Sobre os dados deste jogo:</strong> {r.ressalva}
        </p>
      ) : null}

      {conferencia ? (
        <p className={conferencia.tipo === 'conferido' && conferencia.conferencia.situacao === 'abaixo' ? 'fps-nota fps-nota--aviso' : 'fps-nota'}>
          Você mediu <strong>{fmtFps(conferencia.medicao.fpsMedio)} FPS</strong> na{' '}
          {`${nomeCurto(conferencia.rodada)} (${fmtData(conferencia.rodada.data)})`}
          {conferencia.tipo === 'conferido' ? (
            <>
              : {conferencia.conferencia.texto}.{conferencia.conferencia.dica ? ` ${conferencia.conferencia.dica}` : null}
            </>
          ) : conferencia.tipo === 'outra-placa' ? (
            <>
              {' '}
              com outra placa{conferencia.rodada.pecas ? ` (${conferencia.rodada.pecas.gpu.nome})` : null}: não dá pra comparar
              com a placa de agora.
            </>
          ) : (
            <>
              {' '}
              com o preset {conferencia.medicao.preset}: não dá pra comparar com o {linha.preset} da tabela.
            </>
          )}
        </p>
      ) : null}

      {erroEm === chave ? (
        <p className="campo-erro" role="alert">
          Não deu pra abrir o navegador.
        </p>
      ) : null}
    </aside>
  );
}

/** O número grande e o tipo dele ("estimativa · calculado, não medido"). */
function Numero({ texto, tipo, rotuloTipo }: { texto: string; tipo: 'publicado' | 'estimativa'; rotuloTipo: string }) {
  return (
    <div className="fps-numero-caixa">
      <p className="fps-numero">
        <span className="fps-numero-valor">{texto}</span> <span className="fps-numero-unidade">FPS</span>
      </p>
      <span className={`fps-tipo fps-tipo--${tipo}`}>{rotuloTipo}</span>
    </div>
  );
}

/**
 * O link do artigo de uma fonte. No navegador, um link normal em outra aba; no desktop, pela ponte (o
 * processo principal só abre https de um domínio da lista fixa de `domain/fontesFps.ts`).
 */
function LinkFonte({ url, children, aoFalhar }: { url: string; children: ReactNode; aoFalhar: () => void }) {
  const plataforma = usePlataforma();
  const abrir = plataforma.abrirFonteFps;
  if (!abrir) {
    return (
      <a className="fps-link" href={url} target="_blank" rel="noopener noreferrer">
        {children}
        <span className="sr-only"> (abre o artigo em outra aba)</span>
      </a>
    );
  }
  return (
    <button
      type="button"
      className="fps-link"
      onClick={() => {
        abrir(url).catch(aoFalhar);
      }}
    >
      {children}
      <span className="sr-only"> (abre o artigo no navegador)</span>
    </button>
  );
}

function Publicado({
  r,
  celula,
  preset,
  aoFalhar,
}: {
  r: FpsPublicado;
  celula: CelulaFps;
  preset: string;
  aoFalhar: () => void;
}) {
  return (
    <>
      <Numero texto={celula.texto} tipo="publicado" rotuloTipo="publicado · medido por review" />
      <p className="fps-texto">{resumoPublicado(r)}:</p>
      <ul className="fps-fontes">
        {r.lista.map((f, i) => (
          <li key={`${f.url}-${i}`}>
            <div className="fps-fonte-linha">
              <LinkFonte url={f.url} aoFalhar={aoFalhar}>
                {f.site}
              </LinkFonte>
              <span className="fps-fonte-fps">{fmtFps(f.fps)} FPS</span>
            </div>
            <p className="fps-fonte-info">
              {fmtMesAno(f.data)}
              {f.preset ? ` · ${f.preset}` : null}
              {f.presetDiferente ? (
                <>
                  {' '}
                  <span className="etiqueta etiqueta--aviso">outro preset</span>
                </>
              ) : null}
            </p>
          </li>
        ))}
      </ul>
      {r.presetDiferente ? (
        <p className="fps-nota fps-nota--aviso">
          {r.fontes === 1 ? 'A fonte testou' : 'Alguma fonte testou'} com outro preset: o número pode não bater com o{' '}
          {preset}.
        </p>
      ) : null}
    </>
  );
}

function Estimativa({
  r,
  celula,
  nome,
  cyberpunk,
  aoFalhar,
}: {
  r: FpsEstimado;
  celula: CelulaFps;
  nome: string;
  cyberpunk: MedicaoJogo | null;
  aoFalhar: () => void;
}) {
  const { min, max } = faixaParaMostrar(r);
  const referencia = gpuPorId(DADOS_FPS.referencia);
  const indiceReferencia = DADOS_FPS.indice[r.resolucao][DADOS_FPS.referencia];
  const reviews = r.bancadas.length === 1 ? 'um review' : `${r.bancadas.length} reviews`;
  const nota = notaDoCyberpunk(r.semSegunda, cyberpunk, r.resolucao);
  const pct = Math.round(r.validacao.dentro * 100);
  // O teto corta o número (limitadoPeloTeto) ou só o alto da faixa (o +22% passaria dele).
  const faixaNoTeto = r.teto !== null && r.max >= r.teto;
  return (
    <>
      <Numero texto={celula.texto} tipo="estimativa" rotuloTipo="estimativa · calculado, não medido" />
      <p className="fps-texto">
        Ninguém publicou esse jogo com a sua placa em {r.resolucao}. A conta usa a força da placa e o peso do jogo em{' '}
        {reviews}:
      </p>
      <ol className="fps-conta">
        <li>
          <strong>Força da placa:</strong> {fmtIndice(r.indice.valor)}{' '}
          {r.indice.origem === 'toms'
            ? "no índice da Tom's Hardware"
            : "no índice interno, tirado da própria pesquisa"}{' '}
          em {r.resolucao}
          {referencia && indiceReferencia ? ` (${referencia.nome} = ${fmtIndice(indiceReferencia.valor)})` : null}.
          {r.indice.toms !== undefined
            ? ` A Tom's dá ${fmtIndice(r.indice.toms)}, longe demais do que os reviews mostram: vale o interno.`
            : r.indice.origem === 'interno'
              ? " A Tom's não testou esta placa."
              : null}
        </li>
        <li>
          <strong>Peso do jogo:</strong> quanto o jogo rende por ponto de índice em cada review.
          <ul className="fps-bancadas">
            {r.bancadas.map((b) => (
              <li key={b.url}>
                <LinkFonte url={b.url} aoFalhar={aoFalhar}>
                  {b.site}
                </LinkFonte>
                , {fmtMesAno(b.data)} ({b.placas} placas): <span className="fps-num">{fmtPeso(b.peso)}</span>
              </li>
            ))}
          </ul>
          {r.bancadas.length > 1 ? `Mediana ponderada pelas placas: ${fmtPeso(r.peso)}.` : null}
        </li>
        <li>
          <strong>Conta:</strong> {fmtIndice(r.indice.valor)} × {fmtPeso(r.peso)} ≈ {fmtFps(r.porIndice)} FPS.
        </li>
        {r.segunda ? (
          <li>
            <strong>Seu Cyberpunk:</strong> você mediu {fmtFps(r.segunda.cyberpunk)} FPS no Cyberpunk 2077 (Alto, sem ray
            tracing). Nas {r.segunda.placas} placas com os dois jogos publicados, o {nome} rende {fmtPeso(r.segunda.razao)}{' '}
            vezes o FPS do Cyberpunk: {fmtFps(r.segunda.fps)} FPS. A média das duas estimativas dá{' '}
            {fmtFps(Math.sqrt(r.porIndice * r.segunda.fps))} FPS.
          </li>
        ) : null}
        {faixaNoTeto && r.teto !== null ? (
          <li>
            <strong>Teto:</strong> ninguém publicou {nome} acima de {fmtFps(r.teto)} FPS em {r.resolucao}, nem com a placa
            mais forte. Acima disso quem limita é o processador do teste, então a{' '}
            {r.limitadoPeloTeto ? 'estimativa' : 'faixa'} para aí.
          </li>
        ) : null}
        <li>
          <strong>Faixa:</strong> {fmtFps(min, 'faixa')} a {fmtFps(max, 'faixa')} FPS ({fmtFps(r.fps)} FPS
          {faixaNoTeto ? ', −22% e, pra cima, só até o teto' : ', ±22%'}).
        </li>
      </ol>
      <p className="fps-texto fps-texto--mudo">
        Na validação, a faixa acertou {pct}% dos casos em {r.resolucao} (cada um dos {r.validacao.casos} números
        publicados, estimado sem ele).
      </p>
      {nota ? (
        <p className={nota.titulo ? 'fps-nota fps-nota--aviso' : 'fps-nota'}>
          {nota.titulo ? <strong>{nota.titulo}.</strong> : null} {nota.texto}
          {nota.dica ? ` ${nota.dica}` : null}
        </p>
      ) : null}
    </>
  );
}

function Sem({ r, nome, placa }: { r: FpsSem; nome: string; placa: string }) {
  const irPara = useIrPara();
  const { titulo, texto, acao } = explicarSem(r.motivo, { jogo: nome, resolucao: r.resolucao, placa });
  return (
    <>
      <div className="fps-numero-caixa">
        <h3 className="fps-sem-titulo">{titulo}</h3>
        <span className="fps-tipo">sem estimativa</span>
      </div>
      <p className="fps-texto">{texto}</p>
      {acao ? (
        <div className="botoes">
          <Button type="button" variant="outline" size="sm" onClick={() => irPara(acao.aba)}>
            {acao.rotulo}
          </Button>
        </div>
      ) : null}
    </>
  );
}
