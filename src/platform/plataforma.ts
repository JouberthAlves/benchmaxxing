import { createContext, useContext } from 'react';
import type { Perfil, Rodada, SpecsPerfil } from '../domain/tipos';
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
  /** Grava a rodada; no desktop, também copia os originais pra pasta dela (o navegador ignora os arquivos). */
  salvarRodada(rodada: Rodada, arquivos: ArquivoDaRodada[]): Promise<void>;
  /** Só as rodadas salvas (o exemplo vem do `verExemplo`, nunca daqui). */
  listarRodadas(): Promise<Rodada[]>;
  excluirRodada(id: string): Promise<void>;
  /** Abre a pasta da rodada no Explorador (só no desktop). */
  abrirPastaRodada?(id: string): Promise<void>;
  /** Perfil do usuário (iniciais, peças, jogos); null antes da primeira boas-vindas. */
  lerPerfil(): Promise<Perfil | null>;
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
}

export const PlataformaContexto = createContext<Plataforma | null>(null);

export function usePlataforma(): Plataforma {
  const p = useContext(PlataformaContexto);
  if (!p) throw new Error('PlataformaContexto sem valor');
  return p;
}
