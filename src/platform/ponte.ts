import type { Perfil } from '../domain/tipos';

/**
 * O que o preload do Electron expõe em `window.benchmaxxing` (v0.6.0). Só tipos: o preload
 * implementa, o renderer usa. Cada método é um `ipcRenderer.invoke` para o processo principal.
 */
export interface PonteBenchmaxxing {
  /** Perfil gravado no SQLite, cru: o renderer confere com `migrarPerfil` antes de usar. */
  lerPerfil(): Promise<unknown>;
  /** Grava o perfil no SQLite. O processo principal confere e recusa o que não passar. */
  salvarPerfil(p: Perfil): Promise<void>;
}

declare global {
  interface Window {
    /** Só existe no app de desktop; no navegador é undefined. */
    benchmaxxing?: PonteBenchmaxxing;
  }
}
