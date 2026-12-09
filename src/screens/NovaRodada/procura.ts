/**
 * Contas da procura dos arquivos de hoje no passo 2 (v0.8.0, C dos tutoriais), sem tela e sem disco:
 * desde quando procurar, o teto do arquivo achado, o "Como pegar" que abre sozinho e a frase da
 * região viva do passo.
 */

/** Sem a marca do início, a procura olha as últimas 12 h (a mesma janela do processo principal). */
export const JANELA_PROCURA_MS = 12 * 60 * 60 * 1000;

/** O teto do `arquivos:ler` (o processo principal recusa acima disso; solto à mão vai até 200 MB). */
export const MAX_BYTES_ACHADO = 100 * 1024 * 1024;

function msDe(iso: string | undefined): number | null {
  if (!iso) return null;
  const ms = new Date(iso).getTime();
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Desde quando procurar: a marca do início da bateria, senão as últimas 12 h; nunca antes da última
 * rodada salva (os arquivos dela, de poucas horas atrás, não voltam como "de hoje" na rodada nova:
 * o caso "antes × depois" no mesmo dia). Data salva no futuro (relógio mexido) não conta.
 */
export function desdeDaProcura(inicioMarcado: string | undefined, datasSalvas: readonly string[], agoraMs: number): string {
  let desde = msDe(inicioMarcado) ?? agoraMs - JANELA_PROCURA_MS;
  for (const iso of datasSalvas) {
    const ms = msDe(iso);
    if (ms !== null && ms <= agoraMs && ms > desde) desde = ms;
  }
  return new Date(desde).toISOString();
}

/** Algum arquivo do grupo passa do teto do `arquivos:ler`? */
export function achadoGrandeDemais(arquivos: readonly { tamanho: number }[]): boolean {
  return arquivos.some((a) => a.tamanho > MAX_BYTES_ACHADO);
}

export const ERRO_ACHADO_GRANDE =
  'O arquivo achado passa de 100 MB e não dá pra ler pela procura. Solte o arquivo à mão (vai até 200 MB).';
export const ERRO_ACHADO_SUMIU = 'Não deu pra ler o arquivo achado (sumiu ou mudou). Solte o arquivo à mão.';

/**
 * Depois da procura (cartão respondido, ou nada achado), o "Como pegar o arquivo" pode abrir sozinho.
 * Antes disso fica fechado. v0.9.1: só vale pro Cyberpunk 2077 pendente (passo 3, quem chama confere
 * o pendente); na bateria abre só o teste da vez (`testeDaVez`, em vez.ts).
 */
export function comoPegarAbreSozinho(e: {
  procuraFeita: boolean;
  usando: boolean;
  respondeu: boolean;
  visiveis: number;
}): boolean {
  return e.procuraFeita && !e.usando && (e.respondeu || e.visiveis === 0);
}

/** O resultado do cartão: os testes cujos arquivos foram usados e os que não deu pra ler ("Escolher à mão": vazio). */
export interface ResultadoUso {
  lidos: string[];
  falhas: string[];
}

function lista(nomes: readonly string[]): string {
  return nomes.length <= 1 ? (nomes[0] ?? '') : `${nomes.slice(0, -1).join(', ')} e ${nomes[nomes.length - 1]}`;
}

/** A frase da região viva do passo 2 (o leitor de tela ouve o resultado da procura e do cartão). */
export function mensagemDaProcura(e: {
  procurando: boolean;
  procuraFeita: boolean;
  visiveis: number;
  uso: ResultadoUso | null;
}): string {
  if (e.procurando) return 'Procurando os arquivos de hoje…';
  if (e.visiveis > 0) {
    return `Achei ${e.visiveis} ${e.visiveis === 1 ? 'arquivo' : 'arquivos'} de hoje: confira o cartão acima.`;
  }
  if (e.uso) {
    const partes: string[] = [];
    if (e.uso.lidos.length > 0) partes.push(`Usei os arquivos de ${lista(e.uso.lidos)}: confira cada item abaixo.`);
    if (e.uso.falhas.length > 0) partes.push(`Não deu pra ler o de ${lista(e.uso.falhas)}: solte à mão no item.`);
    return partes.length > 0 ? partes.join(' ') : 'Cartão fechado: solte cada arquivo no item dele.';
  }
  if (e.procuraFeita) return 'Nenhum arquivo novo de hoje encontrado: solte cada arquivo no item dele.';
  return 'O app procura os arquivos de hoje sozinho ao abrir este passo.';
}
