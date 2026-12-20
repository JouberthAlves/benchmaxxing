import type { TipoDispositivoGpu } from '../domain/blender/tipos';
import type { ContextoIa } from '../domain/ia/pedido';
import type { Perfil, ProvedorIa, Rodada } from '../domain/tipos';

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

/** v0.9.1: o FurMark 2 achado nos caminhos fixos do Program Files (só o desktop procura). */
export interface StatusFurmark {
  instalado: boolean;
  caminho: string | null;
}

/**
 * v0.9.1: a mensagem de quando o FurMark não deixou pontuação (e a de quando a resposta vem estranha).
 * Um lugar só: o processo principal, a plataforma e a tela usam esta.
 */
export const ERRO_FURMARK = 'O FurMark fechou sem gravar a pontuação. Rode de novo ou solte o arquivo.';

/**
 * v0.9.1: o fim do "Rodar pelo app" do FurMark 2. Concluído: o `_scores.csv` (que a tela lê com o
 * importador de sempre, pelo `lerArquivoAchado`). Cancelado pela pessoa: sem mensagem.
 */
export type FimFurmark = { ok: true; arquivo: ArquivoAchado } | { ok: false; cancelado?: true; erro?: string };

/**
 * v0.9.1: plano de energia e driver da placa de vídeo lidos do Windows (`pc:lerCondicoes`). Cada um é
 * null quando não deu pra ler (nunca erro na tela).
 */
export interface CondicoesDoPc {
  planoEnergia: string | null;
  driverGpu: string | null;
}

/**
 * v0.9.1: teto de cada texto lido do Windows (plano e driver). O mesmo no processo principal, na
 * conferência da plataforma e nos dois campos da tela (o lido nunca é cortado ao digitar).
 */
export const MAX_TEXTO_CONDICAO = 100;

/**
 * v0.10.0: o pedido do relatório em PDF. Só a rodada e a marca de exemplo: o processo principal abre
 * o app em modo relatório numa janela oculta, gera o PDF e pergunta onde salvar (o renderer nunca
 * manda caminho).
 */
export interface PedidoRelatorioPdf {
  rodadaId: string;
  exemplo: boolean;
}

/** v0.10.0: o fim de um "Exportar". Cancelado pela pessoa (no diálogo de salvar): sem mensagem. */
export type FimExportar = { ok: true } | { ok: false; cancelado?: true; erro?: string };

/** v0.10.0: teto do texto do .md que o `exportar:md` aceita (o mesmo nos dois lados). */
export const MAX_BYTES_MD = 256 * 1024;

/** v0.10.0: id de rodada no pedido do PDF (o randomUUID das salvas, "r1"… nas de exemplo). */
export const ID_RELATORIO = /^[A-Za-z0-9-]{1,64}$/;

/** As pastas que o "Abrir a pasta" do "Como pegar o arquivo" abre (o processo principal resolve o caminho). */
export type PastaPrograma = 'log' | 'furmark' | 'cyberpunk';

/**
 * v0.12.0: o plano que vai pro `blender:rodar` (a forma do `PlanoBlender` da plataforma): `gpu.nome` é o
 * `nomeLauncher` de um item da lista do `blenderDispositivos`.
 */
export interface PedidoRodarBlender {
  cpu: boolean;
  gpu: { tipo: TipoDispositivoGpu; nome: string } | null;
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
  /**
   * Salva a rodada e copia os originais (o preload troca cada `File` pelo caminho no disco; o achado
   * pela procura já vem com o caminho).
   */
  salvarRodada(rodada: Rodada, arquivos: (ArquivoDaRodada | ArquivoAchadoDaRodada)[]): Promise<void>;
  /** Apaga a rodada e a pasta dela. */
  excluirRodada(id: string): Promise<void>;
  /**
   * v0.14.0: grava de novo uma rodada já salva (ressalvas, dicas com IA). Nunca cria pasta nem linha:
   * a rodada do mesmo id e data tem que existir.
   */
  atualizarRodada(rodada: Rodada): Promise<void>;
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
  /** v0.9.1: o FurMark 2 está instalado num dos caminhos fixos? (cru: o renderer confere). */
  furmarkStatus(): Promise<unknown>;
  /** v0.9.1: roda o FurMark 2 com os argumentos fixos e espera ele fechar (cru: o renderer confere). */
  rodarFurmark(): Promise<unknown>;
  /** v0.9.1: fecha o FurMark que o app abriu (mata a árvore do processo). */
  cancelarFurmark(): Promise<void>;
  /** v0.9.1: plano de energia e driver da GPU do perfil, lidos agora do Windows (cru: o renderer confere). */
  lerCondicoes(): Promise<unknown>;
  /**
   * v0.10.0: gera o PDF da rodada (janela oculta com o app em modo relatório) e abre o diálogo de
   * salvar (cru: o renderer confere).
   */
  exportarPdf(pedido: PedidoRelatorioPdf): Promise<unknown>;
  /** v0.10.0: abre o diálogo de salvar (.md) e grava o texto em UTF-8 (até 256 kB; cru: o renderer confere). */
  exportarMd(texto: string): Promise<unknown>;
  /** v0.10.0, só da janela do relatório: o relatório está desenhado (ou falhou) e o PDF pode sair. */
  relatorioPronto(ok: boolean): Promise<void>;
  /** v0.11.0: abre o artigo de uma fonte do FPS estimado (https, domínio da lista fixa) no navegador do sistema. */
  abrirFonteFps(url: string): Promise<void>;
  /*
   * v0.12.0: a bateria Blender pelo app (tudo cru: o renderer confere). Só vai o comando, o nome da placa
   * de vídeo do perfil e o plano; caminho, endereço e argumentos saem do processo principal, que roda uma
   * execução por vez.
   */
  /** O launcher na pasta do app (e a versão dele), se o Blender 4.5.0 e as cenas estão prontos, e o espaço livre. */
  blenderStatus(): Promise<unknown>;
  /** Baixa o que falta (só depois do "sim" da pessoa); o progresso chega pelo `aoProgressoBlender`. */
  blenderBaixar(): Promise<unknown>;
  /** A lista do `devices` do launcher e a placa do perfil escolhida nela pelo nome. */
  blenderDispositivos(nomeGpu: string): Promise<unknown>;
  /** Roda o plano; o progresso de cada cena chega pelo `aoProgressoBlender`. */
  blenderRodar(plano: PedidoRodarBlender): Promise<unknown>;
  /** Cancela o download ou a bateria em andamento (o processo principal mata a árvore do launcher). */
  blenderCancelar(): Promise<void>;
  /**
   * Ouve o evento `benchmaxxing:blender:progresso` (o do download e o da bateria, cru; a página recebe só
   * o dado, nunca o evento do IPC). Devolve a função que para de ouvir.
   */
  aoProgressoBlender(ouvinte: (progresso: unknown) => void): () => void;
  /*
   * v0.14.0: as dicas com IA (tudo cru: o renderer confere). A chave vai uma vez, no `iaSalvarChave`, e
   * fica cifrada no processo principal; nada aqui devolve a chave (o status traz só os 4 últimos
   * caracteres). Um pedido por vez. v0.15.0: o provedor vai sempre como o primeiro argumento (o processo
   * principal confere com `ehProvedorIa`; desconhecido = recusado com a frase).
   */
  /** A chave de cada provedor (`{ anthropic: { chaveSalva, final }, openai: …, google: … }`). */
  iaStatus(): Promise<unknown>;
  /** Guarda a chave cifrada do provedor (`{ ok: true, status }` com o status de todos, ou `{ ok: false, erro }`). */
  iaSalvarChave(provedor: ProvedorIa, chave: string): Promise<unknown>;
  /** Apaga o arquivo da chave do provedor. */
  iaRemoverChave(provedor: ProvedorIa): Promise<void>;
  /** Um pedido mínimo com a chave salva do provedor (`{ ok: true }` ou `{ ok: false, erro }`). */
  iaTestarChave(provedor: ProvedorIa): Promise<unknown>;
  /**
   * As dicas da rodada (o processo principal confere o contexto de novo e a resposta do modelo):
   * `{ ok: true, resposta, modelo, provedor }` ou `{ ok: false, erro, cancelado? }`.
   */
  iaPedirDicas(provedor: ProvedorIa, contexto: ContextoIa): Promise<unknown>;
  /** Cancela o pedido em andamento (ao sair da tela). */
  iaCancelar(): Promise<void>;
  /*
   * v1.4.0: o MCP local, pro Claude (tudo cru: o renderer confere). Nenhum caminho vai daqui: o processo
   * principal acha o servidor e a extensão na pasta do app.
   */
  /** `{ extensao, servidor, comando }`: se a extensão .mcpb e o servidor existem e o comando do Claude Code. */
  infoMcp(): Promise<unknown>;
  /** Abre a extensão .mcpb com o programa do Windows (`{ ok: true }` ou `{ ok: false, erro }`). */
  abrirExtensaoClaude(): Promise<unknown>;
  /**
   * v1.5.0: ouve o evento `benchmaxxing:mcp:furmarkConcluido` (o FurMark pedido pelo Claude terminou com
   * pontuação; cru, o `_scores.csv` no formato de um arquivo achado). Devolve a função que para de ouvir.
   */
  aoFurmarkDoClaude(ouvinte: (arquivo: unknown) => void): () => void;
}

declare global {
  interface Window {
    /** Só existe no app de desktop; no navegador é undefined. */
    benchmaxxing?: PonteBenchmaxxing;
  }
}
