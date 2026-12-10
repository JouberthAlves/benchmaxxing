import { useLayoutEffect } from 'react';
import { ehIdTema, infoTema, temaDoPerfil } from './domain/temas';
import type { IdTema } from './domain/tipos';
import { usePerfil } from './perfil';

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
 * cópia pra a próxima abertura. Layout effect: a troca entra antes da pintura, sem um quadro no tema
 * velho. O `color-scheme` vem do bloco do tema.
 */
export function useAplicarTema(tema: IdTema): void {
  useLayoutEffect(() => {
    aplicarTema(tema);
    try {
      window.localStorage.setItem(CHAVE_TEMA, tema);
    } catch {
      // Sem localStorage: a próxima abertura começa no Padrão até o perfil chegar.
    }
  }, [tema]);
}
