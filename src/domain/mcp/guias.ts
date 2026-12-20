/**
 * v1.5.0: o passo a passo dos testes guiados (`guia_do_teste`): CPU-Z, CrystalDiskMark e o log do HWiNFO.
 * Os mesmos textos dos tutoriais do app (`src/tutoriais/passos.ts`: a "Preparar a bateria" e o "Como
 * pegar" da Nova rodada), sem a marcação, e a versão do programa da última rodada salva. Só o servidor MCP
 * usa (fica fora de `bateria.ts`, que o processo principal também importa). Funções puras.
 */
import { ultimaVersaoPrograma } from '../../data/derivados';
import { COMO_PEGAR, comPastaLog, pedacosDoTexto, PREPARAR, type PassoTutorial } from '../../tutoriais/passos';
import { textoSeguro } from '../ia/contexto';
import type { IdPreparacao, Rodada } from '../tipos';
import type { TesteGuiado } from './bateria';

/** A pasta do log nos textos pro Claude (nunca o caminho de verdade, que tem o nome da conta). */
const PASTA_LOG_NO_GUIA = 'a pasta do log escolhida no app (padrão: Documentos\\logs)';

/**
 * O passo da pasta do log: no app, depois dos dois-pontos vêm a pasta e o botão de escolher; no guia, a
 * pasta por extenso e onde trocar.
 */
const ESCOLHER_PASTA_NO_GUIA = `${PASTA_LOG_NO_GUIA}. Pra trocar: no Benchmaxxing, Preparar a bateria, cartão HWiNFO, botão "Escolher outra pasta". O log do HWiNFO tem de ser salvo nesta pasta (é ela que o app vigia).`;

/** O texto do tutorial sem a marcação (`**`, crases) e com a pasta do log por extenso. */
function textoDoPasso(p: PassoTutorial): string {
  const texto = pedacosDoTexto(comPastaLog(p.texto, PASTA_LOG_NO_GUIA))
    .map((pedaco) => pedaco.texto)
    .join('');
  if (p.caminho) return `${texto} ${comPastaLog(p.caminho, PASTA_LOG_NO_GUIA)}`;
  return p.escolherPasta ? `${texto} ${ESCOLHER_PASTA_NO_GUIA}` : texto;
}

function semMarcacao(t: string): string {
  return pedacosDoTexto(comPastaLog(t, PASTA_LOG_NO_GUIA))
    .map((pedaco) => pedaco.texto)
    .join('');
}

const ID_PREPARAR: Readonly<Record<TesteGuiado, IdPreparacao>> = {
  cpuz: 'cpuz',
  crystaldiskmark: 'crystaldiskmark',
  hwinfo: 'hwinfo',
};

/**
 * `guia_do_teste`: o passo a passo fixo do app (os mesmos textos da "Preparar a bateria" e do "Como pegar"
 * da Nova rodada) pra pessoa fazer, e a versão do programa da última rodada salva (precisa ser a mesma
 * entre rodadas). O Claude não abre nada: só passa as instruções.
 */
export function guiaDoTeste(teste: TesteGuiado, rodadas: readonly Rodada[] = []) {
  const preparar = PREPARAR.find((c) => c.id === ID_PREPARAR[teste]);
  const comoPegar = COMO_PEGAR[teste];
  const versao = ultimaVersaoPrograma(rodadas, teste);
  return {
    teste,
    nome: preparar?.nome ?? teste,
    quemRoda: 'A pessoa. O Claude só passa o passo a passo; o app não abre este programa.',
    oQueMede: preparar ? semMarcacao(preparar.mede) : null,
    antesDaPrimeiraVez: preparar ? preparar.passos.map(textoDoPasso) : [],
    // O título do bloco na Nova rodada ("Como pegar o arquivo" ou, no CPU-Z, "Como pegar os números").
    naBateria: { titulo: comoPegar.titulo, passos: comoPegar.passos.map(textoDoPasso) },
    ...(comoPegar.nota ? { observacao: semMarcacao(comoPegar.nota) } : {}),
    versaoNaUltimaRodada: versao ? textoSeguro(versao, 40) : null,
    ondeFica: 'Os passos que dizem "aqui no app" são na Nova rodada do Benchmaxxing.',
  };
}
