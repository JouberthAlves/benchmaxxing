/**
 * Temas (v0.10.0): o mesmo layout com outra cor, outra logo e outros detalhes. As cores vivem só em
 * `src/styles/tokens.css` (um bloco `[data-tema='x']` por tema); aqui ficam os ids, os nomes e o que
 * cada tema tem. Sem DOM: o processo principal do Electron confere o perfil com `ehIdTema`.
 */
import type { IdTema } from './tipos';

/** Os temas na ordem do seletor do Meu PC. */
export const IDS_TEMAS: readonly IdTema[] = ['padrao', 'claro', 'occt', 'cerejeira', 'manga', 'garagem', 'natureza'];

/** O tema de quem nunca escolheu (perfil sem o campo `tema`). */
export const TEMA_PADRAO: IdTema = 'padrao';

/** Os temas com arte: logo própria (`logo-<tema>.webp`), efeito no "maxx" e detalhes na tela. */
export type TemaComArte = Extract<IdTema, 'cerejeira' | 'manga' | 'garagem' | 'natureza'>;

/**
 * v0.11.0: como o tema entra quando o usuário o escolhe (quem decide é o tema de destino). O desenho e
 * o tempo de cada tipo ficam em `src/styles/transicao.css`.
 */
export type TransicaoTema = 'circulo' | 'petalas' | 'reticula' | 'faixa' | 'broto';

export interface InfoTema {
  id: IdTema;
  nome: string;
  /** Tem arte (logo e efeito próprios). Os outros usam o `LogoAgua`. */
  arte: boolean;
  /** Tema claro (`color-scheme: light`). */
  claro: boolean;
  /**
   * O `--bg` do tema (tokens.css; um teste confere que é igual): a cor com que a janela do Electron
   * nasce, antes da página pintar.
   */
  fundo: string;
  /** v0.11.0: a transição com que o tema entra (tema novo declara a sua). */
  transicao: TransicaoTema;
}

export const TEMAS: readonly InfoTema[] = [
  { id: 'padrao', nome: 'Padrão', arte: false, claro: false, fundo: '#202020', transicao: 'circulo' },
  { id: 'claro', nome: 'Claro', arte: false, claro: true, fundo: '#eceef0', transicao: 'circulo' },
  { id: 'occt', nome: 'OCCT', arte: false, claro: false, fundo: '#1c1c1e', transicao: 'circulo' },
  { id: 'cerejeira', nome: 'Cerejeira', arte: true, claro: false, fundo: '#0e0b0d', transicao: 'petalas' },
  { id: 'manga', nome: 'Mangá', arte: true, claro: true, fundo: '#efebe2', transicao: 'reticula' },
  { id: 'garagem', nome: 'Garagem', arte: true, claro: false, fundo: '#0f1012', transicao: 'faixa' },
  { id: 'natureza', nome: 'Natureza', arte: true, claro: false, fundo: '#0e1210', transicao: 'broto' },
];

export function ehIdTema(v: unknown): v is IdTema {
  return typeof v === 'string' && (IDS_TEMAS as readonly string[]).includes(v);
}

export function ehTemaComArte(tema: IdTema): tema is TemaComArte {
  return tema === 'cerejeira' || tema === 'manga' || tema === 'garagem' || tema === 'natureza';
}

/** O tema que vale para o perfil (sem o campo, ou com um valor que não é tema: o padrão). */
export function temaDoPerfil(perfil: { tema?: unknown }): IdTema {
  return ehIdTema(perfil.tema) ? perfil.tema : TEMA_PADRAO;
}

export function infoTema(tema: IdTema): InfoTema {
  return TEMAS.find((t) => t.id === tema) ?? (TEMAS[0] as InfoTema);
}

/** v0.11.0: a transição da troca pra este tema (o tipo vem do tema de destino). */
export function transicaoDoTema(tema: IdTema): TransicaoTema {
  return infoTema(tema).transicao;
}
