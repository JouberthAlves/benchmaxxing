import type { Perfil, PontoSerie, ResultadoBench, Rodada } from '../domain/tipos';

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
 * v0.8.0: arquivo que o app achou sozinho (C · "O app procura sozinho") e que vai pra pasta da rodada
 * pelo caminho (não veio de um arquivo solto): o processo principal só aceita caminho que ele mesmo
 * devolveu no `arquivos:procurar`.
 */
export interface ArquivoAchadoDaRodada {
  chave: string;
  caminhoAchado: string;
}

/** O teste (ou jogo) a que um arquivo achado pertence. */
export type TesteAchado = 'hwinfo' | 'furmark2' | 'crystaldiskmark' | 'cyberpunk';

/** Um arquivo achado: só caminho, nome, data (ISO) e tamanho. */
export interface ArquivoAchado {
  caminho: string;
  nome: string;
  modificadoEm: string;
  tamanho: number;
}

/** O que a procura achou pra um teste (o Cyberpunk 2077 vem com o summary.json e o frames.csv). */
export interface GrupoAchado {
  teste: TesteAchado;
  /** A pasta de onde veio, pra mostrar ("Documentos\logs"). */
  pasta: string;
  arquivos: ArquivoAchado[];
}

/** O pedido da procura: arquivos modificados desde `desde` (ISO), na pasta do log da Preparar. */
export interface PedidoProcura {
  desde: string;
  pastaLog?: string;
}

/** As pastas que o "Abrir a pasta" do "Como pegar o arquivo" abre (o processo principal resolve o caminho). */
export type PastaPrograma = 'log' | 'furmark' | 'cyberpunk';

/** v0.9.0: os testes que o app roda sozinho. */
export type IdExecutavel = 'blenderCpu' | 'blenderGpu' | 'furmark2';

export interface EstadoBenchs {
  /** Blender Benchmark baixado (launcher, Blender e as 3 cenas). */
  blender: boolean;
  /** FurMark 2 instalado numa das pastas comuns. */
  furmark: boolean;
  /** Algum download ou teste rodando agora. */
  rodando: boolean;
}

export interface ProgressoBench {
  id: string;
  texto: string;
  /** 0 a 1, quando dá pra saber. */
  fracao?: number;
}

/** O fim de um teste: o resultado do Blender, ou só a telemetria (o FurMark sai no _scores.csv). */
export type FimBench = { ok: true; resultado?: ResultadoBench; serie: PontoSerie[] } | { ok: false; erro: string };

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
  /**
   * Salva a rodada e copia os originais (o preload troca cada `File` pelo caminho no disco; o achado
   * pela procura já vem com o caminho).
   */
  salvarRodada(rodada: Rodada, arquivos: (ArquivoDaRodada | ArquivoAchadoDaRodada)[]): Promise<void>;
  /** Apaga a rodada e a pasta dela. */
  excluirRodada(id: string): Promise<void>;
  /** Abre a pasta da rodada no Explorador. */
  abrirPastaRodada(id: string): Promise<void>;
  /** Peças do PC e versão do Windows. */
  lerSpecsDoPc(): Promise<LeituraDoPc>;
  /** v0.8.0: abre um site oficial (lista fixa) no navegador do sistema. */
  abrirSiteOficial(url: string): Promise<void>;
  /** v0.8.0: diálogo de pasta do sistema; o caminho escolhido, ou null se cancelou. */
  escolherPasta(atual?: string): Promise<unknown>;
  /** v0.8.0: arquivos de hoje nos lugares fixos e na pasta do log (cru: o renderer confere). */
  procurarArquivos(pedido: PedidoProcura): Promise<unknown>;
  /** v0.8.0: os bytes de um arquivo que veio do `procurarArquivos` (até 100 MB). */
  lerArquivoAchado(caminho: string): Promise<unknown>;
  /** v0.8.0: abre a pasta onde o arquivo de um programa sai. */
  abrirPastaDoPrograma(qual: PastaPrograma, pastaLog?: string): Promise<void>;
  /** v0.9.0: o que já está baixado/instalado (cru: o renderer confere). */
  estadoBenchs(): Promise<unknown>;
  /** v0.9.0: baixa o Blender Benchmark, o Blender e as cenas; `{ ok }` ou `{ ok: false, erro }`. */
  baixarBlender(): Promise<unknown>;
  /** v0.9.0: roda um teste com argumentos fixos (cru: o renderer confere). */
  executarBench(id: IdExecutavel): Promise<unknown>;
  cancelarBench(): Promise<void>;
  /** v0.9.0: avisa o progresso; devolve a função que para de avisar. */
  aoProgressoBench(aviso: (p: unknown) => void): () => void;
}

declare global {
  interface Window {
    /** Só existe no app de desktop; no navegador é undefined. */
    benchmaxxing?: PonteBenchmaxxing;
  }
}
