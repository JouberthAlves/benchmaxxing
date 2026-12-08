/**
 * Preload do app de desktop (v0.6.0; rodadas e peças na v0.7.0; arquivos achados, pastas e sites na
 * v0.8.0). Expõe só `window.benchmaxxing`;
 * cada método é um `ipcRenderer.invoke`. O `ipcRenderer` em si nunca vai pra página. Com `sandbox`,
 * o `File` não tem `.path`: o caminho de cada arquivo solto sai daqui, pelo `webUtils`.
 */
import { contextBridge, ipcRenderer, webUtils } from 'electron';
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
  abrirPastaRodada: (id) => ipcRenderer.invoke(CANAIS.abrirPastaRodada, id),
  lerSpecsDoPc: () => ipcRenderer.invoke(CANAIS.lerSpecsDoPc),
  abrirSiteOficial: (url) => ipcRenderer.invoke(CANAIS.abrirSiteOficial, url),
  escolherPasta: (atual) => ipcRenderer.invoke(CANAIS.escolherPasta, atual),
  procurarArquivos: (pedido) => ipcRenderer.invoke(CANAIS.procurarArquivos, pedido),
  lerArquivoAchado: (caminho) => ipcRenderer.invoke(CANAIS.lerArquivoAchado, caminho),
  abrirPastaDoPrograma: (qual, pastaLog) => ipcRenderer.invoke(CANAIS.abrirPastaDoPrograma, qual, pastaLog),
  estadoBenchs: () => ipcRenderer.invoke(CANAIS.estadoBenchs),
  baixarBlender: () => ipcRenderer.invoke(CANAIS.baixarBlender),
  executarBench: (id) => ipcRenderer.invoke(CANAIS.executarBench, id),
  cancelarBench: () => ipcRenderer.invoke(CANAIS.cancelarBench),
  // Só o dado vai pra página (o `event` do Electron não sai daqui).
  aoProgressoBench: (aviso) => {
    const ouvinte = (_evento: unknown, p: unknown) => aviso(p);
    ipcRenderer.on(CANAIS.progressoBench, ouvinte);
    return () => {
      ipcRenderer.removeListener(CANAIS.progressoBench, ouvinte);
    };
  },
};

contextBridge.exposeInMainWorld('benchmaxxing', ponte);
