/**
 * Bateria Blender (v0.12.0): lê o JSON que o `benchmark-launcher-cli` imprime no stdout com `--json`
 * (um array indentado no fim) e confere se ele é da cena, da versão e do dispositivo esperados.
 * Funções puras; nada lança. Spec: `_spec/v0.12.0-blender.md`, seção 3.
 * v0.12.1 (o que a conferência do launcher de 2026-12-12 mostrou, seção do `_spec/spec.md`): as listas
 * do `blender list` e do `scenes … list` (o que já está baixado), a barra de progresso do stderr dos
 * downloads (lida aos pedaços) e as fases de uma cena ("Warming up" e "Benchmarking").
 */
import { CENAS_BLENDER, VERSAO_BLENDER, type CenaBlender, type CenaMedida, type TipoDispositivo } from './tipos';

/** Uma cena lida: a medida e os avisos, ou o erro em português (pra mostrar pra pessoa). */
export type LeituraCena = { ok: true; cena: CenaMedida; avisos: string[] } | { ok: false; erro: string };

export const ERRO_SEM_RESULTADO = 'A saída do Blender não tem o resultado.';
export const ERRO_VARIOS_DISPOSITIVOS = 'O teste usou mais de um dispositivo ao mesmo tempo: o resultado não vale.';
export const ERRO_SEM_DISPOSITIVO = 'O resultado não diz em que dispositivo rodou.';
export const ERRO_SEM_AMOSTRAS = 'O resultado não tem as amostras por minuto.';

/** Nome do dispositivo como o launcher imprime → sem " (Display)", sem espaços repetidos nem nas pontas. */
export function normalizarNomeDispositivo(nome: string): string {
  return nome
    .replace(/\s*\(Display\)\s*$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

type Objeto = Record<string, unknown>;

function ehObjeto(v: unknown): v is Objeto {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** `o.a.b…`, quando cada passo é um objeto; senão undefined. */
function campo(o: unknown, ...caminho: string[]): unknown {
  let atual: unknown = o;
  for (const chave of caminho) {
    if (!ehObjeto(atual)) return undefined;
    atual = atual[chave];
  }
  return atual;
}

/** Do primeiro `[` ao último `]` do stdout, parseado; null quando não há array legível. */
function arrayDoStdout(stdout: string): unknown[] | null {
  const ini = stdout.indexOf('[');
  const fim = stdout.lastIndexOf(']');
  if (ini < 0 || fim <= ini) return null;
  try {
    const dados: unknown = JSON.parse(stdout.slice(ini, fim + 1));
    return Array.isArray(dados) ? dados : null;
  } catch {
    return null;
  }
}

/**
 * O stdout do `benchmark <cena> … --json` → a cena medida. Confere, nesta ordem: o array, a cena, a
 * versão do Blender, o tipo de dispositivo, um dispositivo só e as amostras por minuto. Campos
 * desconhecidos são ignorados. Se a cena aparece mais de uma vez no array, vale a última (a spec não
 * define aviso pra isso). Passo 5: mais de 1 item → vários dispositivos; 0 itens, ou o item sem `name`
 * texto que sobre depois de `normalizarNomeDispositivo` → não diz o dispositivo.
 */
export function lerSaidaBlender(
  stdout: string,
  esperado: { cena: CenaBlender; tipoDispositivo: TipoDispositivo },
): LeituraCena {
  const lista = arrayDoStdout(stdout);
  if (!lista || lista.length === 0) return { ok: false, erro: ERRO_SEM_RESULTADO };

  const daCena = lista.filter((e) => campo(e, 'scene', 'label') === esperado.cena);
  const item = daCena[daCena.length - 1];
  if (item === undefined) return { ok: false, erro: `O resultado não é da cena ${esperado.cena}.` };

  const versao = campo(item, 'blender_version', 'label');
  if (versao !== VERSAO_BLENDER) {
    const x = typeof versao === 'string' && versao.trim() !== '' ? versao : '(sem versão)';
    return { ok: false, erro: `O teste rodou no Blender ${x}; a bateria usa o ${VERSAO_BLENDER}.` };
  }

  const tipo = campo(item, 'device_info', 'device_type');
  if (tipo !== esperado.tipoDispositivo) {
    const x = typeof tipo === 'string' && tipo.trim() !== '' ? tipo : '(sem tipo)';
    return { ok: false, erro: `O teste rodou em ${x}, e não em ${esperado.tipoDispositivo}.` };
  }

  const dispositivos = campo(item, 'device_info', 'compute_devices');
  const usados = Array.isArray(dispositivos) ? dispositivos : [];
  if (usados.length > 1) return { ok: false, erro: ERRO_VARIOS_DISPOSITIVOS };
  const nome = campo(usados[0], 'name');
  const dispositivo = typeof nome === 'string' ? normalizarNomeDispositivo(nome) : '';
  if (dispositivo === '') return { ok: false, erro: ERRO_SEM_DISPOSITIVO };

  const amostras = campo(item, 'stats', 'samples_per_minute');
  if (typeof amostras !== 'number' || !Number.isFinite(amostras) || amostras <= 0) {
    return { ok: false, erro: ERRO_SEM_AMOSTRAS };
  }

  const cena: CenaMedida = {
    cena: esperado.cena,
    amostrasPorMinuto: amostras,
    versaoBlender: versao,
    tipoDispositivo: esperado.tipoDispositivo,
    dispositivo,
  };
  const threads = campo(item, 'device_info', 'num_cpu_threads');
  if (typeof threads === 'number' && Number.isInteger(threads) && threads > 0) cena.threadsCpu = threads;
  const momento = campo(item, 'timestamp');
  if (typeof momento === 'string') cena.momento = momento;
  return { ok: true, cena, avisos: [] };
}

/* ------------------------------------------------------------------ */
/* v0.12.1: as listas do launcher (o que já está baixado)              */
/* ------------------------------------------------------------------ */

/** v0.12.1: um item do `blender list` ou do `scenes … list`: o nome e os bytes do download (0 = já baixado). */
export interface ItemDaLista {
  nome: string;
  bytes: number;
}

/** Bytes: inteiro seguro, não negativo. */
function ehBytes(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
}

/**
 * v0.12.1: a saída do `blender list` ou do `scenes --blender-version 4.5.0 list` → os itens. Uma linha
 * por item, `nome<TAB>bytes` (CRLF ou LF); 0 = já baixado. Linha sem TAB, com nome vazio ou com bytes
 * que não são um inteiro fica de fora.
 */
export function lerLista(stdout: string): ItemDaLista[] {
  const itens: ItemDaLista[] = [];
  for (const linha of stdout.split(/\r?\n/)) {
    const tab = linha.indexOf('\t');
    if (tab < 0) continue;
    const nome = linha.slice(0, tab).trim();
    const texto = linha.slice(tab + 1).trim();
    const bytes = /^\d+$/.test(texto) ? Number(texto) : Number.NaN;
    if (nome === '' || !ehBytes(bytes)) continue;
    itens.push({ nome, bytes });
  }
  return itens;
}

/** Os bytes de um item da lista (vale a última linha com o nome); undefined quando ele não está nela. */
function bytesNaLista(itens: readonly ItemDaLista[], nome: string): number | undefined {
  let bytes: number | undefined;
  for (const item of itens) if (item.nome === nome) bytes = item.bytes;
  return bytes;
}

/**
 * v0.12.1: os bytes que faltam baixar de cada cena da bateria, pelo `scenes --blender-version 4.5.0
 * list` (0 = a cena já está no PC); null quando a saída não tem as 3 cenas.
 */
export function bytesDasCenas(stdout: string): Record<CenaBlender, number> | null {
  const itens = lerLista(stdout);
  const bytes: Partial<Record<CenaBlender, number>> = {};
  for (const cena of CENAS_BLENDER) {
    const lido = bytesNaLista(itens, cena);
    if (lido === undefined) return null;
    bytes[cena] = lido;
  }
  return bytes as Record<CenaBlender, number>;
}

/** v0.12.1: o que falta baixar pelas listas do launcher: o Blender 4.5.0 e as cenas (alguma das 3). */
export interface FaltaNasListas {
  blender: boolean;
  cenas: boolean;
}

/**
 * v0.12.1: o que falta baixar, pelo `blender list` (o 4.5.0 sem o 0) e pelo `scenes … list` (alguma das
 * 3 cenas sem o 0). Um download que parou no meio (o Blender baixou e as cenas não) → só as cenas. null =
 * a saída não deu pra ler ou não tem um dos itens (a tela trata como "falta tudo").
 */
export function faltaPelasListas(listaBlender: string, listaCenas: string): FaltaNasListas | null {
  const blender = bytesNaLista(lerLista(listaBlender), VERSAO_BLENDER);
  const cenas = bytesDasCenas(listaCenas);
  if (blender === undefined || cenas === null) return null;
  return { blender: blender !== 0, cenas: CENAS_BLENDER.some((cena) => cenas[cena] !== 0) };
}

/**
 * v0.12.1: o Blender 4.5.0 e as 3 cenas já estão no PC? (`faltaPelasListas` sem nada faltando.) true =
 * tudo baixado; false = falta baixar alguma coisa; null = a saída não deu pra ler ou não tem um dos itens.
 */
export function prontoPelasListas(listaBlender: string, listaCenas: string): boolean | null {
  const falta = faltaPelasListas(listaBlender, listaCenas);
  return falta === null ? null : !falta.blender && !falta.cenas;
}

/* ------------------------------------------------------------------ */
/* v0.12.1: a barra de progresso do stderr dos downloads               */
/* ------------------------------------------------------------------ */

/** v0.12.1: uma barra do launcher que andou: o total dela (a chave) e o maior número já visto nela. */
export interface BarraLida {
  total: number;
  feitos: number;
}

/**
 * v0.12.1: o que já se leu do stderr de um download (`blender download` ou `scenes … download`). A barra
 * (`N / TOTAL [____] P% ? p/s`) é redesenhada sem quebra de linha, e um pedaço do pipe pode acabar no
 * meio dela: o fim do texto que ainda pode ser o começo de uma barra (ou de uma linha) fica no `resto`.
 */
export interface LeituraDownload {
  resto: string;
  /** Cada barra que andou (N maior que 0). */
  barras: readonly BarraLida[];
  /** O total da barra que andou por último. */
  ultima: number | null;
  /** Os itens que o launcher disse que já estavam no PC ("already available locally": "4.5.0", "monster"). */
  locais: readonly string[];
}

export const LEITURA_DOWNLOAD_VAZIA: LeituraDownload = { resto: '', barras: [], ultima: null, locais: [] };

/** Quanto do fim do texto guardar entre dois pedaços: uma barra ou uma linha partida cabe com folga. */
const MAX_RESTO_DOWNLOAD = 256;

/**
 * A barra (`N / TOTAL [`) ou a linha do item que já estava no PC ("Blender version already available
 * locally: 4.5.0", "Scene already available locally: monster"), essa só com a quebra de linha: a linha
 * partida no fim do pedaço fica pro próximo.
 */
const PADRAO_DOWNLOAD = /(\d+) +\/ +(\d+) +\[|already available locally:[ \t]*([^\r\n]*?)[ \t]*\r?\n/gi;

/**
 * v0.12.1: soma um pedaço do stderr de um download ao que já foi lido. A barra parada em 0 fica de fora
 * (é a de um item que já estava no PC, que o launcher desenha e não anda, ou um download que nem
 * começou); de cada barra que andou vale o maior número visto (um número partido entre dois pedaços
 * nunca faz a barra voltar).
 */
export function lerPedacoDownload(antes: LeituraDownload, pedaco: string): LeituraDownload {
  const texto = antes.resto + pedaco;
  const barras = new Map(antes.barras.map((b) => [b.total, b.feitos]));
  const locais = new Set(antes.locais);
  let ultima = antes.ultima;
  let lido = 0;
  for (const m of texto.matchAll(PADRAO_DOWNLOAD)) {
    lido = m.index + m[0].length;
    const [, n, t, item] = m;
    if (item !== undefined) {
      if (item !== '') locais.add(item);
      continue;
    }
    const feitos = Number(n);
    const total = Number(t);
    if (!ehBytes(feitos) || !ehBytes(total) || feitos === 0 || total === 0) continue;
    barras.set(total, Math.max(barras.get(total) ?? 0, feitos));
    ultima = total;
  }
  const sobra = texto.slice(lido);
  return {
    resto: sobra.length > MAX_RESTO_DOWNLOAD ? sobra.slice(-MAX_RESTO_DOWNLOAD) : sobra,
    barras: [...barras].map(([total, feitos]) => ({ total, feitos })),
    ultima,
    locais: [...locais],
  };
}

/**
 * v0.12.1: os bytes da etapa de download pelo que já se leu do stderr; null = o launcher ainda não disse
 * (a tela fica com a barra sem medida). `itens` = o que a etapa baixa (o "4.5.0" ou as 3 cenas): todos
 * "already available locally" → null (a barra que aparecer é a de um item que já estava no PC). Com os
 * bytes de cada item (`tamanhos`, do `scenes … list`; 0 = já no PC), a etapa inteira: as barras dos itens
 * que faltam (as terminadas e a da vez) sobre a soma deles. Sem os tamanhos, ou sem barra que case com um
 * item que falta, a barra mais recente.
 */
export function bytesDoDownload(
  leitura: LeituraDownload,
  itens: readonly string[],
  tamanhos?: Readonly<Record<string, number>> | null,
): { bytes: number; total: number } | null {
  const { barras, locais } = leitura;
  if (itens.every((item) => locais.includes(item))) return null;
  const atual = barras.find((b) => b.total === leitura.ultima);
  if (!atual) return null;
  const daBarra = { bytes: Math.min(atual.feitos, atual.total), total: atual.total };
  if (!tamanhos || !itens.every((item) => Object.hasOwn(tamanhos, item) && ehBytes(tamanhos[item]))) return daBarra;
  const faltam = itens.filter((item) => tamanhos[item] > 0 && !locais.includes(item)).map((item) => tamanhos[item]);
  const total = faltam.reduce((soma, bytes) => soma + bytes, 0);
  const casadas = barras.filter((b) => faltam.includes(b.total));
  if (total === 0 || casadas.length === 0) return daBarra;
  const bytes = casadas.reduce((soma, b) => soma + Math.min(b.feitos, b.total), 0);
  return { bytes: Math.min(bytes, total), total };
}

/* ------------------------------------------------------------------ */
/* v0.12.1: as fases de uma cena no stderr                             */
/* ------------------------------------------------------------------ */

/** v0.12.1: a fase de uma cena rodando: o aquecimento (uma amostra) ou o render medido. */
export type FaseCena = 'aquecendo' | 'renderizando';

/** v0.12.1: o que já se leu do stderr de uma cena: as fases vistas e o fim do texto (linha partida). */
export interface LeituraFases {
  resto: string;
  aquecendo: boolean;
  renderizando: boolean;
}

export const LEITURA_FASES_VAZIA: LeituraFases = { resto: '', aquecendo: false, renderizando: false };

/** Quanto do fim do texto guardar: "Benchmarking classroom" partido no meio cabe com folga. */
const MAX_RESTO_FASES = 64;

/**
 * "Warming up <cena>" e "Benchmarking <cena>", com o espaço depois do nome: o nome partido no fim do
 * pedaço fica pro próximo.
 */
const PADRAO_FASES = /\b(Warming up|Benchmarking) +(\S+)(?=\s)/gi;

/**
 * v0.12.1: soma um pedaço do stderr de uma cena ao que já foi lido. O launcher escreve "Warming up
 * <cena>" ao abrir o aquecimento e "Benchmarking <cena>" ao começar o render medido (a barra `N / 100`
 * vem depois); só contam as linhas da própria cena.
 */
export function lerPedacoFases(antes: LeituraFases, pedaco: string, cena: CenaBlender): LeituraFases {
  const texto = antes.resto + pedaco;
  let { aquecendo, renderizando } = antes;
  for (const [, fase, nome] of texto.matchAll(PADRAO_FASES)) {
    if (nome !== cena) continue;
    if (/^warming/i.test(fase)) aquecendo = true;
    else renderizando = true;
  }
  return { resto: texto.slice(-MAX_RESTO_FASES), aquecendo, renderizando };
}
