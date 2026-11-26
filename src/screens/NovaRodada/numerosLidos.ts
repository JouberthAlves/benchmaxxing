/**
 * Contas leves da importação na Nova rodada (v0.8.0), separadas dos leitores (`importar.ts`, que
 * carrega sob demanda): o tamanho máximo, "Editar números" e o início da rodada.
 */
import { MAX_BYTES_ORIGINAL } from '../../domain/rodada';

/**
 * Arquivo maior que isto não é lido (um log do HWiNFO de uma bateria fica em poucos MB). Conferido
 * pelo tamanho do arquivo, antes de ler os bytes pra memória.
 */
export const MAX_BYTES_LEITURA = 200 * 1024 * 1024;

/** Mensagem do arquivo grande demais (o que passa do teto da cópia também não vai pra pasta da rodada). */
export function erroGrandeDemais(tamanho: number): string {
  return tamanho > MAX_BYTES_ORIGINAL
    ? 'O arquivo é grande demais pra ler (mais de 200 MB) e pra guardar com a rodada (mais de 500 MB). Confira se é o arquivo certo.'
    : 'O arquivo é grande demais pra ler (mais de 200 MB). Confira se é o arquivo certo.';
}

/** O original cabe na pasta da rodada (o processo principal recusa a lista inteira se um passar)? */
export function cabeNaPasta(arquivo: { size: number }): boolean {
  return arquivo.size <= MAX_BYTES_ORIGINAL;
}

/** Número lido → texto do campo ("79.9" → "79,9"), pra "Editar números". */
export function numeroComoTexto(n: number): string {
  return String(n).replace('.', ',');
}

/** Os valores do formulário de "Editar números": o corrigido à mão, senão o lido do arquivo. */
export function valoresParaEditar(
  chaves: readonly string[],
  importados: Record<string, number> | undefined,
  corrigidos: Record<string, string> | undefined,
): Record<string, string> {
  const saida: Record<string, string> = {};
  for (const chave of chaves) {
    const corrigido = corrigidos?.[chave];
    const lido = importados?.[chave];
    if (corrigido !== undefined) saida[chave] = corrigido;
    else if (lido !== undefined) saida[chave] = numeroComoTexto(lido);
  }
  return saida;
}

/**
 * Só o que mudou em relação ao lido do arquivo (o resto continua vindo do arquivo). Campo vazio que
 * não veio do arquivo não é correção. Sem nenhuma mudança: undefined (o item continua "importado",
 * sem "editado").
 */
export function correcoes(
  editados: Record<string, string>,
  importados: Record<string, number> | undefined,
): Record<string, string> | undefined {
  const saida: Record<string, string> = {};
  for (const [chave, texto] of Object.entries(editados)) {
    const lido = importados?.[chave];
    if (lido === undefined && texto.trim() === '') continue;
    if (lido === undefined || numeroComoTexto(lido) !== texto.trim()) saida[chave] = texto;
  }
  return Object.keys(saida).length > 0 ? saida : undefined;
}

/** Início da rodada pra conferir o FurMark: o mais cedo entre o começo do rascunho e o início do log do HWiNFO. */
export function inicioDaRodada(rascunho: string | undefined, inicioLog: string | undefined): Date | undefined {
  const datas: Date[] = [];
  if (rascunho) {
    const d = new Date(rascunho);
    if (!Number.isNaN(d.getTime())) datas.push(d);
  }
  if (inicioLog) {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec(inicioLog);
    if (m) {
      const [ano, mes, dia, h, min, s] = m.slice(1).map(Number) as [number, number, number, number, number, number];
      datas.push(new Date(ano, mes - 1, dia, h, min, s));
    }
  }
  if (datas.length === 0) return undefined;
  return new Date(Math.min(...datas.map((d) => d.getTime())));
}
