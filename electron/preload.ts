/**
 * Preload do app de desktop (v0.6.0; rodadas e peças na v0.7.0; arquivos achados, pastas e sites na
 * v0.8.0; o FurMark 2 rodando pelo app e as condições lidas do Windows na v0.9.1; exportar na v0.10.0;
 * o link das fontes do FPS estimado na v0.11.0; a bateria Blender na v0.12.0; as dicas com IA na
 * v0.14.0; o MCP local na v1.4.0; o resultado do FurMark pedido pelo Claude na v1.5.0). Expõe só
 * `window.benchmaxxing`; cada método é um `ipcRenderer.invoke`, menos o `aoProgressoBlender` e o
 * `aoFurmarkDoClaude`, que ouvem um evento e repassam só o dado. O `ipcRenderer` em si nunca vai pra página. Com `sandbox`,
 * o `File` não tem `.path`: o caminho de cada arquivo solto sai daqui, pelo `webUtils`.
 */
import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron';
import type { PonteBenchmaxxing } from '../src/platform/ponte';
import { CANAIS } from './canais';

/** O mesmo teto do processo principal (`MAX_ARQUIVOS` em rodadas.ts). */
const MAX_ARQUIVOS = 20;

/**
 * Troca cada `File` pelo caminho no disco. Não confia na forma do que vem da página: só um array de
 * verdade (um objeto com `map` próprio seria chamado como função da página), percorrido aqui, e o
 * caminho sai só do `webUtils.getPathForFile` (que lança pra quem não é `File`). File criado em
 * memória (caminho vazio) é recusado aqui mesmo. v0.8.0: o arquivo achado pela procura vem com o
 * caminho (`caminhoAchado`) e segue marcado como `achado`: o processo principal só aceita os
 * caminhos que ele mesmo devolveu na procura.
 */
function caminhosDosArquivos(arquivos: unknown): { chave: string; caminho: string; achado?: true }[] {
  if (!Array.isArray(arquivos) || arquivos.length > MAX_ARQUIVOS) throw new Error('Lista de arquivos inválida.');
  const saida: { chave: string; caminho: string; achado?: true }[] = [];
  for (let i = 0; i < arquivos.length; i++) {
    const item: unknown = arquivos[i];
    if (typeof item !== 'object' || item === null) throw new Error('Arquivo inválido.');
    const { chave, arquivo, caminhoAchado } = item as { chave?: unknown; arquivo?: unknown; caminhoAchado?: unknown };
    if (typeof chave !== 'string') throw new Error('Arquivo inválido.');
    if (caminhoAchado !== undefined) {
      if (typeof caminhoAchado !== 'string' || caminhoAchado === '') throw new Error('Arquivo inválido.');
      saida.push({ chave, caminho: caminhoAchado, achado: true });
      continue;
    }
    // Sem `instanceof File` aqui (o File chega de outro mundo JS): o próprio getPathForFile recusa o resto.
    const caminho = webUtils.getPathForFile(arquivo as File);
    if (typeof caminho !== 'string' || caminho === '') {
      throw new Error('Um dos arquivos não veio do disco (solte o arquivo de novo a partir da pasta dele).');
    }
    saida.push({ chave, caminho });
  }
  return saida;
}

const ponte: PonteBenchmaxxing = {
  lerPerfil: () => ipcRenderer.invoke(CANAIS.lerPerfil),
  salvarPerfil: (p) => ipcRenderer.invoke(CANAIS.salvarPerfil, p),
  listarRodadas: () => ipcRenderer.invoke(CANAIS.listarRodadas),
  salvarRodada: (rodada, arquivos) => ipcRenderer.invoke(CANAIS.salvarRodada, rodada, caminhosDosArquivos(arquivos)),
  excluirRodada: (id) => ipcRenderer.invoke(CANAIS.excluirRodada, id),
  // v0.14.0
  atualizarRodada: (rodada) => ipcRenderer.invoke(CANAIS.atualizarRodada, rodada),
  abrirPastaRodada: (id) => ipcRenderer.invoke(CANAIS.abrirPastaRodada, id),
  lerSpecsDoPc: () => ipcRenderer.invoke(CANAIS.lerSpecsDoPc),
  abrirSiteOficial: (url) => ipcRenderer.invoke(CANAIS.abrirSiteOficial, url),
  escolherPasta: (atual) => ipcRenderer.invoke(CANAIS.escolherPasta, atual),
  procurarArquivos: (pedido) => ipcRenderer.invoke(CANAIS.procurarArquivos, pedido),
  lerArquivoAchado: (caminho) => ipcRenderer.invoke(CANAIS.lerArquivoAchado, caminho),
  abrirPastaDoPrograma: (qual, pastaLog) => ipcRenderer.invoke(CANAIS.abrirPastaDoPrograma, qual, pastaLog),
  // v0.9.1: só o comando vai; caminho e argumentos do FurMark saem do processo principal.
  furmarkStatus: () => ipcRenderer.invoke(CANAIS.furmarkStatus),
  rodarFurmark: () => ipcRenderer.invoke(CANAIS.rodarFurmark),
  cancelarFurmark: () => ipcRenderer.invoke(CANAIS.cancelarFurmark),
  // v0.9.1: só o pedido vai; a GPU (do perfil) e os comandos saem do processo principal.
  lerCondicoes: () => ipcRenderer.invoke(CANAIS.lerCondicoes),
  // v0.10.0: só a rodada e a marca de exemplo vão (o texto, no .md); nunca um caminho. O lugar do
  // arquivo sai do diálogo de salvar, no processo principal.
  exportarPdf: (pedido) => ipcRenderer.invoke(CANAIS.exportarPdf, pedido),
  exportarMd: (texto) => ipcRenderer.invoke(CANAIS.exportarMd, texto),
  relatorioPronto: (ok) => ipcRenderer.invoke(CANAIS.relatorioPronto, ok === true),
  // v0.11.0: só o endereço vai; o processo principal só abre os domínios da lista fixa.
  abrirFonteFps: (url) => ipcRenderer.invoke(CANAIS.abrirFonteFps, url),
  // v0.12.0: a bateria Blender. Só vai o comando, o nome da placa do perfil e o plano (o processo
  // principal confere os dois); caminho, endereço e argumentos saem de lá.
  blenderStatus: () => ipcRenderer.invoke(CANAIS.blenderStatus),
  blenderBaixar: () => ipcRenderer.invoke(CANAIS.blenderBaixar),
  blenderDispositivos: (nomeGpu) => ipcRenderer.invoke(CANAIS.blenderDispositivos, nomeGpu),
  blenderRodar: (plano) => ipcRenderer.invoke(CANAIS.blenderRodar, plano),
  blenderCancelar: () => ipcRenderer.invoke(CANAIS.blenderCancelar),
  // O progresso chega por evento: a página recebe só o dado (o evento do IPC traz o `ipcRenderer`).
  aoProgressoBlender: (ouvinte) => {
    if (typeof ouvinte !== 'function') throw new Error('Ouvinte inválido.');
    const repassar = (_evento: IpcRendererEvent, progresso: unknown) => ouvinte(progresso);
    ipcRenderer.on(CANAIS.blenderProgresso, repassar);
    return () => {
      ipcRenderer.removeListener(CANAIS.blenderProgresso, repassar);
    };
  },
  // v0.14.0: as dicas com IA. A chave só vai (no salvar), nunca volta; o contexto é conferido de novo
  // no processo principal, que monta o pedido e fala com a API. v0.15.0: o provedor vai primeiro.
  iaStatus: () => ipcRenderer.invoke(CANAIS.iaStatus),
  iaSalvarChave: (provedor, chave) => ipcRenderer.invoke(CANAIS.iaSalvarChave, provedor, chave),
  iaRemoverChave: (provedor) => ipcRenderer.invoke(CANAIS.iaRemoverChave, provedor),
  iaTestarChave: (provedor) => ipcRenderer.invoke(CANAIS.iaTestarChave, provedor),
  iaPedirDicas: (provedor, contexto) => ipcRenderer.invoke(CANAIS.iaPedirDicas, provedor, contexto),
  iaCancelar: () => ipcRenderer.invoke(CANAIS.iaCancelar),
  // v1.4.0: o MCP local. Só o pedido vai: o caminho do servidor e da extensão sai do processo principal.
  infoMcp: () => ipcRenderer.invoke(CANAIS.mcpInfo),
  abrirExtensaoClaude: () => ipcRenderer.invoke(CANAIS.mcpAbrirExtensao),
  // v1.5.0: o FurMark pedido pelo Claude terminou com pontuação. Como o progresso do Blender: a página
  // recebe só o dado (o `_scores.csv` no formato de um arquivo achado), nunca o evento do IPC.
  aoFurmarkDoClaude: (ouvinte) => {
    if (typeof ouvinte !== 'function') throw new Error('Ouvinte inválido.');
    const repassar = (_evento: IpcRendererEvent, arquivo: unknown) => ouvinte(arquivo);
    ipcRenderer.on(CANAIS.mcpFurmarkConcluido, repassar);
    return () => {
      ipcRenderer.removeListener(CANAIS.mcpFurmarkConcluido, repassar);
    };
  },
};

contextBridge.exposeInMainWorld('benchmaxxing', ponte);
