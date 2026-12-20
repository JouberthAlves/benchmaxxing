/**
 * v1.5.0: o log do HWiNFO visto pelo app durante o MCP que conduz a bateria. Acha o CSV de hoje mais novo
 * na pasta do log (a escolhida na Preparar, senão `Documentos\logs`), diz se está sendo gravado (mudou há
 * menos de 15 s) e lê a última temperatura da GPU e o hotspot só do cabeçalho e do fim do arquivo
 * (`ultimaLeituraHwinfo`). Sem `import` de 'electron', pra rodar no Vitest; nada de caminho no retorno
 * nem no log.
 */
import fs from 'node:fs';
import path from 'node:path';
import { BYTES_CABECA_HWINFO, BYTES_FIM_HWINFO, ultimaLeituraHwinfo, type LeituraDoFim } from '../src/domain/importar/hwinfoFim';
import { LOG_PARADO_MS, type EstadoLog } from '../src/domain/mcp/bateria';
import { MAX_ENTRADAS_PASTA } from './arquivos';

/** O log visto agora, com o que o app precisa pra vigiar (o tamanho e a data mudam a cada linha nova). */
export interface LogVisto extends EstadoLog {
  /** O arquivo mudou quando (ms); null sem arquivo de hoje. Fica no processo principal: não vai pro Claude. */
  modificadoMs: number | null;
  tamanho: number | null;
  /**
   * A data e a hora da última linha lida, como estão no log (null: sem leitura). A vigia só conta uma
   * leitura como nova quando ela muda. Fica no processo principal: não vai pro Claude.
   */
  dataHora: string | null;
}

export const LOG_SEM_ARQUIVO: LogVisto = {
  gravando: false,
  atualizadoHaS: null,
  tempGpu: null,
  hotspot: null,
  modificadoMs: null,
  tamanho: null,
  dataHora: null,
};

/**
 * (agente) Um CSV com a data de modificação mais de 2 s no futuro não conta (o relógio do PC estava
 * adiantado quando ele foi gravado e voltou depois): pela data, ele pareceria sendo gravado agora mesmo,
 * e esconderia o log de verdade.
 */
export const FOLGA_FUTURO_MS = 2_000;

/** Mesmo dia local (o log é "de hoje" pelo relógio do PC). */
function mesmoDia(a: number, b: number): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return da.getFullYear() === db.getFullYear() && da.getMonth() === db.getMonth() && da.getDate() === db.getDate();
}

/** O CSV de hoje mais novo da pasta (arquivo comum, não link, sem data no futuro), ou null. */
async function csvMaisNovo(pasta: string, agoraMs: number): Promise<{ caminho: string; modificadoMs: number; tamanho: number } | null> {
  let itens: fs.Dirent[];
  try {
    itens = await fs.promises.readdir(pasta, { withFileTypes: true });
  } catch {
    return null;
  }
  let melhor: { caminho: string; modificadoMs: number; tamanho: number } | null = null;
  for (const item of itens.slice(0, MAX_ENTRADAS_PASTA)) {
    if (!item.isFile() || !/\.csv$/i.test(item.name)) continue;
    const caminho = path.join(pasta, item.name);
    try {
      // stat (não lstat): no Windows ele abre o arquivo e traz a data da última escrita mesmo com o HWiNFO
      // ainda com o arquivo aberto.
      const info = await fs.promises.stat(caminho);
      if (!info.isFile() || !mesmoDia(info.mtimeMs, agoraMs) || info.mtimeMs > agoraMs + FOLGA_FUTURO_MS) continue;
      if (!melhor || info.mtimeMs > melhor.modificadoMs) melhor = { caminho, modificadoMs: info.mtimeMs, tamanho: info.size };
    } catch {
      // Sumiu no meio da listagem (ou sem permissão): fica de fora.
    }
  }
  return melhor;
}

/** Lê `tamanho` bytes a partir de `posicao` (menos, se o arquivo acabar antes). */
async function lerPedaco(arquivo: fs.promises.FileHandle, posicao: number, tamanho: number): Promise<Uint8Array> {
  const buffer = new Uint8Array(tamanho);
  const { bytesRead } = await arquivo.read(buffer, 0, tamanho, posicao);
  return buffer.subarray(0, bytesRead);
}

/** O cabeçalho e o fim do arquivo (o fim começa em `inicioDoFim`). */
export async function cabecaEFim(caminho: string): Promise<{ cabeca: Uint8Array; fim: Uint8Array; inicioDoFim: number }> {
  const arquivo = await fs.promises.open(caminho, 'r');
  try {
    const { size } = await arquivo.stat();
    const cabeca = await lerPedaco(arquivo, 0, Math.min(size, BYTES_CABECA_HWINFO));
    const inicioDoFim = Math.max(0, size - BYTES_FIM_HWINFO);
    const fim = await lerPedaco(arquivo, inicioDoFim, size - inicioDoFim);
    return { cabeca, fim, inicioDoFim };
  } finally {
    await arquivo.close();
  }
}

/**
 * O log do HWiNFO agora: o CSV de hoje mais novo da `pasta` (null = a pasta escolhida sumiu), se está
 * sendo gravado (mudou há menos de 15 s) e a última temperatura. Nunca lança: sem pasta, sem arquivo ou
 * arquivo ilegível, o log conta como não gravando (ou sem temperatura).
 */
export async function verLogHwinfo(pasta: string | null, agoraMs: number): Promise<LogVisto> {
  if (pasta === null) return LOG_SEM_ARQUIVO;
  const csv = await csvMaisNovo(pasta, agoraMs);
  if (!csv) return LOG_SEM_ARQUIVO;
  // Até `FOLGA_FUTURO_MS` no futuro (o `csvMaisNovo` não traz mais que isso): conta como agora.
  const idadeMs = Math.max(0, agoraMs - csv.modificadoMs);
  let leitura: LeituraDoFim | null;
  try {
    const { cabeca, fim, inicioDoFim } = await cabecaEFim(csv.caminho);
    leitura = ultimaLeituraHwinfo(cabeca, fim, inicioDoFim);
  } catch {
    // Preso por outro programa ou sumiu no meio: sem leitura desta vez.
    leitura = null;
  }
  return {
    // Um CSV que não é do HWiNFO (sem leitura) não conta como o log.
    gravando: leitura !== null && idadeMs < LOG_PARADO_MS,
    atualizadoHaS: Math.round(idadeMs / 1000),
    tempGpu: leitura?.tempGpu ?? null,
    hotspot: leitura?.hotspot ?? null,
    modificadoMs: csv.modificadoMs,
    tamanho: csv.tamanho,
    dataHora: leitura?.dataHora ?? null,
  };
}
