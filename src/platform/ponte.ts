import type { Perfil, Rodada } from '../domain/tipos';

/** Um arquivo solto na Nova rodada (v0.7.0): `chave` = id do bench ou `jogo:<id>`. */
export interface ArquivoDaRodada {
  chave: string;
  arquivo: File;
}

/** O que o `pc:lerSpecs` devolve, cru: o renderer confere as peças antes de usar. */
export interface LeituraDoPc {
  /** Peças lidas (`SpecsPerfil`, a conferir) ou null se a leitura falhou. */
  specs: unknown;
  /** Versão e build do Windows (`os.version()` e `os.release()`). */
  windows: string | null;
}

/**
 * O que o preload do Electron expõe em `window.benchmaxxing` (v0.6.0; rodadas e peças na v0.7.0).
 * Só tipos: o preload implementa, o renderer usa. Cada método é um `ipcRenderer.invoke` para o
 * processo principal.
 */
export interface PonteBenchmaxxing {
  /** Perfil gravado no SQLite, cru: o renderer confere com `migrarPerfil` antes de usar. */
  lerPerfil(): Promise<unknown>;
  /** Grava o perfil no SQLite. O processo principal confere e recusa o que não passar. */
  salvarPerfil(p: Perfil): Promise<void>;
  /** Rodadas salvas, cruas: o renderer confere cada uma. */
  listarRodadas(): Promise<unknown>;
  /** Salva a rodada e copia os originais (o preload troca cada `File` pelo caminho no disco). */
  salvarRodada(rodada: Rodada, arquivos: ArquivoDaRodada[]): Promise<void>;
  /** Apaga a rodada e a pasta dela. */
  excluirRodada(id: string): Promise<void>;
  /** Abre a pasta da rodada no Explorador. */
  abrirPastaRodada(id: string): Promise<void>;
  /** Peças do PC e versão do Windows. */
  lerSpecsDoPc(): Promise<LeituraDoPc>;
}

declare global {
  interface Window {
    /** Só existe no app de desktop; no navegador é undefined. */
    benchmaxxing?: PonteBenchmaxxing;
  }
}
