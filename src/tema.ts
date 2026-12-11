import { useInsertionEffect } from 'react';
import { flushSync } from 'react-dom';
import { prefereMenosMovimento } from './components/movimento';
import { ehIdTema, infoTema, temaDoPerfil } from './domain/temas';
import type { IdTema } from './domain/tipos';
import { usePerfil } from './perfil';
import { origemDaTransicao, trocarComTransicao, type Caixa, type Ponto } from './transicaoTema';

/** O tema do perfil (v0.10.0). Sem o campo: o padrão. */
export function useTema(): IdTema {
  return temaDoPerfil(usePerfil().perfil);
}

/**
 * Cópia do último tema aplicado, no localStorage: a página nasce nele antes de o perfil chegar (sem
 * um quadro no Padrão escuro a cada abertura de quem usa o Claro ou o Mangá). O perfil continua
 * sendo o que vale: quando ele carrega, o tema dele entra por cima.
 */
const CHAVE_TEMA = 'benchmaxxing.tema';

/** O tema guardado da última abertura, ou null (nenhum, inválido ou sem localStorage). */
export function temaGuardado(): IdTema | null {
  try {
    const v = window.localStorage.getItem(CHAVE_TEMA);
    return ehIdTema(v) ? v : null;
  } catch {
    return null;
  }
}

/** Põe o tema em `<html data-tema>` e acerta o `<meta name="color-scheme">`, quando há. */
export function aplicarTema(tema: IdTema): void {
  document.documentElement.dataset.tema = tema;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) meta.content = infoTema(tema).claro ? 'light' : 'dark';
}

/**
 * Põe o tema em `<html data-tema>` (v0.10.0), onde os tokens de styles/tokens.css o pegam, e guarda a
 * cópia pra a próxima abertura. A troca entra antes da pintura, sem um quadro no tema velho. O
 * `color-scheme` vem do bloco do tema. v0.11.0: insertion effect (antes: layout effect). Roda no
 * mesmo commit do React, então dentro do `flushSync` do `trocarTema`, e o `data-tema` entra na foto
 * da transição; e roda antes de todo layout effect, inclusive o do `LogoAgua`, que lê as cores dos
 * tokens quando monta. Como layout effect, o do App (pai) vinha depois do da logo (filha): no app
 * empacotado a logo da barra montava com as cores do tema velho (em desenvolvimento o StrictMode
 * escondia, por montar os efeitos duas vezes).
 */
export function useAplicarTema(tema: IdTema): void {
  useInsertionEffect(() => {
    aplicarTema(tema);
    try {
      window.localStorage.setItem(CHAVE_TEMA, tema);
    } catch {
      // Sem localStorage: a próxima abertura começa no Padrão até o perfil chegar.
    }
  }, [tema]);
}

/** De onde veio a troca de tema: o ponteiro (onde clicou) e o cartão escolhido, quando há. */
export interface OrigemTroca {
  ponteiro: Ponto | null;
  cartao: Caixa | null;
}

/**
 * A troca de tema feita pelo usuário (v0.11.0), com a transição do tema de destino. O `aplicar` (que
 * grava o tema no perfil) roda dentro de `document.startViewTransition(() => flushSync(...))`: o
 * `<html data-tema>` (o insertion effect do `useAplicarTema`, que entra antes de a logo ler os tokens) e
 * o que o React troca (logo, detalhes) entram na mesma foto. Sem a API, com `prefers-reduced-motion:
 * reduce` ou sem mudar de tema: na hora, como antes. Só os cartões da aba Configurações usam; a
 * abertura do app (o perfil chegando) não passa por aqui e não tem transição. O clique do ponteiro no
 * meio da transição não se perde: o `trocarComTransicao` ouve o `click` da janela e o leva pra quem
 * está embaixo.
 */
export function trocarTema(atual: IdTema, novo: IdTema, origem: OrigemTroca, aplicar: () => void): void {
  const largura = window.innerWidth;
  const altura = window.innerHeight;
  trocarComTransicao(
    { atual, novo, origem: origemDaTransicao(origem.ponteiro, origem.cartao, largura, altura), aplicar },
    {
      documento: document,
      largura,
      altura,
      movimentoReduzido: prefereMenosMovimento(),
      sincrono: flushSync,
      ouvirClique: (fn) => {
        window.addEventListener('click', fn, true);
        return () => window.removeEventListener('click', fn, true);
      },
    },
  );
}
