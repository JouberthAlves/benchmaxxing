/**
 * "O app procura sozinho" (v0.8.0, C dos tutoriais): acha os arquivos de hoje da bateria nos lugares
 * fixos (FurMark 2, Cyberpunk 2077) e na pasta do log escolhida na Preparar (HWiNFO e
 * CrystalDiskMark), e lê os bytes de um arquivo achado. A escolha (`escolherAchados`) e a conferência
 * de caminho são funções puras, testadas sem disco; o resto só lista pastas e lê arquivos. Sem
 * `import` de 'electron', pra rodar no Vitest.
 */
import fs from 'node:fs';
import path from 'node:path';
import { MAX_CAMINHO_PASTA } from '../src/domain/perfil';
import type { Perfil } from '../src/domain/tipos';
import type { ArquivoAchado, GrupoAchado } from '../src/platform/ponte';

/** Teto de um arquivo achado lido pelo `arquivos:ler`. */
export const MAX_BYTES_ACHADO = 100 * 1024 * 1024;
/** Sem a marca do início da bateria: os arquivos das últimas 12 h. */
export const JANELA_PADRAO_MS = 12 * 60 * 60 * 1000;
/** Marca de início mais velha que isso (rascunho esquecido aberto) vale como a janela padrão. */
export const JANELA_MAX_MS = 7 * 24 * 60 * 60 * 1000;
/** Uma pasta com mais entradas que isso não é lida inteira (a pasta do log não é a Documentos toda). */
export const MAX_ENTRADAS_PASTA = 5000;

/** Uma entrada de pasta, como o disco mostrou (`outro` = link, junção, dispositivo: nunca entra). */
export interface EntradaPasta {
  nome: string;
  caminho: string;
  modificadoMs: number;
  tamanho: number;
  tipo: 'arquivo' | 'pasta' | 'outro';
}

export interface ListagemPasta {
  pasta: string;
  /** A pasta pra mostrar ("Documentos\logs"). */
  legivel: string;
  entradas: EntradaPasta[];
}

/** A pasta `benchmarkResults` do Cyberpunk 2077 e o conteúdo de cada `benchmark_*` dela. */
export interface ListagemCyberpunk {
  pasta: string;
  legivel: string;
  benchmarks: { pasta: EntradaPasta; entradas: EntradaPasta[] }[];
}

export interface Listagens {
  /** A pasta do log do HWiNFO (e do texto do CrystalDiskMark). */
  log: ListagemPasta | null;
  /** As pastas de instalação do FurMark 2 que existem. */
  furmark: ListagemPasta[];
  cyberpunk: ListagemCyberpunk | null;
}

/** Os lugares onde procurar (o processo principal monta com as pastas do sistema). */
export interface LocaisProcura {
  /** null: a pasta do log escolhida sumiu (nada de HWiNFO nem de CrystalDiskMark, sem cair na padrão). */
  log: string | null;
  furmark: readonly string[];
  cyberpunk: string;
  /** A pasta Documentos (pra mostrar "Documentos\..." no lugar do caminho inteiro). */
  documentos: string;
}

const PADRAO_HWINFO = /\.csv$/i;
const PADRAO_CDM = /^CrystalDiskMark_.*\.txt$/i;
const PADRAO_FURMARK = /^_scores\.csv$/i;
const PADRAO_BENCHMARK = /^benchmark_/i;
const PADRAO_SUMMARY = /^summary\.json$/i;
const PADRAO_FRAMES = /^frames\.csv$/i;

/**
 * Desde quando procurar: a marca de início da bateria (ISO) se for válida, do passado e de no máximo
 * 7 dias atrás; senão, as últimas 12 h.
 */
export function desdeDoPedido(desde: unknown, agoraMs: number): number {
  const padrao = agoraMs - JANELA_PADRAO_MS;
  if (typeof desde !== 'string' || desde.length > 40) return padrao;
  const ms = Date.parse(desde);
  if (!Number.isFinite(ms) || ms > agoraMs || ms < agoraMs - JANELA_MAX_MS) return padrao;
  return ms;
}

/**
 * Arquivos comuns cujo nome casa com o padrão, modificados desde `desdeMs`, do mais novo pro mais velho.
 * O tamanho não entra aqui: o mais recente grande demais não pode trocar de lugar com um mais velho.
 */
export function filtrarArquivos(entradas: readonly EntradaPasta[], padrao: RegExp, desdeMs: number): EntradaPasta[] {
  return entradas
    .filter((e) => e.tipo === 'arquivo' && padrao.test(e.nome) && e.modificadoMs >= desdeMs)
    .sort((a, b) => b.modificadoMs - a.modificadoMs);
}

/** O arquivo cabe no `arquivos:ler`? (Senão fica de fora do cartão: soltar à mão vai até 200 MB.) */
function cabeNaLeitura(e: EntradaPasta): boolean {
  return e.tamanho <= MAX_BYTES_ACHADO;
}

function achado(e: EntradaPasta): ArquivoAchado {
  return { caminho: e.caminho, nome: e.nome, modificadoEm: new Date(e.modificadoMs).toISOString(), tamanho: e.tamanho };
}

/**
 * O que entra no cartão "Achei N arquivos de hoje", um grupo por teste: o CSV mais recente da pasta
 * do log (HWiNFO), o `CrystalDiskMark_*.txt` mais recente dela, o `_scores.csv` mais recente das
 * pastas do FurMark 2 e a pasta `benchmark_*` mais recente do Cyberpunk 2077 que tem `summary.json`
 * (com o `frames.csv`, se tiver; pasta vazia fica de fora). Tudo modificado desde `desdeMs`.
 */
export function escolherAchados(l: Listagens, desdeMs: number): GrupoAchado[] {
  const grupos: GrupoAchado[] = [];
  if (l.log) {
    const hwinfo = filtrarArquivos(l.log.entradas, PADRAO_HWINFO, desdeMs)[0];
    if (hwinfo && cabeNaLeitura(hwinfo)) grupos.push({ teste: 'hwinfo', pasta: l.log.legivel, arquivos: [achado(hwinfo)] });
  }
  const furmark = l.furmark
    .flatMap((p) => filtrarArquivos(p.entradas, PADRAO_FURMARK, desdeMs).map((e) => ({ e, legivel: p.legivel })))
    .sort((a, b) => b.e.modificadoMs - a.e.modificadoMs)[0];
  if (furmark && cabeNaLeitura(furmark.e)) grupos.push({ teste: 'furmark2', pasta: furmark.legivel, arquivos: [achado(furmark.e)] });
  if (l.log) {
    const cdm = filtrarArquivos(l.log.entradas, PADRAO_CDM, desdeMs)[0];
    if (cdm && cabeNaLeitura(cdm)) grupos.push({ teste: 'crystaldiskmark', pasta: l.log.legivel, arquivos: [achado(cdm)] });
  }
  if (l.cyberpunk) {
    let melhor: { summary: EntradaPasta; frames?: EntradaPasta } | null = null;
    for (const b of l.cyberpunk.benchmarks) {
      if (b.pasta.tipo !== 'pasta' || !PADRAO_BENCHMARK.test(b.pasta.nome)) continue;
      const summary = filtrarArquivos(b.entradas, PADRAO_SUMMARY, desdeMs)[0];
      if (!summary) continue;
      if (melhor && melhor.summary.modificadoMs >= summary.modificadoMs) continue;
      const frames = filtrarArquivos(b.entradas, PADRAO_FRAMES, -Infinity)[0];
      melhor = frames ? { summary, frames } : { summary };
    }
    if (melhor && cabeNaLeitura(melhor.summary) && (!melhor.frames || cabeNaLeitura(melhor.frames))) {
      grupos.push({
        teste: 'cyberpunk',
        pasta: l.cyberpunk.legivel,
        arquivos: melhor.frames ? [achado(melhor.summary), achado(melhor.frames)] : [achado(melhor.summary)],
      });
    }
  }
  return grupos;
}

/** O caminho como chave de comparação: resolvido e, no Windows, sem diferença de maiúscula. */
export function chaveDoCaminho(caminho: string): string {
  const resolvido = path.resolve(caminho);
  return process.platform === 'win32' ? resolvido.toLowerCase() : resolvido;
}

/** `caminho` fica dentro de `pasta` (sem `..` pra fora, sem ser a própria pasta)? */
export function caminhoDentro(caminho: string, pasta: string): boolean {
  const rel = path.relative(chaveDoCaminho(pasta), chaveDoCaminho(caminho));
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel);
}

/**
 * Forma de um caminho que chega do renderer: texto, absoluto, sem caractere nulo, sem caminho de rede
 * (`\\host\share`) ou de dispositivo (`\\?\`), até 1024 caracteres. Não toca no disco.
 */
export function formaDeCaminho(caminho: unknown): caminho is string {
  return (
    typeof caminho === 'string' &&
    caminho !== '' &&
    caminho.length <= MAX_CAMINHO_PASTA &&
    !caminho.includes('\0') &&
    path.isAbsolute(caminho) &&
    !/^[\\/]{2}/.test(caminho)
  );
}

/**
 * O caminho do `arquivos:ler`: só um que a procura devolveu nesta abertura do app (`permitidos`, por
 * `chaveDoCaminho`) e que fica dentro de uma das pastas em que ela procurou. Devolve o caminho
 * resolvido, ou null (recusa).
 */
export function conferirCaminhoAchado(
  caminho: unknown,
  permitidos: ReadonlySet<string>,
  pastas: Iterable<string>,
): string | null {
  if (!formaDeCaminho(caminho)) return null;
  if (!permitidos.has(chaveDoCaminho(caminho))) return null;
  for (const pasta of pastas) if (caminhoDentro(caminho, pasta)) return path.resolve(caminho);
  return null;
}

/** "Documentos\logs" quando a pasta fica dentro de Documentos; senão, o caminho inteiro. */
export function pastaLegivel(pasta: string, documentos: string): string {
  const resolvida = path.resolve(pasta);
  if (chaveDoCaminho(resolvida) === chaveDoCaminho(documentos)) return 'Documentos';
  if (!caminhoDentro(resolvida, documentos)) return resolvida;
  return path.join('Documentos', path.relative(path.resolve(documentos), resolvida));
}

/**
 * A pasta do log que o renderer mandou, já com as conferências do processo principal (`conhecida`:
 * veio do diálogo ou é a salva no perfil; `existe`: é uma pasta local de verdade):
 * - nenhuma, de forma errada ou desconhecida: a padrão (`Documentos\logs`);
 * - conhecida e existe: ela, resolvida;
 * - conhecida, mas sumiu (apagada, movida, disco removido): null. Quem chama avisa ou procura nada,
 *   em vez de cair em silêncio na padrão.
 */
export function resolverPastaLog(
  dado: unknown,
  conhecida: (pasta: string) => boolean,
  existe: (pasta: string) => boolean,
  padrao: string,
): { pasta: string; tipo: 'escolhida' | 'padrao' } | { pasta: null; tipo: 'sumiu' } {
  if (!formaDeCaminho(dado) || !conhecida(dado)) return { pasta: padrao, tipo: 'padrao' };
  if (!existe(dado)) return { pasta: null, tipo: 'sumiu' };
  return { pasta: path.resolve(dado), tipo: 'escolhida' };
}

/**
 * Ao salvar o perfil: a pasta do log nova só vale se for conhecida (veio do diálogo, ou é a que já
 * estava salva). Outra, que o renderer inventou, volta pra `anterior` (a salva antes).
 */
export function comPastaLogConferida(
  perfil: Perfil,
  anterior: string | undefined,
  conhecida: (pasta: string) => boolean,
): Perfil {
  const nova = perfil.preparacao?.pastaLogHwinfo;
  if (!perfil.preparacao || nova === undefined || (formaDeCaminho(nova) && conhecida(nova))) return perfil;
  const { feitos, concluida } = perfil.preparacao;
  return { ...perfil, preparacao: { feitos, concluida, ...(anterior === undefined ? {} : { pastaLogHwinfo: anterior }) } };
}

/**
 * Todo item marcado `achado` de uma lista de arquivos da rodada é um caminho que a procura devolveu
 * (os outros vieram do `webUtils`). O que não é lista passa (outra conferência recusa a forma).
 */
export function achadosConferidos(dado: unknown, permitidos: ReadonlySet<string>, pastas: Iterable<string>): boolean {
  if (!Array.isArray(dado)) return true;
  const lista = [...pastas];
  return dado.every((item: unknown) => {
    if (typeof item !== 'object' || item === null || (item as { achado?: unknown }).achado !== true) return true;
    return conferirCaminhoAchado((item as { caminho?: unknown }).caminho, permitidos, lista) !== null;
  });
}

/* ------------------------------------------------------------------ */
/* Disco                                                               */
/* ------------------------------------------------------------------ */

/** A pasta existe e é uma pasta de verdade (não link nem junção)? */
export function ehPastaDeVerdade(pasta: string): boolean {
  try {
    const info = fs.lstatSync(pasta);
    return info.isDirectory() && !info.isSymbolicLink();
  } catch {
    return false;
  }
}

async function entradasDe(pasta: string): Promise<EntradaPasta[] | null> {
  let itens: fs.Dirent[];
  try {
    itens = await fs.promises.readdir(pasta, { withFileTypes: true });
  } catch {
    return null;
  }
  const saida: EntradaPasta[] = [];
  for (const item of itens.slice(0, MAX_ENTRADAS_PASTA)) {
    const caminho = path.join(pasta, item.name);
    const tipo: EntradaPasta['tipo'] = item.isFile() ? 'arquivo' : item.isDirectory() ? 'pasta' : 'outro';
    if (tipo === 'outro') continue;
    try {
      const info = await fs.promises.lstat(caminho);
      saida.push({ nome: item.name, caminho, modificadoMs: info.mtimeMs, tamanho: info.size, tipo });
    } catch {
      // Sumiu no meio da listagem (ou sem permissão): fica de fora.
    }
  }
  return saida;
}

async function listar(pasta: string, documentos: string): Promise<ListagemPasta | null> {
  if (!ehPastaDeVerdade(pasta)) return null;
  const entradas = await entradasDe(pasta);
  return entradas ? { pasta, legivel: pastaLegivel(pasta, documentos), entradas } : null;
}

/** Lista os lugares e escolhe os arquivos de hoje (só caminho, nome, data e tamanho). */
export async function procurarAchados(locais: LocaisProcura, desdeMs: number): Promise<GrupoAchado[]> {
  const log = locais.log === null ? null : await listar(locais.log, locais.documentos);
  const furmark: ListagemPasta[] = [];
  for (const pasta of locais.furmark) {
    const l = await listar(pasta, locais.documentos);
    if (l) furmark.push(l);
  }
  let cyberpunk: ListagemCyberpunk | null = null;
  const raiz = await listar(locais.cyberpunk, locais.documentos);
  if (raiz) {
    // Só as pastas `benchmark_*` modificadas desde o início (a pasta muda quando o arquivo é criado).
    const pastas = raiz.entradas.filter(
      (e) => e.tipo === 'pasta' && PADRAO_BENCHMARK.test(e.nome) && e.modificadoMs >= desdeMs,
    );
    const benchmarks: ListagemCyberpunk['benchmarks'] = [];
    for (const p of pastas) {
      const entradas = await entradasDe(p.caminho);
      if (entradas) benchmarks.push({ pasta: p, entradas });
    }
    cyberpunk = { pasta: raiz.pasta, legivel: raiz.legivel, benchmarks };
  }
  return escolherAchados({ log, furmark, cyberpunk }, desdeMs);
}

/** Lê um arquivo achado (quem chama já conferiu o caminho): arquivo comum, até 100 MB. */
export async function lerAchado(caminho: string): Promise<Uint8Array> {
  const info = await fs.promises.lstat(caminho);
  if (!info.isFile() || info.size > MAX_BYTES_ACHADO) throw new Error('arquivo inválido');
  return new Uint8Array(await fs.promises.readFile(caminho));
}
