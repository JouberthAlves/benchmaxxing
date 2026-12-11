/**
 * Dados do FPS estimado por jogo (v0.11.0): o `src/data/fps/fps.json`, gerado da pesquisa por
 * `npm run fps` (scripts/gerar-fps.mjs), tipado e conferido na carga (como o base.ts). Só os dados:
 * a conta fica em fps.ts. As placas são os ids da base (`PecaBaseGpu.id`); as resoluções, as do app.
 */
import dados from '../data/fps/fps.json';
import { ehFonteDeFps } from './fontesFps';
import { RESOLUCOES_JOGO } from './jogos';
import { ehNumero, ehObjeto } from './perfil';
import type { Resolucao } from './tipos';

/* ------------------------------------------------------------------ */
/* Tipos                                                               */
/* ------------------------------------------------------------------ */

/** De onde veio o índice: a tabela da Tom's ou o ajuste interno feito com a própria pesquisa. */
export type OrigemIndice = 'toms' | 'interno';

/** Força da placa numa resolução: FPS médio relativo, na escala da Tom's (média geométrica de 11 jogos). */
export interface IndicePlaca {
  valor: number;
  origem: OrigemIndice;
  /**
   * O valor da Tom's quando ele ficou longe do índice interno e foi trocado por ele: a mais de 35%; em
   * 4K (v0.11.0), também quando o interno fica mais de 15% acima dele.
   */
  toms?: number;
}

/** Um jogo da pesquisa, com o id do app (`idDoJogo`) e o preset da tabela. */
export interface JogoDadosFps {
  id: string;
  nome: string;
  preset: string;
  /** Aviso sobre os dados do jogo (Fortnite, Cyberpunk, Warzone, CS2). */
  ressalva?: string;
}

/** Uma linha da tabela de fontes: o artigo e o preset que ele usou (o fps fica em cada número). */
export interface FonteDaPesquisa {
  /** Nome do site como a pesquisa escreveu ("ComputerBase", "TechSpot (Hardware Unboxed)"). */
  site: string;
  url: string;
  /** AAAA-MM-DD (algumas só AAAA-MM). */
  data: string;
  /** O preset que a fonte usou, como ela escreveu. */
  preset: string;
  /** A fonte usou um preset diferente do pedido. */
  presetDiferente: boolean;
}

/** Um número de uma fonte: a linha da tabela `fontes` e o fps. */
export interface FpsDaFonte {
  fonte: number;
  fps: number;
}

/** O número publicado de uma placa num jogo e resolução: a mediana das fontes. */
export interface PublicadoFps {
  fps: number;
  /** Quantas fontes (números) entraram. */
  fontes: number;
  /** Quantos sites diferentes (pelo endereço). */
  sites: number;
  /** Alguma fonte usou um preset diferente do pedido. */
  presetDiferente: boolean;
  lista: FpsDaFonte[];
}

/** Uma bancada (artigo) que vale como âncora de um jogo numa resolução. */
export interface BancadaFps {
  url: string;
  site: string;
  data: string;
  /** Placas da bancada com índice (o peso dela na mediana ponderada). */
  placas: number;
  /** exp(mediana(ln fps − ln índice)) nas placas dela: quanto o jogo rende por ponto de índice. */
  peso: number;
}

/** Validação por resolução: cada número publicado estimado sem ele. Erros como fração (0,1 = 10%). */
export interface ValidacaoFps {
  casos: number;
  erroMediano: number;
  p80: number;
  /** Fração dos casos com o número publicado dentro da faixa (÷ 1,22 a × 1,22). */
  dentro: number;
}

export interface DadosFps {
  /** Data da pesquisa (AAAA-MM-DD). */
  versao: string;
  /** A placa de referência do painel (id da base). */
  referencia: string;
  jogos: JogoDadosFps[];
  /** Resolução → placa (id da base) → índice. */
  indice: Record<Resolucao, Record<string, IndicePlaca>>;
  /** Teto do processador: jogo → resolução → o maior FPS publicado (só CS2 e PUBG, 1080p e 1440p). */
  teto: Record<string, Partial<Record<Resolucao, number>>>;
  validacao: Record<Resolucao, ValidacaoFps>;
  /** Jogo → resolução → bancadas válidas. */
  bancadas: Record<string, Partial<Record<Resolucao, BancadaFps[]>>>;
  fontes: FonteDaPesquisa[];
  /** Jogo → resolução → placa (id da base) → número publicado. */
  publicado: Record<string, Partial<Record<Resolucao, Record<string, PublicadoFps>>>>;
}

/* ------------------------------------------------------------------ */
/* Conferência na carga                                                */
/* ------------------------------------------------------------------ */

const ORIGENS: readonly string[] = ['toms', 'interno'];

function ehTexto(v: unknown): v is string {
  return typeof v === 'string' && v !== '';
}

function ehPositivo(v: unknown): v is number {
  return ehNumero(v) && v > 0;
}

function ehContagem(v: unknown): v is number {
  return ehNumero(v) && Number.isInteger(v) && v >= 0;
}

function ehFracao(v: unknown): v is number {
  return ehNumero(v) && v >= 0;
}

/** Objeto cujas chaves são resoluções do app (todas, ou só algumas com `parcial`) e cujos valores passam. */
function porResolucao(v: unknown, conferir: (x: unknown) => boolean, parcial: boolean): boolean {
  if (!ehObjeto(v)) return false;
  const chaves = Object.keys(v);
  if (!chaves.every((k) => (RESOLUCOES_JOGO as readonly string[]).includes(k))) return false;
  if (!parcial && chaves.length !== RESOLUCOES_JOGO.length) return false;
  return Object.values(v).every(conferir);
}

/** Objeto de jogos conhecidos cujos valores passam. */
function porJogo(v: unknown, jogos: ReadonlySet<string>, conferir: (x: unknown) => boolean): boolean {
  return ehObjeto(v) && Object.entries(v).every(([k, x]) => jogos.has(k) && conferir(x));
}

/** Objeto placa → valor (chaves de texto) cujos valores passam. */
function porPlaca(v: unknown, conferir: (x: unknown) => boolean): boolean {
  return ehObjeto(v) && Object.entries(v).every(([k, x]) => k !== '' && conferir(x));
}

function ehJogo(v: unknown): v is JogoDadosFps {
  return (
    ehObjeto(v) &&
    ehTexto(v.id) &&
    ehTexto(v.nome) &&
    ehTexto(v.preset) &&
    (v.ressalva === undefined || ehTexto(v.ressalva))
  );
}

function ehIndice(v: unknown): v is IndicePlaca {
  return (
    ehObjeto(v) &&
    ehPositivo(v.valor) &&
    ORIGENS.includes(v.origem as string) &&
    // O valor da Tom's só aparece quando ele foi trocado pelo interno.
    (v.toms === undefined || (v.origem === 'interno' && ehPositivo(v.toms)))
  );
}

function ehValidacao(v: unknown): v is ValidacaoFps {
  return (
    ehObjeto(v) &&
    ehContagem(v.casos) &&
    ehFracao(v.erroMediano) &&
    ehFracao(v.p80) &&
    ehFracao(v.dentro) &&
    v.dentro <= 1
  );
}

const DATA = /^\d{4}-\d{2}(-\d{2})?$/;

function ehBancada(v: unknown): v is BancadaFps {
  return (
    ehObjeto(v) &&
    ehFonteDeFps(v.url) &&
    ehTexto(v.site) &&
    DATA.test(String(v.data)) &&
    ehContagem(v.placas) &&
    v.placas >= 3 &&
    ehPositivo(v.peso)
  );
}

function ehFonte(v: unknown): v is FonteDaPesquisa {
  return (
    ehObjeto(v) &&
    ehTexto(v.site) &&
    ehFonteDeFps(v.url) &&
    DATA.test(String(v.data)) &&
    typeof v.preset === 'string' &&
    typeof v.presetDiferente === 'boolean'
  );
}

function ehPublicado(v: unknown, totalDeFontes: number): v is PublicadoFps {
  return (
    ehObjeto(v) &&
    ehPositivo(v.fps) &&
    ehContagem(v.sites) &&
    v.sites >= 1 &&
    typeof v.presetDiferente === 'boolean' &&
    Array.isArray(v.lista) &&
    v.lista.length > 0 &&
    v.fontes === v.lista.length &&
    v.lista.every(
      (f: unknown) => ehObjeto(f) && ehContagem(f.fonte) && f.fonte < totalDeFontes && ehPositivo(f.fps),
    )
  );
}

/** Confere a forma dos dados inteiros (o `fps.json` passa por aqui na carga do app). */
export function ehDadosFps(x: unknown): x is DadosFps {
  if (!ehObjeto(x) || !/^\d{4}-\d{2}-\d{2}$/.test(String(x.versao)) || !ehTexto(x.referencia)) return false;
  if (!Array.isArray(x.jogos) || x.jogos.length === 0 || !x.jogos.every(ehJogo)) return false;
  const ids = new Set(x.jogos.map((j) => j.id));
  if (ids.size !== x.jogos.length) return false;
  if (!Array.isArray(x.fontes) || !x.fontes.every(ehFonte)) return false;
  const totalDeFontes = x.fontes.length;
  return (
    porResolucao(x.indice, (i) => porPlaca(i, ehIndice), false) &&
    porJogo(x.teto, ids, (t) => porResolucao(t, ehPositivo, true)) &&
    porResolucao(x.validacao, ehValidacao, false) &&
    porJogo(x.bancadas, ids, (b) => porResolucao(b, (l) => Array.isArray(l) && l.length > 0 && l.every(ehBancada), true)) &&
    porJogo(x.publicado, ids, (p) => porResolucao(p, (c) => porPlaca(c, (v) => ehPublicado(v, totalDeFontes)), true))
  );
}

const lido: unknown = dados;
if (!ehDadosFps(lido)) throw new Error('src/data/fps/fps.json não tem a forma dos dados do FPS (rode `npm run fps`).');

/** Os dados do FPS estimado (versão da pesquisa em `DADOS_FPS.versao`). */
export const DADOS_FPS: DadosFps = lido;
