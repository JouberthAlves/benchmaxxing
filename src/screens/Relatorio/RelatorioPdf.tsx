import type { CSSProperties } from 'react';
import { corPeca } from '../../components/corPeca';
import { GraficoLinha, type SerieLinha } from '../../components/GraficoLinha';
import { fmt } from '../../domain/formato';
import { NOTA_MAXIMA, textoNotaGeral } from '../../domain/nota';
import { NOME_BATERIA } from '../../domain/perfil';
import {
  eixoDoHistorico,
  historicoMisturado,
  linhaGerado,
  textoDoPlacar,
  type PecaRelatorio,
  type Relatorio,
} from '../../domain/relatorio';
import './RelatorioPdf.css';

/**
 * O relatório em PDF (v0.10.0): uma folha A4 clara (independe do tema), com margens de 14 mm (o
 * `@page` do CSS e o `printToPDF`). Cabeçalho, nota geral grande e posição, a tabela das peças com
 * a barra na cor de cada peça, dois gráficos (evolução da nota e pico da CPU, com o `GraficoLinha`
 * do Ranking), o que mudou, as condições, as rodadas e o rodapé com a versão da base. Cabe em até 2
 * páginas: as linhas não se partem entre páginas; os blocos sim (um bloco inteiro empurrado pra a
 * página seguinte deixaria uma página quase em branco).
 */
/**
 * As rodadas da tabela e dos gráficos do PDF (as mais recentes e a do relatório): o resto não caberia
 * em 2 páginas, e no gráfico os rótulos do eixo se encavalariam.
 */
const MAX_HISTORICO_PDF = 12;

/** O parágrafo "o que mudou" no PDF, em caracteres (o .md leva o texto inteiro). */
const MAX_RESUMO_PDF = 600;

function cortado(texto: string, max: number): string {
  return texto.length <= max ? texto : `${texto.slice(0, max - 1).trimEnd()}…`;
}

export function RelatorioPdf({ rel }: { rel: Relatorio }) {
  const corte = rel.historico.length - MAX_HISTORICO_PDF;
  const historico = rel.historico.filter((h, i) => i >= corte || h.atual);
  const foraDaTabela = rel.historico.length - historico.length;
  // v0.12.0: com rodadas das duas baterias, a evolução da nota mostra só as da bateria do relatório
  // (notas de baterias diferentes não se comparam); a tabela diz a bateria de cada uma.
  const misturado = historicoMisturado(rel);
  const daBateria = historico.filter((h) => h.bateria === rel.bateria);
  const eixoNota = eixoDoHistorico(daBateria);
  const eixo = eixoDoHistorico(historico);
  const comTemperatura = historico.filter((h) => h.picoCpu !== null).length;
  const ateOTopo = daBateria.every((h) => h.nota <= NOTA_MAXIMA);
  const serieNota: SerieLinha[] = [
    { id: 'nota', rotulo: 'Nota geral', cor: 'var(--brand)', valores: daBateria.map((h) => h.nota) },
  ];
  const serieTemp: SerieLinha[] = [
    { id: 'cpu', rotulo: 'CPU', cor: 'var(--peca-temp)', valores: historico.map((h) => h.picoCpu) },
  ];
  const meta = [rel.iniciais, rel.geradoEm].filter((x): x is string => Boolean(x)).join(' · ');
  const nomeBateria = NOME_BATERIA[rel.bateria];

  return (
    <article className="relatorio" aria-label="Relatório do Benchmaxxing">
      <header className="rel-cab">
        <p className="rel-cab-marca">
          <strong>Benchmaxxing · relatório</strong>
          {/* v0.12.0: a bateria da rodada no cabeçalho. */}
          <span className="selo rel-bateria">bateria {nomeBateria}</span>
          {rel.exemplo ? (
            <span className="selo rel-exemplo" title="Dados de exemplo, não são medição real">
              EXEMPLO
            </span>
          ) : null}
        </p>
        <p className="rel-cab-meta">{meta}</p>
      </header>

      <section className="rel-geral" aria-label="Nota geral">
        <p className="rel-geral-num">{rel.geral.texto}</p>
        <div className="rel-geral-texto">
          <p className="rel-geral-de">
            {rel.geral.acimaDoTopo ? 'acima da escala de 10.000' : 'de 10.000'} · posição{' '}
            <strong>{rel.geral.posicao}</strong> de {rel.geral.total} {textoDoPlacar(rel.bateria)}
          </p>
          <p className="rel-rodada">
            {rel.rodada.nome} · {rel.rodada.data}
            {rel.rodada.completa ? '' : ' · incompleta'}
          </p>
          <p className="rel-pc">{rel.pc.join(' · ')}</p>
        </div>
      </section>
      {rel.aviso ? <p className="rel-aviso">{rel.aviso}.</p> : null}
      {rel.avisoPecas ? <p className="rel-aviso">{rel.avisoPecas}.</p> : null}

      <table className="rel-pecas">
        <caption className="sr-only">Nota de cada peça, de 0 a 10.000</caption>
        <thead>
          <tr>
            <th scope="col">Peça</th>
            <th scope="col" className="rel-dir">
              Nota
            </th>
            <th scope="col">
              <span className="sr-only">Barra</span>
            </th>
            <th scope="col">Medido</th>
            <th scope="col">Média do modelo</th>
          </tr>
        </thead>
        <tbody>
          {rel.pecas.map((p) => (
            <LinhaPeca key={p.tipo} p={p} />
          ))}
        </tbody>
      </table>

      <div className="rel-graficos">
        <div className="rel-grafico">
          <h2 className="rel-titulo">{misturado ? `Evolução da nota (bateria ${nomeBateria})` : 'Evolução da nota'}</h2>
          <GraficoLinha
            rodadas={eixoNota}
            series={serieNota}
            unidade="pts"
            melhor="maior"
            passoMinimo={100}
            teto={ateOTopo ? NOTA_MAXIMA : undefined}
            formatar={textoNotaGeral}
            descricao={
              misturado
                ? `Nota geral de cada rodada da bateria ${nomeBateria}, de 0 a 10.000, em ordem de data`
                : 'Nota geral de cada rodada, de 0 a 10.000, em ordem de data'
            }
          />
        </div>
        <div className="rel-grafico">
          <h2 className="rel-titulo">Temperatura de pico da CPU</h2>
          {comTemperatura > 0 ? (
            <GraficoLinha
              rodadas={eixo}
              series={serieTemp}
              unidade="°C"
              melhor="menor"
              passoMinimo={5}
              descricao="Temperatura de pico da CPU em cada rodada, em °C, em ordem de data (menor é melhor)"
            />
          ) : (
            <p className="rel-mudo">Nenhuma rodada com o pico da CPU no HWiNFO.</p>
          )}
        </div>
      </div>

      <section className="rel-bloco">
        <h2 className="rel-titulo">O que mudou</h2>
        <p>{cortado(rel.resumo, MAX_RESUMO_PDF)}</p>
        {rel.temperatura.texto ? (
          <p className="rel-mudo">
            {rel.temperatura.texto}
            {rel.temperatura.picoGpu !== null ? ` Pico da GPU: ${fmt(rel.temperatura.picoGpu)} °C.` : ''}
          </p>
        ) : null}
        {rel.condicoes.length > 0 ? (
          <dl className="rel-condicoes">
            {rel.condicoes.map((c) => (
              <div key={c.rotulo}>
                <dt>{c.rotulo}</dt>
                <dd>{c.valor}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </section>

      <section className="rel-bloco">
        <h2 className="rel-titulo">Rodadas</h2>
        <table className="rel-historico">
          <thead>
            <tr>
              <th scope="col">#</th>
              <th scope="col">Data</th>
              <th scope="col">Rodada</th>
              <th scope="col" className="rel-dir">
                Nota
              </th>
              <th scope="col">O que mudou</th>
            </tr>
          </thead>
          <tbody>
            {historico.map((h) => (
              <tr key={h.id} className={h.atual ? 'rel-atual' : undefined} aria-current={h.atual ? 'true' : undefined}>
                <td>R{h.numero}</td>
                <td>{h.data}</td>
                <td>
                  {h.nome}
                  {/* v0.12.0: com as duas baterias no histórico, a de cada rodada. */}
                  {misturado ? <span className="rel-mudo"> · {NOME_BATERIA[h.bateria]}</span> : null}
                  {h.completa ? null : <span className="rel-mudo"> (incompleta{h.faltou ? `: ${h.faltou}` : ''})</span>}
                </td>
                <td className="rel-dir rel-num">{h.texto}</td>
                {/* Sem os detalhes: eles estão no "O que mudou" (da rodada do relatório) e no .md. */}
                <td>{h.mudancasCurto ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {foraDaTabela > 0 ? (
          <p className="rel-mudo">
            {foraDaTabela === 1
              ? '1 rodada mais antiga ficou de fora da tabela (o arquivo .md tem todas).'
              : `${foraDaTabela} rodadas mais antigas ficaram de fora da tabela (o arquivo .md tem todas).`}
          </p>
        ) : null}
      </section>

      <footer className="rel-rodape">
        {linhaGerado(rel)}.{rel.exemplo ? ' Números de exemplo.' : ''}
      </footer>
    </article>
  );
}

function LinhaPeca({ p }: { p: PecaRelatorio }) {
  const media = [p.media, p.entreIguais].filter((x): x is string => x !== null);
  const estilo = { '--cor-peca': corPeca(p.tipo), width: `${p.fracao * 100}%` } as CSSProperties;
  return (
    <tr>
      <th scope="row">
        <span className="rel-peca">{p.rotulo}</span>
        <span className="rel-modelo">{p.modelo}</span>
      </th>
      <td className="rel-dir rel-num">{p.texto}</td>
      <td className="rel-barra-cel" aria-hidden="true">
        <div className="rel-barra">
          <div className="rel-barra-cheia" style={estilo} />
        </div>
      </td>
      <td>{p.nota === null ? p.explicacao : p.medido}</td>
      <td>
        {media.length > 0 ? media.join('; ') : '—'}
        {p.selos.map((s) => (
          <span key={s} className="selo rel-selo">
            {s}
          </span>
        ))}
      </td>
    </tr>
  );
}
