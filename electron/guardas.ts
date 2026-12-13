/**
 * v0.13.0: as decisões de segurança da janela (seção 7 da bateria), fora do main.ts pra rodar no
 * Vitest sem 'electron' (como exportar.ts e arquivos.ts): a página do app (o endereço do quadro que
 * pede), quem pode chamar cada canal, o que a janela pode abrir ou navegar, o zoom pelo teclado e pela
 * roda (WCAG 1.4.4) e a pasta em que o diálogo da pasta do log abre. O main.ts só liga isso nos
 * eventos do Electron.
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ehFonteDeFps } from '../src/domain/fontesFps';
import { ehSiteOficial } from '../src/domain/sitesOficiais';
import { CANAIS } from './canais';

/* ------------------------------------------------------------------ */
/* A página do app                                                     */
/* ------------------------------------------------------------------ */

/** O endereço sem busca nem âncora; '' quando nem é um endereço. */
export function semBuscaNemAncora(url: string): string {
  try {
    const u = new URL(url);
    u.search = '';
    u.hash = '';
    return u.href;
  } catch {
    return '';
  }
}

/**
 * `url` é a página do app (`pagina`, já sem busca nem âncora)? A busca e a âncora não contam (o modo
 * relatório é `?relatorio=<id>`). Em file:// compara os caminhos: a codificação (`%20`, `%C3%A1`) e a
 * caixa da letra do disco podem variar entre o endereço montado aqui e o que o Chromium mostra.
 */
export function ehAPropriaPagina(url: string, pagina: string): boolean {
  const alvo = semBuscaNemAncora(url);
  if (alvo === '' || pagina === '') return false;
  if (alvo === pagina) return true;
  if (!alvo.startsWith('file:') || !pagina.startsWith('file:')) return false;
  try {
    const normalizar = (u: string) => path.resolve(fileURLToPath(u)).toLowerCase();
    return normalizar(alvo) === normalizar(pagina);
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Quem pediu (remetente do IPC)                                       */
/* ------------------------------------------------------------------ */

/** O que importa do quadro que mandou o pedido (o `WebFrameMain` do Electron). */
export interface QuadroDoPedido {
  /** null no quadro de cima; um iframe tem pai. */
  parent: unknown;
  url: string;
}

/** O que importa do evento do `ipcMain.handle`. */
export interface PedidoIpc {
  sender: unknown;
  senderFrame: QuadroDoPedido | null;
}

/** O que importa de uma janela do app (a `BrowserWindow`). */
export interface JanelaDoApp {
  webContents: unknown;
  isDestroyed(): boolean;
}

/** O pedido veio desta janela (o mesmo webContents), do quadro de cima (não um iframe), na página do app? */
export function veioDaJanela(evento: PedidoIpc, janela: JanelaDoApp | null, pagina: string): boolean {
  if (!janela || janela.isDestroyed()) return false;
  if (evento.sender !== janela.webContents) return false;
  const quadro = evento.senderFrame;
  return quadro !== null && quadro.parent === null && ehAPropriaPagina(quadro.url, pagina);
}

export type OrigemDoPedido = 'principal' | 'relatorio' | null;

/** De qual janela do app veio o pedido (null: de nenhuma, ou de um iframe, ou de outra página). */
export function origemDoPedido(
  evento: PedidoIpc,
  principal: JanelaDoApp | null,
  relatorio: JanelaDoApp | null,
  pagina: string,
): OrigemDoPedido {
  if (veioDaJanela(evento, principal, pagina)) return 'principal';
  if (veioDaJanela(evento, relatorio, pagina)) return 'relatorio';
  return null;
}

/** O começo comum dos canais (o main registra cada recusa só pelo resto: `rodadas:listar`). */
export const PREFIXO_CANAL = 'benchmaxxing:';

/** Os canais que a janela oculta do relatório em PDF chama: as duas leituras e o "pronto". */
export const CANAIS_DO_RELATORIO: readonly string[] = [CANAIS.listarRodadas, CANAIS.lerPerfil, CANAIS.relatorioPronto];

/** Só a janela do relatório manda o "pronto" (a principal não tem o que avisar). */
const SO_DO_RELATORIO: readonly string[] = [CANAIS.relatorioPronto];

/**
 * A janela `origem` pode chamar o `canal` (o nome completo, `benchmaxxing:…`)? A principal chama
 * todos menos o "pronto"; a do relatório, só os de `CANAIS_DO_RELATORIO`; ninguém mais chama nada.
 */
export function podeChamar(origem: OrigemDoPedido, canal: string): boolean {
  if (origem === 'principal') return !SO_DO_RELATORIO.includes(canal);
  if (origem === 'relatorio') return CANAIS_DO_RELATORIO.includes(canal);
  return false;
}

/* ------------------------------------------------------------------ */
/* Janelas novas e navegação                                           */
/* ------------------------------------------------------------------ */

/**
 * Um link que abriria janela nova (`target="_blank"`, `window.open`) nunca abre no app; vai pro
 * navegador do sistema só se for um endereço das listas fixas (os sites oficiais da bateria e as fontes
 * do FPS estimado), as mesmas dos canais `abrir:siteOficial` e `abrir:fonteFps`. O resto não abre.
 */
export function abrirNoNavegador(url: string): boolean {
  return ehSiteOficial(url) || ehFonteDeFps(url);
}

/** A janela só navega dentro da própria página do app (nunca pra outro endereço nem outro arquivo). */
export function podeNavegar(url: string, pagina: string): boolean {
  return ehAPropriaPagina(url, pagina);
}

/* ------------------------------------------------------------------ */
/* Zoom (WCAG 1.4.4)                                                   */
/* ------------------------------------------------------------------ */

export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 3;
export const PASSO_ZOOM = 0.1;

export type AcaoZoom = 'mais' | 'menos' | 'zerar';

/** O que importa da tecla do `before-input-event`. */
export interface TeclaZoom {
  key: string;
  code: string;
  control: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
}

/**
 * Ctrl + `=`/`+` amplia, Ctrl + `-` reduz e Ctrl + `0` volta ao tamanho normal (também os do teclado
 * numérico), como no navegador. Sem o menu do Electron, esses atalhos somem; o app os põe de volta.
 * Com Alt ou Win junto (AltGr é Ctrl+Alt), não é zoom.
 */
export function acaoDeZoom(t: TeclaZoom): AcaoZoom | null {
  if (!t.control || t.alt || t.meta) return null;
  if (t.key === '=' || t.key === '+' || t.code === 'NumpadAdd') return 'mais';
  if (t.key === '-' || t.code === 'NumpadSubtract') return 'menos';
  if (!t.shift && (t.key === '0' || t.code === 'Numpad0')) return 'zerar';
  return null;
}

/** O zoom depois da ação: passos de 10%, de 50% a 300%; `zerar` volta a 100%. */
export function proximoZoom(atual: number, acao: AcaoZoom): number {
  if (acao === 'zerar') return 1;
  const base = Number.isFinite(atual) ? atual : 1;
  const alvo = Math.round((base + (acao === 'mais' ? PASSO_ZOOM : -PASSO_ZOOM)) * 10) / 10;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, alvo));
}

/* ------------------------------------------------------------------ */
/* O diálogo da pasta do log                                           */
/* ------------------------------------------------------------------ */

/**
 * A pasta em que o diálogo "Pasta do log do HWiNFO" abre. A que veio do renderer só vale se for uma
 * pasta conhecida (escolhida no diálogo nesta abertura do app ou a salva no perfil) e ainda existir: o
 * disco só é consultado com um caminho conhecido. Senão a padrão (`Documentos\logs`), se existir, ou
 * Documentos.
 */
export function pastaInicialDoDialogo(
  atual: unknown,
  o: {
    formaOk: (c: unknown) => c is string;
    conhecida: (c: string) => boolean;
    existe: (c: string) => boolean;
    padrao: string;
    documentos: string;
  },
): string {
  if (o.formaOk(atual) && o.conhecida(atual) && o.existe(atual)) return atual;
  return o.existe(o.padrao) ? o.padrao : o.documentos;
}
