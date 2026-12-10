/**
 * Exportar o relatório (v0.10.0): as conferências dos canais `exportar:pdf` e `exportar:md`, sem
 * Electron (testáveis). O renderer só manda a rodada (PDF) ou o texto (.md); o caminho do arquivo
 * sai sempre do diálogo de salvar, no processo principal.
 */
import { ID_RELATORIO, MAX_BYTES_MD, type PedidoRelatorioPdf } from '../src/platform/ponte';

export type ExtensaoRelatorio = 'pdf' | 'md';

/** Margem do PDF: 14 mm, em polegadas (a unidade do `printToPDF`). */
export const MARGEM_PDF_POL = 14 / 25.4;

/** Quanto o processo principal espera o relatório ficar pronto na janela oculta. */
export const TEMPO_RELATORIO_MS = 20_000;

function ehObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * O pedido do PDF que veio do renderer: id de rodada curto (letras, dígitos e hífen) e a marca de
 * exemplo. Qualquer outro campo (um caminho, por exemplo) é ignorado; forma errada: null.
 */
export function conferirPedidoPdf(v: unknown): PedidoRelatorioPdf | null {
  if (!ehObjeto(v)) return null;
  const { rodadaId, exemplo } = v;
  if (typeof rodadaId !== 'string' || !ID_RELATORIO.test(rodadaId)) return null;
  if (typeof exemplo !== 'boolean') return null;
  return { rodadaId, exemplo };
}

/** O texto do .md: só texto, não vazio, até 256 kB em UTF-8. Senão null. */
export function conferirTextoMd(v: unknown): string | null {
  if (typeof v !== 'string' || v.trim() === '') return null;
  // Conta caractere a caractere só quando pode passar do teto (o UTF-8 usa até 3 bytes por unidade).
  if (v.length * 3 > MAX_BYTES_MD && Buffer.byteLength(v, 'utf8') > MAX_BYTES_MD) return null;
  return v;
}

/** "benchmaxxing-AAAA-MM-DD.pdf" (data local). */
export function nomeSugerido(extensao: ExtensaoRelatorio, agora: Date): string {
  const dois = (n: number) => String(n).padStart(2, '0');
  const data = `${agora.getFullYear()}-${dois(agora.getMonth() + 1)}-${dois(agora.getDate())}`;
  return `benchmaxxing-${data}.${extensao}`;
}

/** O caminho escolhido no diálogo, com a extensão certa no fim (sem trocar a que já está). */
export function comExtensao(caminho: string, extensao: ExtensaoRelatorio): string {
  return caminho.toLowerCase().endsWith(`.${extensao}`) ? caminho : `${caminho}.${extensao}`;
}

export interface DestinoRelatorio {
  caminho: string;
  /**
   * A extensão foi acrescentada depois do diálogo: o arquivo final não é o que o diálogo conferiu
   * (a pergunta de sobrescrever valeu para outro nome). Grava só se ele ainda não existe (`wx`).
   */
  novo: boolean;
}

/** O destino do arquivo a partir do caminho que o diálogo devolveu. */
export function destinoDoDialogo(caminho: string, extensao: ExtensaoRelatorio): DestinoRelatorio {
  const final = comExtensao(caminho, extensao);
  return { caminho: final, novo: final !== caminho };
}

/** A opção de gravação: sem sobrescrever quando o diálogo não conferiu o nome final. */
export function flagDeGravacao(destino: DestinoRelatorio): 'w' | 'wx' {
  return destino.novo ? 'wx' : 'w';
}

/** O texto de quando o nome final (com a extensão acrescentada) já existe. */
export const ERRO_JA_EXISTE = 'Já existe um arquivo com esse nome. Escolha outro.';

/**
 * O endereço do app em modo relatório: a página do app (sem busca nem âncora) com
 * `?relatorio=<id>` e, nos dados de exemplo, `&exemplo=1`.
 */
export function enderecoDoRelatorio(pagina: string, pedido: PedidoRelatorioPdf): string {
  const u = new URL(pagina);
  u.search = '';
  u.hash = '';
  u.searchParams.set('relatorio', pedido.rodadaId);
  if (pedido.exemplo) u.searchParams.set('exemplo', '1');
  return u.href;
}
