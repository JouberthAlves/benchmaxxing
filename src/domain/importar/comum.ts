/**
 * Peças comuns dos leitores de arquivo (v0.8.0): o formato da resposta, a decodificação dos bytes e
 * o CSV. Funções puras, sem DOM e sem Node: o navegador e o desktop leem igual (os bytes vêm do
 * `File.arrayBuffer()`).
 */

/** Leitura que deu certo: os números (chaves estáveis), os detalhes do formato e os avisos pra tela. */
export interface LeituraOk<D> {
  ok: true;
  valores: Record<string, number>;
  detalhes: D;
  /** Em português simples, pra mostrar embaixo do item. */
  avisos: string[];
}

/** Leitura que não deu: `erro` em português simples, pra mostrar no item. */
export interface LeituraErro {
  ok: false;
  erro: string;
}

export type Leitura<D> = LeituraOk<D> | LeituraErro;

export function falha(erro: string): LeituraErro {
  return { ok: false, erro };
}

const ERRO_VAZIO = 'O arquivo está vazio.';

/** O BOM (U+FEFF) no começo do texto, se houver, sai. */
export function semBom(texto: string): string {
  return texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto;
}

/** O texto do arquivo, ou o erro de arquivo vazio. */
export type Texto = { ok: true; texto: string } | LeituraErro;

/**
 * Bytes → texto. BOM UTF-8 (`EF BB BF`) → UTF-8; BOM UTF-16 (`FF FE` ou `FE FF`) → UTF-16; sem BOM,
 * tenta UTF-8 e, se tiver byte inválido, windows-1252 (o que o Windows grava em pt-BR). Um caractere
 * cortado no fim (arquivo UTF-8 que terminou no meio do "ã") não conta como inválido: o caractere sai
 * e o resto continua UTF-8 (a linha cortada o leitor já descarta). O BOM nunca fica no texto.
 */
export function decodificar(bytes: Uint8Array): Texto {
  if (bytes.length === 0) return falha(ERRO_VAZIO);
  let texto: string;
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    texto = new TextDecoder('utf-8').decode(bytes);
  } else if (bytes[0] === 0xff && bytes[1] === 0xfe) {
    texto = new TextDecoder('utf-16le').decode(bytes);
  } else if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    texto = new TextDecoder('utf-16be').decode(bytes);
  } else {
    try {
      // `stream: true` guarda (sem lançar) a sequência incompleta do fim; só byte inválido lança.
      texto = new TextDecoder('utf-8', { fatal: true }).decode(bytes, { stream: true });
    } catch {
      texto = new TextDecoder('windows-1252').decode(bytes);
    }
  }
  // O TextDecoder já tira o BOM; este é pro caso de um BOM repetido.
  texto = semBom(texto);
  if (texto.trim() === '') return falha(ERRO_VAZIO);
  return { ok: true, texto };
}

/** Linhas do texto (CRLF, LF ou CR), sem as vazias. */
export function linhasDe(texto: string): string[] {
  return texto.split(/\r\n|\n|\r/).filter((l) => l.trim() !== '');
}

/**
 * Uma linha de CSV em campos: separador dado, aspas duplas em volta do campo (`""` dentro vira `"`),
 * espaço nas pontas tirado.
 */
export function dividirCsv(linha: string, separador: string): string[] {
  const campos: string[] = [];
  let atual = '';
  let entreAspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (entreAspas) {
      if (c === '"' && linha[i + 1] === '"') {
        atual += '"';
        i++;
      } else if (c === '"') {
        entreAspas = false;
      } else {
        atual += c;
      }
    } else if (c === '"') {
      entreAspas = true;
    } else if (c === separador) {
      campos.push(atual.trim());
      atual = '';
    } else {
      atual += c;
    }
  }
  campos.push(atual.trim());
  return campos;
}

/** Vírgula ou ponto e vírgula: o que mais aparece fora das aspas na linha (empate = vírgula). */
export function separadorDe(linha: string): ',' | ';' {
  let virgulas = 0;
  let pontoVirgulas = 0;
  let entreAspas = false;
  for (const c of linha) {
    if (c === '"') entreAspas = !entreAspas;
    else if (!entreAspas && c === ',') virgulas++;
    else if (!entreAspas && c === ';') pontoVirgulas++;
  }
  return pontoVirgulas > virgulas ? ';' : ',';
}

/** Número de um campo, com o decimal dado ("79.5" ou "79,5"); vazio ou texto → null. */
export function numeroDe(texto: string | undefined, decimal: '.' | ','): number | null {
  if (texto === undefined) return null;
  const t = texto.trim();
  if (t === '') return null;
  const normal = decimal === ',' ? t.replace(',', '.') : t;
  if (!/^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/.test(normal)) return null;
  const n = Number(normal);
  return Number.isFinite(n) ? n : null;
}

/** Arredonda pra `casas` decimais (os números lidos não precisam de mais que isso). */
export function arredondar(n: number, casas: number): number {
  const f = 10 ** casas;
  return Math.round(n * f) / f;
}

function dois(n: number): string {
  return String(n).padStart(2, '0');
}

/** Data e hora sem fuso (como os programas gravam) → "AAAA-MM-DDTHH:MM:SS". */
export function isoSemFuso(ano: number, mes: number, dia: number, h: number, min: number, s: number): string {
  return `${ano}-${dois(mes)}-${dois(dia)}T${dois(h)}:${dois(min)}:${dois(s)}`;
}

export { dataHoraLegivel, dataLocal } from './avisoFurmark';
