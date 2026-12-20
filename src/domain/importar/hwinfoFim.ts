/**
 * v1.5.0: a última temperatura de um log do HWiNFO que ainda está sendo gravado, lendo só o cabeçalho
 * (o começo do arquivo) e o fim dele, sem ler o log inteiro (um log de bateria passa de dezenas de MB).
 * Usa o leitor de sempre (`lerHwinfo`, campos `tempGpu` e `hotspot`): monta um CSV pequeno com a linha do
 * cabeçalho e as últimas linhas inteiras do fim, e lê. Com o log gravando ainda não tem a linha de grupos
 * do rodapé (que diz qual coluna é da placa dedicada): com duas GPUs no log, vale a maior temperatura entre
 * as colunas (`temperaturaGpuMaxima`), nunca a primeira (que pode ser a da integrada). Funções puras: os bytes vêm de quem chama
 * (`electron/hwinfoLog.ts`).
 */
import { decodificar, linhasDe } from './comum';
import { lerHwinfo } from './hwinfo';

/** Quanto do começo do arquivo basta pro cabeçalho (o de 326 colunas tem uns 12 KB). */
export const BYTES_CABECA_HWINFO = 64 * 1024;
/** Quanto do fim do arquivo ler (umas dezenas de linhas de medição). */
export const BYTES_FIM_HWINFO = 64 * 1024;
/** Quantas linhas do fim vão pro CSV pequeno (o leitor só precisa da última; as outras dão o decimal). */
export const LINHAS_DO_FIM = 20;

type Codificacao = 'utf-8' | 'utf-16le' | 'utf-16be' | 'windows-1252';

/** A codificação pelo começo do arquivo, como no `decodificar` (BOM; sem BOM, UTF-8 ou windows-1252). */
function codificacaoDe(cabeca: Uint8Array): Codificacao {
  if (cabeca[0] === 0xef && cabeca[1] === 0xbb && cabeca[2] === 0xbf) return 'utf-8';
  if (cabeca[0] === 0xff && cabeca[1] === 0xfe) return 'utf-16le';
  if (cabeca[0] === 0xfe && cabeca[1] === 0xff) return 'utf-16be';
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(cabeca, { stream: true });
    return 'utf-8';
  } catch {
    return 'windows-1252';
  }
}

/**
 * O CSV pequeno: a linha do cabeçalho e as últimas linhas inteiras do fim. `inicioDoFim` é onde o pedaço
 * do fim começa no arquivo: no meio do arquivo, a primeira linha do pedaço está cortada e fica de fora;
 * no começo (arquivo pequeno), a primeira é o próprio cabeçalho. null: sem cabeçalho legível.
 */
export function csvDoFimDoHwinfo(cabeca: Uint8Array, fim: Uint8Array, inicioDoFim: number): string | null {
  const lida = decodificar(cabeca);
  if (!lida.ok) return null;
  const cabecalho = linhasDe(lida.texto)[0];
  if (cabecalho === undefined) return null;
  const codificacao = codificacaoDe(cabeca);
  // Em UTF-16 cada caractere tem 2 bytes: um pedaço que começa em byte ímpar perde o primeiro.
  const alinhado = codificacao.startsWith('utf-16') && inicioDoFim % 2 === 1 ? fim.subarray(1) : fim;
  const texto = new TextDecoder(codificacao).decode(alinhado);
  const linhas = texto.split(/\r\n|\n|\r/);
  // A última pode estar pela metade (o HWiNFO gravando): o `lerHwinfo` já descarta a linha cortada.
  const inteiras = linhas.slice(1).filter((l) => l.trim() !== '');
  return [cabecalho, ...inteiras.slice(-LINHAS_DO_FIM)].join('\n');
}

/** A leitura ao vivo do fim do log. */
export interface LeituraDoFim {
  tempGpu: number | null;
  hotspot: number | null;
  /** A data e a hora da linha lida, como estão no log ("Date Time"): muda a cada linha nova. */
  dataHora: string | null;
}

/**
 * Temperatura que não existe numa GPU ligada (0 °C ou menos: o sensor sem leitura, uma placa parada)
 * conta como sem temperatura: a parada não teria como disparar por ela.
 */
function temperaturaPlausivel(v: number | null): number | null {
  return v !== null && v > 0 ? v : null;
}

/**
 * A última leitura do log: a temperatura da GPU e o hotspot da última linha de medição inteira, na ordem
 * do arquivo (com o relógio do PC voltando no meio, a última linha continua sendo a mais nova), e a data
 * e a hora dela. null: não é um log do HWiNFO, ou ainda não tem linha de medição.
 */
export function ultimaLeituraHwinfo(cabeca: Uint8Array, fim: Uint8Array, inicioDoFim: number): LeituraDoFim | null {
  const csv = csvDoFimDoHwinfo(cabeca, fim, inicioDoFim);
  if (csv === null) return null;
  const lido = lerHwinfo(new TextEncoder().encode(csv), 'log', { temperaturaGpuMaxima: true, ordemDoArquivo: true });
  if (!lido.ok) return null;
  const ultimo = lido.detalhes.serie[lido.detalhes.serie.length - 1];
  if (!ultimo) return null;
  return {
    tempGpu: temperaturaPlausivel(ultimo.tempGpu),
    hotspot: temperaturaPlausivel(ultimo.hotspot),
    dataHora: lido.detalhes.ultimaDataHora ?? null,
  };
}
