import { createContext, useContext } from 'react';
import type { DispositivoListado, EscolhaGpu } from '../domain/blender/suporte';
import type { AlvoBlender, CenaBlender, CenaMedida, TipoDispositivoGpu } from '../domain/blender/tipos';
import type { ContextoIa } from '../domain/ia/pedido';
import type { ExecucaoBlender } from '../domain/rodada';
import type { Perfil, ProvedorIa, RespostaIa, Rodada, SpecsPerfil } from '../domain/tipos';
import type {
  ArquivoAchado,
  ArquivoDaRodada,
  CondicoesDoPc,
  FimExportar,
  FimFurmark,
  GrupoAchado,
  PastaPrograma,
  PedidoProcura,
  PedidoRelatorioPdf,
  StatusFurmark,
} from './ponte';

export type {
  ArquivoAchado,
  ArquivoDaRodada,
  CondicoesDoPc,
  FimExportar,
  FimFurmark,
  GrupoAchado,
  PastaPrograma,
  PedidoProcura,
  PedidoRelatorioPdf,
  StatusFurmark,
  TesteAchado,
} from './ponte';

/* ------------------------------------------------------------------ */
/* v0.12.0: a bateria Blender pelo app (só no desktop)                 */
/* ------------------------------------------------------------------ */

/**
 * v0.12.0: as falhas do launcher do Blender que chegam na tela (as mesmas do `FalhaBlender` do
 * `electron/blender.ts`; a tela não importa do processo principal). v0.12.1: `placa-nao-encontrada` (o
 * Blender morreu no aquecimento com a placa de vídeo escolhida).
 */
export type FalhaBlender =
  | 'launcher-desatualizado'
  | 'sem-internet'
  | 'arquivos-faltando'
  | 'versao-indisponivel'
  | 'cena-falhou'
  | 'placa-nao-encontrada'
  | 'tempo'
  | 'cancelado'
  | 'desconhecida';

/** v0.12.0: o que o `blenderStatus` diz (`benchmaxxing:blender:status`). */
export interface StatusBlender {
  /** O `benchmark-launcher-cli.exe` está na pasta do app (`<userData>\blender`). */
  launcher: boolean;
  /** A versão que o `--version` do launcher disse ("3.3.0"); null sem launcher ou sem resposta. */
  versaoLauncher: string | null;
  /**
   * O Blender 4.5.0 e as 3 cenas já estão baixados? v0.12.1: true/false sempre que o launcher está na
   * pasta e as duas listas (`blender list` e `scenes … list`) foram lidas; null = não sei (sem launcher,
   * lista que não deu pra ler ou o launcher ocupado com um download ou a bateria): a tela trata como
   * "falta" e oferece o download.
   */
  prontoParaRodar: boolean | null;
  /**
   * v0.12.1: o que falta, pelas mesmas listas: o Blender 4.5.0 e as cenas (alguma das 3). Só vale com
   * `prontoParaRodar` false (um download que parou no meio: o Blender baixou e as cenas não → o preparo
   * oferece só as cenas); null ou ausente = não sei (a tela conta o Blender e as cenas como faltando).
   */
  falta?: { blender: boolean; cenas: boolean } | null;
  /** Espaço livre no disco da pasta do app, em bytes; null quando não deu pra ler. */
  espacoLivreBytes: number | null;
}

/**
 * v0.12.0: o progresso do `blenderBaixar` (evento `benchmaxxing:blender:progresso`): a etapa e, quando
 * o processo principal sabe, os bytes baixados e o total. v0.12.1: as etapas `blender` e `cenas` também
 * trazem os bytes, lidos da barra do stderr do launcher (nas cenas, a etapa inteira quando dá pra saber
 * o tamanho de cada uma); sem os bytes, a tela mostra a barra sem medida.
 */
export interface ProgressoBaixarBlender {
  etapa: 'launcher' | 'blender' | 'cenas';
  bytes?: number;
  total?: number;
}

/**
 * v0.12.0: o fim do `blenderBaixar`. Falhou: `erro` = a frase do `textoDaFalha` (ou da falha do
 * download do launcher), pronta pra tela. Cancelado pela pessoa: sem mensagem.
 */
export type FimBaixarBlender = { ok: true } | { ok: false; cancelado?: true; erro?: string };

/**
 * v0.12.0: o que o `blenderDispositivos` devolve: a lista do `devices` do launcher (`lerDispositivos`)
 * e a placa de vídeo do perfil escolhida nela (`escolherDispositivoGpu`). Falhou (launcher, internet):
 * `erro` com a frase do `textoDaFalha`.
 */
export type DispositivosBlender =
  | { ok: true; lista: DispositivoListado[]; escolha: EscolhaGpu }
  | { ok: false; erro: string };

/**
 * v0.12.0: o que rodar (`benchmaxxing:blender:rodar`): as 3 cenas no processador e/ou na placa de
 * vídeo. `gpu.nome` é o `nomeLauncher` do item escolhido na lista do `blenderDispositivos` (o processo
 * principal confere com o `argsBenchmark`).
 */
export interface PlanoBlender {
  cpu: boolean;
  gpu: { tipo: TipoDispositivoGpu; nome: string } | null;
}

/**
 * v0.12.0: o progresso do `blenderRodar`: a cena da vez (`indice` de 1 a `total`) e o que aconteceu.
 * `terminou` traz a `medida` (a cena lida no processo principal, conferida aqui: as amostras por minuto
 * da tela cheia antes do fim); `falhou` = o launcher falhou ou a saída não serviu (a cena não conta).
 */
export interface ProgressoBlender {
  alvo: AlvoBlender;
  cena: CenaBlender;
  indice: number;
  total: number;
  estado: 'comecou' | 'terminou' | 'falhou';
  /**
   * v0.12.1: só no `comecou`. O processo principal manda um `comecou` a mais (mesmo alvo, cena, índice e
   * total) quando o stderr da cena diz "Warming up <cena>" (`aquecendo`) e outro quando diz "Benchmarking
   * <cena>" (`renderizando`). O `comecou` sem a fase (antes de o launcher abrir) continua valendo.
   */
  fase?: 'aquecendo' | 'renderizando';
  medida?: CenaMedida;
}

/**
 * v0.12.0: uma cena do `blenderRodar`, lida no processo principal pelo `lerSaidaBlender` (a tela nunca
 * recebe o stdout cru). Valeu: `medida`. Não valeu: `falha` (do launcher; null quando ele terminou mas a
 * saída não serviu) e `erro`, a frase pra tela.
 */
export type CenaRodadaBlender =
  | { alvo: AlvoBlender; cena: CenaBlender; ok: true; medida: CenaMedida }
  | { alvo: AlvoBlender; cena: CenaBlender; ok: false; falha: FalhaBlender | null; erro: string };

/**
 * v0.12.0: o fim do `blenderRodar`. `cancelado`: a pessoa cancelou (nada do Blender vale). `falhaGeral`
 * (com a frase em `erroGeral`): o que parou tudo (launcher, internet, arquivos, versão). `execucoes`: o
 * início e o fim de cada alvo que rodou, as marcas pro log do HWiNFO.
 */
export interface FimBlender {
  cenas: CenaRodadaBlender[];
  cancelado: boolean;
  falhaGeral: FalhaBlender | null;
  erroGeral: string | null;
  execucoes: ExecucaoBlender[];
}

/* ------------------------------------------------------------------ */
/* v0.14.0: dicas com IA (só no desktop, com a chave da pessoa)        */
/* ------------------------------------------------------------------ */

/**
 * v0.14.0: o status de uma chave: se há chave salva (cifrada no processo principal) e o final dela
 * ("abcd", pro "chave salva, termina em ••••abcd"); a chave inteira nunca volta pra tela.
 */
export interface StatusIa {
  chaveSalva: boolean;
  final: string | null;
}

/**
 * v0.15.0: o que o `iaStatus` diz: o status da chave de cada provedor (cada um tem a sua, guardada à
 * parte). Sempre com os três.
 */
export type StatusIaPorProvedor = Record<ProvedorIa, StatusIa>;

/** v0.14.0: o fim do `iaTestarChave`. Falhou: `erro` = a frase pra tela (chave inválida, sem crédito…). */
export type FimTesteChaveIa = { ok: true } | { ok: false; erro: string };

/**
 * v0.14.0: o fim do `iaPedirDicas`: a resposta conferida (`validarRespostaIa`) e o modelo que respondeu,
 * ou a frase do erro (chave inválida, sem crédito ou limite, sem internet, recusa do modelo, resposta fora
 * do formato). `cancelado`: a pessoa saiu da tela (sem mensagem). v0.15.0: e o provedor que respondeu
 * (o do pedido), que vai pras `dicasIa` da rodada.
 */
export type FimDicasIa =
  | { ok: true; resposta: RespostaIa; modelo: string; provedor: ProvedorIa }
  | { ok: false; erro: string; cancelado?: true };

/* ------------------------------------------------------------------ */
/* v1.4.0: o MCP local, pro Claude (só no desktop)                     */
/* ------------------------------------------------------------------ */

/**
 * v1.4.0: o que o cartão "Claude (MCP)" precisa: se a extensão .mcpb e o servidor estão na pasta do app e o
 * comando do Claude Code (null sem o servidor). `comandoPowerShell`: só quando o caminho tem `$`, crase ou
 * `%` (o terminal troca dentro das aspas duplas), a forma com aspas simples pro PowerShell.
 */
export interface InfoMcp {
  extensao: boolean;
  servidor: boolean;
  comando: string | null;
  comandoPowerShell: string | null;
}

/** v1.4.0: o fim do "Ligar ao Claude": abriu a extensão, ou a frase do erro. */
export type FimAbrirExtensao = { ok: true } | { ok: false; erro: string };

/** O que a plataforma devolve ao receber um arquivo de resultado. */
export interface ArquivoLido {
  nome: string;
  tamanhoBytes: number;
  /** v0.8.0: o conteúdo, pros leitores de arquivo (iguais no navegador e no desktop). */
  bytes: Uint8Array;
  /** true quando o original não é guardado (navegador: os números são lidos, mas o arquivo não fica). */
  exemplo: boolean;
}

/**
 * Tudo que a interface precisa do "mundo de fora". Duas implementações: a do navegador
 * (platform/navegador.ts) e a do desktop (platform/electron.ts), sem mexer nas telas.
 */
export interface Plataforma {
  /** v0.7.0: o navegador é a demonstração (dados de exemplo ligados por padrão); o desktop, o app de verdade. */
  tipo: 'navegador' | 'desktop';
  lerArquivo(arquivo: File): Promise<ArquivoLido>;
  /** Peças lidas do PC (fonte = null: o PC não sabe os watts); null quando não dá pra ler (navegador). */
  lerSpecsDoPc(): Promise<SpecsPerfil | null>;
  /** Versão e build do Windows (desktop); null no navegador. */
  versaoDoWindows(): Promise<string | null>;
  /**
   * Grava a rodada; no desktop, também copia os originais pra pasta dela (o navegador ignora os arquivos).
   * v0.14.0: a rodada leva as `ressalvas` e as `dicasIa`, quando tem (o `conferirRodada` confere).
   */
  salvarRodada(rodada: Rodada, arquivos: ArquivoDaRodada[]): Promise<void>;
  /** Só as rodadas salvas (o exemplo vem do `verExemplo`, nunca daqui). */
  listarRodadas(): Promise<Rodada[]>;
  excluirRodada(id: string): Promise<void>;
  /**
   * v0.14.0: grava de novo uma rodada já salva (as `ressalvas` e as `dicasIa`), sem criar outra. Só no
   * desktop; o navegador troca a rodada do mesmo id pelo `salvarRodada`.
   */
  atualizarRodada?(rodada: Rodada): Promise<void>;
  /** Abre a pasta da rodada no Explorador (só no desktop). */
  abrirPastaRodada?(id: string): Promise<void>;
  /** Perfil do usuário (iniciais, peças, jogos); null antes da primeira boas-vindas. */
  lerPerfil(): Promise<Perfil | null>;
  /** v0.14.0: o perfil leva os `avisosDispensados`, quando tem (o `migrarPerfil` confere). */
  salvarPerfil(perfil: Perfil): Promise<void>;
  /*
   * v0.8.0 (tutoriais). Só no desktop: no navegador ficam de fora e a tela mostra o caminho em texto,
   * o link normal do site e nenhum "Abrir a pasta".
   */
  /** Abre um site oficial (lista fixa) no navegador do sistema. */
  abrirSiteOficial?(url: string): Promise<void>;
  /** Diálogo de pasta do sistema (a pasta do log do HWiNFO); null quando a pessoa cancela. */
  escolherPasta?(atual?: string): Promise<string | null>;
  /** Os arquivos de hoje nos lugares fixos e na pasta do log (C · "O app procura sozinho"). */
  procurarArquivos?(pedido: PedidoProcura): Promise<GrupoAchado[]>;
  /**
   * Lê um arquivo achado e devolve um `File` com o conteúdo, que segue o caminho de um arquivo solto
   * (lerArquivo, salvarRodada: o original vai pra pasta da rodada pelo caminho do disco).
   */
  lerArquivoAchado?(arquivo: ArquivoAchado): Promise<File>;
  /** Abre a pasta onde o arquivo de um programa sai ("Abrir a pasta" do "Como pegar o arquivo"). */
  abrirPastaDoPrograma?(qual: PastaPrograma, pastaLog?: string): Promise<void>;
  /*
   * v0.9.1: o FurMark 2 rodando pelo app. Só no desktop: no navegador ficam de fora e o botão
   * "Rodar pelo app" não aparece.
   */
  /** O FurMark 2 está instalado num dos caminhos fixos? */
  furmarkStatus?(): Promise<StatusFurmark>;
  /** Roda o FurMark 2 (60 s em tela cheia) e devolve o `_scores.csv` quando ele gravou a pontuação. */
  rodarFurmark?(): Promise<FimFurmark>;
  /** Fecha o FurMark que o app abriu. */
  cancelarFurmark?(): Promise<void>;
  /**
   * v0.9.1: plano de energia e driver da GPU do perfil lidos do Windows (só no desktop; o navegador
   * fica com o digitado). Lê de novo a cada chamada; o que falhar vem null.
   */
  lerCondicoesDoPc?(): Promise<CondicoesDoPc>;
  /*
   * v0.10.0: exportar o relatório. Desktop: o diálogo de salvar do sistema (o PDF sai de uma janela
   * oculta com o app em modo relatório). Navegador: o .md baixa por Blob e o PDF abre o relatório
   * numa janela nova, que chama a impressão ("Salvar como PDF").
   */
  /** Salva o texto do .md (`nome` é a sugestão do navegador; o desktop sugere o dele). */
  exportarMarkdown(texto: string, nome: string): Promise<FimExportar>;
  /** O relatório da rodada em PDF. No navegador, chame direto no clique (abre uma janela). */
  exportarPdf(pedido: PedidoRelatorioPdf): Promise<FimExportar>;
  /** Só no modo relatório: o relatório está desenhado (desktop: o PDF sai; navegador: a impressão abre). */
  relatorioPronto(ok: boolean): void;
  /**
   * v0.11.0: abre o artigo de uma fonte do FPS estimado no navegador do sistema (só https de um
   * domínio da lista fixa de `domain/fontesFps.ts`). Só no desktop: no navegador a tela usa um link
   * normal, que abre em outra aba.
   */
  abrirFonteFps?(url: string): Promise<void>;
  /*
   * v0.12.0: a bateria Blender rodada pelo app. Só no desktop: no navegador ficam de fora e o item
   * Blender da Nova rodada pede os resultados digitados. Uma execução por vez (download ou bateria);
   * fechar o app mata a árvore do launcher. Nenhum argumento manda resultado pro Open Data.
   */
  /** O launcher, o Blender 4.5.0 e as cenas estão no PC? E o espaço livre no disco. */
  blenderStatus?(): Promise<StatusBlender>;
  /**
   * Baixa o que falta (o launcher, se falta, e o Blender 4.5.0 com as 3 cenas, ~0,9 GB). Só chamar
   * depois do "sim" da pessoa. Cancela com `blenderCancelar`.
   */
  blenderBaixar?(aoProgresso: (p: ProgressoBaixarBlender) => void): Promise<FimBaixarBlender>;
  /** A lista de dispositivos do launcher e a placa de vídeo escolhida pelo nome (`nomeGpu`, o do perfil). */
  blenderDispositivos?(nomeGpu: string): Promise<DispositivosBlender>;
  /** Roda o plano (3 cenas no processador e/ou na placa de vídeo), avisando cada cena. */
  blenderRodar?(plano: PlanoBlender, aoProgresso: (p: ProgressoBlender) => void): Promise<FimBlender>;
  /** Cancela o download ou a bateria em andamento (o processo principal mata a árvore do launcher). */
  blenderCancelar?(): Promise<void>;
  /*
   * v0.14.0: as dicas com IA. Só no desktop: no navegador ficam de fora e o bloco das Configurações diz
   * que é só no app de desktop. A chave vai pro processo principal (guardada cifrada) e nunca volta.
   * Uma dica por vez. v0.15.0: cada provedor (Anthropic, OpenAI, Google) com a sua chave; quem chama diz
   * de qual (o escolhido no perfil, `provedorDoPerfil`).
   */
  /** Há chave salva de cada provedor? E o final de cada uma. */
  iaStatus?(): Promise<StatusIaPorProvedor>;
  /**
   * Guarda a chave do provedor (cifrada) e devolve o status novo de todos. Falhou (sem cifra no sistema,
   * chave mal formada): lança com a frase.
   */
  iaSalvarChave?(provedor: ProvedorIa, chave: string): Promise<StatusIaPorProvedor>;
  /** Apaga a chave salva do provedor (as outras ficam). */
  iaRemoverChave?(provedor: ProvedorIa): Promise<void>;
  /** Testa a chave salva do provedor com um pedido que não gera texto (ou o menor possível). */
  iaTestarChave?(provedor: ProvedorIa): Promise<FimTesteChaveIa>;
  /**
   * Pede as dicas da rodada ao provedor (o contexto do `montarContextoIa`; o processo principal confere de
   * novo). O fim que deu certo traz o modelo e o provedor que responderam.
   */
  iaPedirDicas?(provedor: ProvedorIa, contexto: ContextoIa): Promise<FimDicasIa>;
  /** Cancela o pedido em andamento, de qualquer provedor (ao sair da tela). */
  iaCancelar?(): Promise<void>;
  /*
   * v1.4.0: o MCP local, pro Claude. Só no desktop: no navegador ficam de fora e o cartão das
   * Configurações diz que é no app de desktop.
   */
  /** A extensão .mcpb e o servidor estão na pasta do app? E o comando do Claude Code. */
  infoMcp?(): Promise<InfoMcp>;
  /** Abre a extensão .mcpb (o Claude Desktop abre a janela de instalação). */
  abrirExtensaoClaude?(): Promise<FimAbrirExtensao>;
  /**
   * v1.5.0: o FurMark pedido pelo Claude terminou com pontuação (o `_scores.csv`, conferido). A Nova rodada
   * aberta no FurMark usa como o resultado do "Rodar pelo app". Devolve a função que para de ouvir. Só no
   * desktop.
   */
  aoFurmarkDoClaude?(ouvinte: (arquivo: ArquivoAchado) => void): () => void;
}

export const PlataformaContexto = createContext<Plataforma | null>(null);

export function usePlataforma(): Plataforma {
  const p = useContext(PlataformaContexto);
  if (!p) throw new Error('PlataformaContexto sem valor');
  return p;
}
