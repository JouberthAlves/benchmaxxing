/**
 * Processo principal do app de desktop (v0.6.0): janela, segurança, banco e IPC. Adaptado do
 * modelo do Electron Forge 8 (template vite + typescript), sem o electron-squirrel-startup.
 */
import { app, BrowserWindow, ipcMain, Menu, shell, type IpcMainInvokeEvent } from 'electron';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import { migrarPerfil } from '../src/domain/perfil';
import type { Perfil } from '../src/domain/tipos';
import { abrirBanco, LIMITE_PERFIL_BYTES, lerPerfil, limparPerfil, migrar, salvarPerfil, VERSAO_BANCO } from './banco';
import { CANAIS } from './canais';
import { criarLog } from './log';

/** O mesmo `--bg` do tokens.css: a janela não pisca branco antes da página pintar. */
const COR_FUNDO = '#202020';
/** Código do Chromium pra carga cancelada por outra navegação (não é erro de verdade). */
const ERR_ABORTED = -3;

// Em desenvolvimento (`npm start`), outra pasta: banco, log e trava de instância única separados dos
// do zip (uma migração nova rodada no dev não chega ao banco de quem usa o app empacotado). Vem antes
// do log e do requestSingleInstanceLock, que dependem do userData.
if (!app.isPackaged) app.setPath('userData', path.join(app.getPath('appData'), 'Benchmaxxing-dev'));

const registrar = criarLog(path.join(app.getPath('userData'), 'logs', 'main.log'), os.homedir());

let janela: BrowserWindow | null = null;
/** null quando o banco não abriu (ou é de um app mais novo): o perfil fica só em memória. */
let banco: DatabaseSync | null = null;
/** Último perfil lido ou gravado; é o que vale quando o banco não está disponível. */
let perfilEmMemoria: Perfil | null = null;

/** Endereço da página do app, sem busca nem âncora (dev: servidor do Vite; empacotado: o index.html). */
function enderecoDaPagina(): string {
  if (MAIN_WINDOW_VITE_DEV_SERVER_URL) return semBuscaNemAncora(MAIN_WINDOW_VITE_DEV_SERVER_URL);
  return semBuscaNemAncora(pathToFileURL(caminhoDoIndex()).href);
}

function caminhoDoIndex(): string {
  return path.join(__dirname, `../renderer/${MAIN_WINDOW_VITE_NAME}/index.html`);
}

function semBuscaNemAncora(url: string): string {
  try {
    const u = new URL(url);
    u.search = '';
    u.hash = '';
    return u.href;
  } catch {
    return '';
  }
}

function ehAPropriaPagina(url: string): boolean {
  const alvo = semBuscaNemAncora(url);
  if (alvo === '') return false;
  const pagina = enderecoDaPagina();
  if (alvo === pagina) return true;
  // file:// no Windows: compara os caminhos (a codificação e a caixa da letra do disco podem variar).
  if (!alvo.startsWith('file:') || !pagina.startsWith('file:')) return false;
  try {
    const normalizar = (u: string) => path.resolve(fileURLToPath(u)).toLowerCase();
    return normalizar(alvo) === normalizar(pagina);
  } catch {
    return false;
  }
}

/** O pedido de IPC veio da janela principal, do quadro principal, na página do app? */
function veioDaJanelaPrincipal(evento: IpcMainInvokeEvent): boolean {
  if (!janela || janela.isDestroyed()) return false;
  if (evento.sender !== janela.webContents) return false;
  const quadro = evento.senderFrame;
  // Quadro de cima (sem pai), não um iframe, e na página do app.
  return quadro !== null && quadro.parent === null && ehAPropriaPagina(quadro.url);
}

function abrirOBanco(): void {
  const caminho = path.join(app.getPath('userData'), 'dados', 'benchmaxxing.db');
  let db: DatabaseSync | null = null;
  try {
    db = abrirBanco(caminho);
    const resultado = migrar(db);
    if (resultado.estado === 'banco-mais-novo') {
      registrar(
        `banco: user_version ${resultado.versao} maior que a conhecida (${VERSAO_BANCO}); não migra nem grava, perfil só em memória`,
      );
      db.close();
      return;
    }
    banco = db;
    registrar(
      resultado.versaoAntes === resultado.versao
        ? `banco: aberto (user_version ${resultado.versao})`
        : `banco: migrado de ${resultado.versaoAntes} para ${resultado.versao}`,
    );
  } catch (erro) {
    registrar('banco: falhou ao abrir; perfil só em memória', erro);
    try {
      db?.close();
    } catch {
      // Já fechado ou nunca aberto.
    }
    banco = null;
  }
}

function fecharOBanco(): void {
  if (!banco) return;
  try {
    banco.close();
    registrar('banco: fechado');
  } catch (erro) {
    registrar('banco: falhou ao fechar', erro);
  }
  banco = null;
}

function registrarIpc(): void {
  ipcMain.handle(CANAIS.lerPerfil, (evento) => {
    if (!veioDaJanelaPrincipal(evento)) {
      registrar('ipc: perfil:ler recusado (fora da janela principal)');
      throw new Error('Pedido recusado.');
    }
    if (perfilEmMemoria || !banco) return perfilEmMemoria;
    try {
      perfilEmMemoria = lerPerfil(banco);
    } catch (erro) {
      registrar('ipc: perfil:ler falhou', erro);
    }
    return perfilEmMemoria;
  });

  ipcMain.handle(CANAIS.salvarPerfil, (evento, dado: unknown) => {
    if (!veioDaJanelaPrincipal(evento)) {
      registrar('ipc: perfil:salvar recusado (fora da janela principal)');
      throw new Error('Pedido recusado.');
    }
    const conferido = migrarPerfil(dado);
    // Só os campos do Perfil seguem (o migrarPerfil mantém os desconhecidos), e com teto de tamanho.
    const perfil = conferido ? limparPerfil(conferido) : null;
    if (!perfil || JSON.stringify(perfil).length > LIMITE_PERFIL_BYTES) {
      registrar('ipc: perfil:salvar recusado (perfil inválido)');
      throw new Error('Perfil inválido.');
    }
    perfilEmMemoria = perfil;
    if (!banco) return;
    try {
      salvarPerfil(banco, perfil);
    } catch (erro) {
      registrar('ipc: perfil:salvar falhou; fica só em memória', erro);
      // Sem `cause` de propósito: o erro cru (com caminho do disco) não atravessa o IPC; ele fica no log.
      // eslint-disable-next-line preserve-caught-error
      throw new Error('Não deu pra salvar o perfil.');
    }
  });
}

function criarJanela(): void {
  const devTools = !app.isPackaged;
  janela = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 960,
    minHeight: 640,
    backgroundColor: COR_FUNDO,
    title: 'Benchmaxxing',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools,
    },
  });

  janela.once('ready-to-show', () => janela?.show());
  janela.on('closed', () => {
    janela = null;
  });

  const conteudo = janela.webContents;
  // Link que abriria janela nova: nunca abre no app; https vai pro navegador do sistema.
  conteudo.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:')) void shell.openExternal(url);
    return { action: 'deny' };
  });
  conteudo.on('will-navigate', (evento, url) => {
    if (!ehAPropriaPagina(url)) evento.preventDefault();
  });
  conteudo.on('did-fail-load', (_evento, codigo, descricao, _url, quadroPrincipal) => {
    // -3 (ERR_ABORTED) é carga trocada por outra (recarregar no meio), não falha.
    if (quadroPrincipal && codigo !== ERR_ABORTED) registrar(`janela: página não carregou (${codigo} ${descricao})`);
  });
  conteudo.on('preload-error', (_evento, _caminho, erro) => {
    registrar('janela: preload falhou', erro);
  });
  conteudo.on('render-process-gone', (_evento, detalhes) => {
    registrar(`janela: processo da página encerrou (${detalhes.reason}, código ${detalhes.exitCode})`);
  });
  if (devTools) {
    // Sem menu, o atalho padrão das DevTools some: em desenvolvimento, F12 ou Ctrl+Shift+I.
    conteudo.on('before-input-event', (_evento, tecla) => {
      const atalho = tecla.key === 'F12' || (tecla.control && tecla.shift && tecla.key.toLowerCase() === 'i');
      if (tecla.type === 'keyDown' && atalho) conteudo.toggleDevTools();
    });
  }

  // loadURL com o mesmo href de enderecoDaPagina(), não loadFile: o loadFile deixa um `%` do caminho
  // cru, o endereço do quadro deixa de bater e todo pedido de IPC seria recusado.
  const endereco = MAIN_WINDOW_VITE_DEV_SERVER_URL ? MAIN_WINDOW_VITE_DEV_SERVER_URL : pathToFileURL(caminhoDoIndex()).href;
  janela.loadURL(endereco).catch((erro: unknown) => {
    if ((erro as { errno?: number } | null)?.errno === ERR_ABORTED) return;
    registrar('janela: falhou ao carregar a página', erro);
  });
}

function iniciar(): void {
  app.setAppUserModelId('io.github.jouberthalves.benchmaxxing');

  app.on('second-instance', () => {
    if (!janela) return;
    if (janela.isMinimized()) janela.restore();
    janela.focus();
  });

  app.on('window-all-closed', () => {
    app.quit();
  });

  app.on('will-quit', () => {
    fecharOBanco();
  });

  void app.whenReady().then(() => {
    registrar(
      `app: iniciado (versão ${app.getVersion()}, Electron ${process.versions.electron}, Node ${process.versions.node}, ${app.isPackaged ? 'empacotado' : 'desenvolvimento'})`,
    );
    Menu.setApplicationMenu(null);
    // O banco abre antes da janela; se falhar, a janela abre do mesmo jeito.
    abrirOBanco();
    registrarIpc();
    criarJanela();
  });
}

// Uma instância só: a segunda abertura foca a janela que já existe e sai.
if (app.requestSingleInstanceLock()) iniciar();
else app.quit();
