/**
 * Processo principal do app de desktop (v0.6.0): janela, segurança, banco e IPC. Adaptado do
 * modelo do Electron Forge 8 (template vite + typescript), sem o electron-squirrel-startup.
 * v0.7.0: rodadas (pasta + banco), peças lidas do Windows e F11.
 * v0.8.0: tutoriais (site oficial, pasta do log, "Abrir a pasta") e a procura dos arquivos de hoje.
 * v0.9.1: o FurMark 2 rodando pelo app (caminhos e argumentos fixos, em benchs.ts) e o plano de
 * energia e o driver da GPU lidos do Windows (condicoes.ts).
 * v0.10.0: exportar o relatório (PDF por uma janela oculta com o app em modo relatório; .md pelo texto).
 * v0.11.0: o link das fontes do FPS estimado (só a lista fixa de domínios).
 * v0.12.0: a bateria Blender pelo app (status, download só depois do "sim", dispositivos e bateria, em
 * blender.ts), uma execução por vez, com o progresso por evento e a árvore do launcher morta ao fechar.
 */
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  shell,
  type IpcMainInvokeEvent,
  type OpenDialogOptions,
  type SaveDialogOptions,
} from 'electron';
import { writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import { migrarPerfil } from '../src/domain/perfil';
import { conferirRodada } from '../src/domain/rodada';
import { ERRO_FURMARK } from '../src/platform/ponte';
import type { Perfil } from '../src/domain/tipos';
import { ehFonteDeFps } from '../src/domain/fontesFps';
import { ehSiteOficial } from '../src/domain/sitesOficiais';
import { infoTema, temaDoPerfil } from '../src/domain/temas';
import type { FimExportar, LeituraDoPc, PastaPrograma, PedidoRelatorioPdf } from '../src/platform/ponte';
import {
  achadosConferidos,
  chaveDoCaminho,
  comPastaLogConferida,
  conferirCaminhoAchado,
  desdeDoPedido,
  ehPastaDeVerdade,
  formaDeCaminho,
  lerAchado,
  procurarAchados,
  resolverPastaLog,
  type LocaisProcura,
} from './arquivos';
import { acharFurmark, matarArvoreAgora, rodarFurmark } from './benchs';
import { criarCanaisBlender, registrarCanaisBlender, type CanaisBlender } from './blender';
import { abrirBanco, LIMITE_PERFIL_BYTES, lerPerfil, limparPerfil, migrar, salvarPerfil, VERSAO_BANCO } from './banco';
import { CANAIS } from './canais';
import { lerCondicoesDoPc } from './condicoes';
import {
  conferirPedidoPdf,
  conferirTextoMd,
  destinoDoDialogo,
  enderecoDoRelatorio,
  ERRO_JA_EXISTE,
  flagDeGravacao,
  MARGEM_PDF_POL,
  nomeSugerido,
  TEMPO_RELATORIO_MS,
  type DestinoRelatorio,
  type ExtensaoRelatorio,
} from './exportar';
import { criarLog } from './log';
import { lerPecasDoPc } from './pecas';
import { conferirArquivos, descreverErroFs, excluirRodada, listarRodadas, pastaDaRodada, salvarRodada } from './rodadas';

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
/** As peças do PC são lidas uma vez por abertura do app (o PowerShell leva alguns segundos). */
let leituraDoPc: Promise<LeituraDoPc> | null = null;

/**
 * v0.8.0: os arquivos que a procura devolveu nesta abertura do app (por `chaveDoCaminho`) e as pastas
 * em que ela procurou. O `arquivos:ler` e a cópia de um achado pra pasta da rodada só aceitam esses.
 */
const achadosPermitidos = new Set<string>();
const pastasDaProcura = new Set<string>();
/** v0.8.0: as pastas do log escolhidas no diálogo do sistema nesta abertura do app. */
const pastasEscolhidas = new Set<string>();
/** v0.9.1: o FurMark que o app abriu (um por vez); o abort fecha a árvore do processo. */
let furmarkRodando: AbortController | null = null;
/** O pid dele, pra matar a árvore de forma síncrona quando o app fecha. */
let pidFurmark: number | null = null;
/** v0.10.0: a janela oculta do relatório em PDF (uma por vez) e quem espera o sinal "pronto" dela. */
let janelaRelatorio: BrowserWindow | null = null;
let avisarPronto: ((ok: boolean) => void) | null = null;
/** v0.10.0: um "Exportar" por vez (o diálogo de salvar é modal na janela principal). */
let exportando = false;
/**
 * v0.12.0: os canais do Blender (uma execução do launcher por vez; guardam os pids pra matar a árvore
 * quando o app fecha). Nascem no `registrarIpcBlender`, com o userData já definido.
 */
let canaisBlender: CanaisBlender | null = null;

/** Pasta das rodadas: uma subpasta por rodada, com os originais e o resumo.json. */
function pastaDasRodadas(): string {
  return path.join(app.getPath('userData'), 'rodadas');
}

/** "Windows 11 Pro (10.0.26300)": `os.version()` e `os.release()`. */
function versaoDoWindows(): string | null {
  try {
    const nome = os.version().trim();
    const build = os.release().trim();
    return nome && build ? `${nome} (${build})` : nome || build || null;
  } catch {
    return null;
  }
}

function lerOPc(): Promise<LeituraDoPc> {
  leituraDoPc ??= lerPecasDoPc().then((lido) => {
    if (lido.ok) {
      for (const aviso of lido.avisos) registrar(aviso);
      registrar('pc: peças lidas');
      return { specs: lido.specs, windows: versaoDoWindows() };
    }
    registrar(`pc: leitura das peças falhou (${lido.falha})`);
    // Na próxima vez tenta de novo (o PowerShell pode ter só demorado).
    leituraDoPc = null;
    return { specs: null, windows: versaoDoWindows() };
  });
  return leituraDoPc;
}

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

/** v0.10.0: o pedido veio da janela oculta do relatório, do quadro principal, na página do app? */
function veioDaJanelaRelatorio(evento: IpcMainInvokeEvent): boolean {
  if (!janelaRelatorio || janelaRelatorio.isDestroyed()) return false;
  if (evento.sender !== janelaRelatorio.webContents) return false;
  const quadro = evento.senderFrame;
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

/**
 * Recusa o pedido que não veio da janela principal (registra só o nome do canal). `relatorio`: a
 * janela oculta do relatório também pode (só nos canais de leitura que o modo relatório usa).
 */
function conferirRemetente(evento: IpcMainInvokeEvent, canal: string, relatorio = false): void {
  if (veioDaJanelaPrincipal(evento)) return;
  if (relatorio && veioDaJanelaRelatorio(evento)) return;
  registrar(`ipc: ${canal} recusado (fora da janela principal)`);
  throw new Error('Pedido recusado.');
}

/** O banco das rodadas; sem ele, a rodada não tem onde ficar. */
function bancoDasRodadas(canal: string): DatabaseSync {
  if (banco) return banco;
  registrar(`ipc: ${canal} sem banco`);
  throw new Error('O banco não abriu: as rodadas não podem ser salvas agora.');
}

/** Id de rodada que chega do renderer: texto curto (a rodada mesmo é procurada no banco). */
function conferirId(id: unknown): string {
  if (typeof id !== 'string' || id === '' || id.length > 64) throw new Error('Rodada inválida.');
  return id;
}


function registrarIpcRodadas(): void {
  ipcMain.handle(CANAIS.listarRodadas, (evento) => {
    // v0.10.0: o relatório em PDF (janela oculta) lê as rodadas também.
    conferirRemetente(evento, 'rodadas:listar', true);
    if (!banco) return [];
    try {
      return listarRodadas(banco);
    } catch (erro) {
      registrar(`ipc: rodadas:listar falhou (${descreverErroFs(erro)})`);
      // eslint-disable-next-line preserve-caught-error
      throw new Error('Não deu pra ler as rodadas.');
    }
  });

  ipcMain.handle(CANAIS.salvarRodada, (evento, dado: unknown, arquivosDados: unknown) => {
    conferirRemetente(evento, 'rodadas:salvar');
    const rodada = conferirRodada(dado);
    if (!rodada) {
      registrar('ipc: rodadas:salvar recusado (rodada inválida)');
      throw new Error('Rodada inválida.');
    }
    // v0.8.0: o arquivo achado pela procura vem com o caminho (o preload marca `achado`): só vale um
    // caminho que a própria procura devolveu nesta abertura do app.
    if (!achadosConferidos(arquivosDados, achadosPermitidos, pastasDaProcura)) {
      registrar('ipc: rodadas:salvar recusado (achado fora da procura)');
      throw new Error('Um dos arquivos achados não veio da procura. Procure de novo ou solte o arquivo.');
    }
    const arquivos = conferirArquivos(arquivosDados);
    if (!arquivos) {
      registrar('ipc: rodadas:salvar recusado (arquivo inválido)');
      throw new Error('Um dos arquivos não pôde ser copiado (sumiu, é grande demais ou não é um arquivo comum).');
    }
    const db = bancoDasRodadas('rodadas:salvar');
    try {
      salvarRodada(db, pastaDasRodadas(), rodada, arquivos, app.getVersion());
      registrar(`rodada salva (${arquivos.length} ${arquivos.length === 1 ? 'arquivo' : 'arquivos'})`);
    } catch (erro) {
      // Só a etapa e o código do erro (EBUSY, EACCES…): a mensagem do fs traz o nome do arquivo e os caminhos.
      registrar(`ipc: rodadas:salvar falhou (${descreverErroFs(erro)})`);
      // Sem `cause`: o erro cru (com caminho do disco) não atravessa o IPC.
      // eslint-disable-next-line preserve-caught-error
      throw new Error('Não deu pra salvar a rodada.');
    }
  });

  ipcMain.handle(CANAIS.excluirRodada, (evento, dado: unknown) => {
    conferirRemetente(evento, 'rodadas:excluir');
    const id = conferirId(dado);
    const db = bancoDasRodadas('rodadas:excluir');
    try {
      excluirRodada(db, pastaDasRodadas(), id);
      registrar('rodada excluída');
    } catch (erro) {
      registrar(`ipc: rodadas:excluir falhou (${descreverErroFs(erro)})`);
      // eslint-disable-next-line preserve-caught-error
      throw new Error('Não deu pra excluir a rodada.');
    }
  });

  ipcMain.handle(CANAIS.abrirPastaRodada, async (evento, dado: unknown) => {
    conferirRemetente(evento, 'rodadas:abrirPasta');
    const id = conferirId(dado);
    const db = bancoDasRodadas('rodadas:abrirPasta');
    let pasta: string;
    try {
      pasta = pastaDaRodada(db, pastaDasRodadas(), id);
    } catch (erro) {
      registrar(`ipc: rodadas:abrirPasta recusado (${descreverErroFs(erro)})`);
      // eslint-disable-next-line preserve-caught-error
      throw new Error('Não deu pra abrir a pasta da rodada.');
    }
    const falha = await shell.openPath(pasta);
    if (falha) {
      registrar('ipc: rodadas:abrirPasta falhou');
      throw new Error('Não deu pra abrir a pasta da rodada.');
    }
  });

  ipcMain.handle(CANAIS.lerSpecsDoPc, (evento) => {
    conferirRemetente(evento, 'pc:lerSpecs');
    return lerOPc();
  });

  // v0.9.1: lido a cada pedido (o plano e o driver mudam com o app aberto). A GPU é a do perfil: o
  // renderer só pede. No log, só se cada um foi lido (sem o nome do plano nem a versão).
  ipcMain.handle(CANAIS.lerCondicoes, async (evento) => {
    conferirRemetente(evento, 'pc:lerCondicoes');
    const lidas = await lerCondicoesDoPc(perfilAtual()?.specs.gpu.nome ?? null);
    registrar(
      `pc: condições lidas (plano ${lidas.planoEnergia ? 'sim' : 'não'}, driver ${lidas.driverGpu ? 'sim' : 'não'})`,
    );
    return lidas;
  });
}

/** A pasta padrão do log do HWiNFO (e do texto do CrystalDiskMark): `Documentos\logs`. */
function pastaLogPadrao(): string {
  return path.join(app.getPath('documents'), 'logs');
}

/** O perfil que vale agora (o da memória, senão o do banco). */
function perfilAtual(): Perfil | null {
  if (perfilEmMemoria || !banco) return perfilEmMemoria;
  try {
    return lerPerfil(banco);
  } catch {
    return null;
  }
}

/**
 * A pasta do log é uma que a pessoa escolheu: no diálogo do sistema (nesta abertura do app) ou a que
 * já estava salva no perfil. O renderer não consegue apontar a procura (nem o `arquivos:ler`) pra
 * outra pasta do disco só mandando um caminho.
 */
function pastaLogConhecida(caminho: string): boolean {
  const chave = chaveDoCaminho(caminho);
  if (pastasEscolhidas.has(chave)) return true;
  const salva = perfilAtual()?.preparacao?.pastaLogHwinfo;
  return salva !== undefined && formaDeCaminho(salva) && chaveDoCaminho(salva) === chave;
}

/**
 * A pasta do log que veio do renderer: a escolhida (conhecida e existe), a padrão (nenhuma, ou uma
 * desconhecida), ou null quando a escolhida sumiu (não cai em silêncio na padrão).
 */
function pastaDoLog(dado: unknown): string | null {
  const r = resolverPastaLog(dado, pastaLogConhecida, ehPastaDeVerdade, pastaLogPadrao());
  if (r.tipo === 'padrao' && formaDeCaminho(dado)) {
    registrar('ipc: pasta do log fora das escolhidas; vale a padrão');
  }
  if (r.tipo === 'sumiu') registrar('ipc: a pasta do log escolhida não existe mais');
  return r.pasta;
}

/** Ao salvar o perfil: a pasta do log nova só vale se veio do diálogo (ou já estava salva). */
function comPastaLogDoDialogo(perfil: Perfil): Perfil {
  const conferido = comPastaLogConferida(perfil, perfilAtual()?.preparacao?.pastaLogHwinfo, pastaLogConhecida);
  if (conferido !== perfil) {
    registrar('ipc: perfil:salvar trocou a pasta do log por uma que não veio do diálogo; fica a anterior');
  }
  return conferido;
}

/** As pastas comuns de instalação do FurMark 2 (a do Program Files e as do %LOCALAPPDATA%). */
function pastasDoFurmark(): string[] {
  const programas = process.env.ProgramFiles ?? 'C:\\Program Files';
  const local = process.env.LOCALAPPDATA ?? path.join(os.homedir(), 'AppData', 'Local');
  return [
    path.join(programas, 'Geeks3D', 'FurMark2_x64'),
    path.join(local, 'Geeks3D', 'FurMark2_x64'),
    path.join(local, 'Programs', 'Geeks3D', 'FurMark2_x64'),
  ];
}

function pastaDoCyberpunk(): string {
  return path.join(app.getPath('documents'), 'CD Projekt Red', 'Cyberpunk 2077', 'benchmarkResults');
}

const PASTAS_PROGRAMA: readonly PastaPrograma[] = ['log', 'furmark', 'cyberpunk'];

function registrarIpcTutoriais(): void {
  ipcMain.handle(CANAIS.abrirSiteOficial, async (evento, url: unknown) => {
    conferirRemetente(evento, 'abrir:siteOficial');
    if (!ehSiteOficial(url)) {
      registrar('ipc: abrir:siteOficial recusado (fora da lista)');
      throw new Error('Este endereço não é de um site oficial da lista.');
    }
    try {
      await shell.openExternal(url);
    } catch {
      registrar('ipc: abrir:siteOficial falhou');
      throw new Error('Não deu pra abrir o navegador.');
    }
  });

  // v0.11.0: o artigo de uma fonte do FPS estimado. Só https de um domínio da lista fixa
  // (src/domain/fontesFps.ts); o endereço não vai pro log.
  ipcMain.handle(CANAIS.abrirFonteFps, async (evento, url: unknown) => {
    conferirRemetente(evento, 'abrir:fonteFps');
    if (!ehFonteDeFps(url)) {
      registrar('ipc: abrir:fonteFps recusado (fora da lista)');
      throw new Error('Este endereço não é de uma fonte da lista.');
    }
    try {
      await shell.openExternal(url);
    } catch {
      registrar('ipc: abrir:fonteFps falhou');
      throw new Error('Não deu pra abrir o navegador.');
    }
  });

  ipcMain.handle(CANAIS.escolherPasta, async (evento, atual: unknown) => {
    conferirRemetente(evento, 'dialog:escolherPasta');
    const padrao = pastaLogPadrao();
    const inicio =
      formaDeCaminho(atual) && ehPastaDeVerdade(atual)
        ? atual
        : ehPastaDeVerdade(padrao)
          ? padrao
          : app.getPath('documents');
    const opcoes: OpenDialogOptions = {
      title: 'Pasta do log do HWiNFO',
      defaultPath: inicio,
      properties: ['openDirectory', 'createDirectory', 'dontAddToRecent'],
    };
    const resultado = janela ? await dialog.showOpenDialog(janela, opcoes) : await dialog.showOpenDialog(opcoes);
    const escolhida = resultado.canceled ? undefined : resultado.filePaths[0];
    if (!escolhida) return null;
    if (!formaDeCaminho(escolhida) || !ehPastaDeVerdade(escolhida)) {
      registrar('ipc: dialog:escolherPasta recusou a pasta (rede, link ou caminho longo)');
      throw new Error('Escolha uma pasta deste PC (não de rede nem um atalho).');
    }
    const resolvida = path.resolve(escolhida);
    pastasEscolhidas.add(chaveDoCaminho(resolvida));
    return resolvida;
  });

  ipcMain.handle(CANAIS.procurarArquivos, async (evento, pedido: unknown) => {
    conferirRemetente(evento, 'arquivos:procurar');
    const { desde, pastaLog } = (typeof pedido === 'object' && pedido !== null ? pedido : {}) as Record<string, unknown>;
    const locais: LocaisProcura = {
      log: pastaDoLog(pastaLog),
      furmark: pastasDoFurmark(),
      cyberpunk: pastaDoCyberpunk(),
      documentos: app.getPath('documents'),
    };
    try {
      const grupos = await procurarAchados(locais, desdeDoPedido(desde, Date.now()));
      for (const pasta of [locais.log, ...locais.furmark, locais.cyberpunk]) if (pasta) pastasDaProcura.add(pasta);
      for (const g of grupos) for (const a of g.arquivos) achadosPermitidos.add(chaveDoCaminho(a.caminho));
      const total = grupos.reduce((n, g) => n + g.arquivos.length, 0);
      registrar(`arquivos: a procura achou ${total} ${total === 1 ? 'arquivo' : 'arquivos'}`);
      return grupos;
    } catch (erro) {
      registrar(`ipc: arquivos:procurar falhou (${descreverErroFs(erro)})`);
      // eslint-disable-next-line preserve-caught-error
      throw new Error('Não deu pra procurar os arquivos.');
    }
  });

  ipcMain.handle(CANAIS.lerArquivoAchado, async (evento, caminho: unknown) => {
    conferirRemetente(evento, 'arquivos:ler');
    const conferido = conferirCaminhoAchado(caminho, achadosPermitidos, pastasDaProcura);
    if (!conferido) {
      registrar('ipc: arquivos:ler recusado (caminho fora da procura)');
      throw new Error('Este arquivo não veio da procura.');
    }
    try {
      return await lerAchado(conferido);
    } catch (erro) {
      registrar(`ipc: arquivos:ler falhou (${descreverErroFs(erro)})`);
      // eslint-disable-next-line preserve-caught-error
      throw new Error('Não deu pra ler o arquivo (sumiu, mudou ou passa de 100 MB).');
    }
  });

  ipcMain.handle(CANAIS.abrirPastaDoPrograma, async (evento, qual: unknown, pastaLog: unknown) => {
    conferirRemetente(evento, 'pastas:abrir');
    if (!PASTAS_PROGRAMA.includes(qual as PastaPrograma)) throw new Error('Pasta desconhecida.');
    // A pasta do log escolhida que sumiu não vira a padrão: o renderer avisa que ela não existe.
    const log = qual === 'log' ? pastaDoLog(pastaLog) : null;
    const candidatas = qual === 'log' ? (log ? [log] : []) : qual === 'furmark' ? pastasDoFurmark() : [pastaDoCyberpunk()];
    const pasta = candidatas.find(ehPastaDeVerdade);
    if (!pasta) throw new Error('A pasta ainda não existe neste PC.');
    const falha = await shell.openPath(pasta);
    if (falha) {
      registrar('ipc: pastas:abrir falhou');
      throw new Error('Não deu pra abrir a pasta.');
    }
  });
}

/**
 * v0.9.1: o FurMark 2 rodando pelo app. O renderer só manda o comando: o caminho sai da lista fixa
 * (benchs.ts) e os argumentos são fixos. Concluído, o `_scores.csv` vira um arquivo achado (o
 * `arquivos:ler` e o salvar da rodada aceitam esse caminho, como os da procura).
 */
function registrarIpcBenchs(): void {
  ipcMain.handle(CANAIS.furmarkStatus, (evento) => {
    conferirRemetente(evento, 'bench:furmarkStatus');
    const caminho = acharFurmark();
    return { instalado: caminho !== null, caminho };
  });

  ipcMain.handle(CANAIS.rodarFurmark, async (evento) => {
    conferirRemetente(evento, 'bench:rodarFurmark');
    if (furmarkRodando) {
      registrar('ipc: bench:rodarFurmark recusado (já tem um rodando)');
      return { ok: false, erro: 'O FurMark já está rodando.' };
    }
    const controle = new AbortController();
    furmarkRodando = controle;
    registrar('bench: FurMark 2 aberto pelo app');
    try {
      const r = await rodarFurmark(acharFurmark(), {
        sinal: controle.signal,
        aoAbrir: (filho) => {
          pidFurmark = filho.pid ?? null;
        },
      });
      if (r.ok) {
        achadosPermitidos.add(chaveDoCaminho(r.arquivo.caminho));
        pastasDaProcura.add(path.dirname(r.arquivo.caminho));
        registrar('bench: FurMark 2 concluído');
        return { ok: true, arquivo: r.arquivo };
      }
      registrar(`bench: FurMark 2 terminou sem pontuação nova (${r.motivo})`);
      if (r.motivo === 'cancelado') return { ok: false, cancelado: true };
      if (r.motivo === 'sem-furmark') return { ok: false, erro: 'O FurMark 2 não foi encontrado neste PC.' };
      return { ok: false, erro: ERRO_FURMARK };
    } catch (erro) {
      registrar(`ipc: bench:rodarFurmark falhou (${descreverErroFs(erro)})`);
      return { ok: false, erro: ERRO_FURMARK };
    } finally {
      furmarkRodando = null;
      pidFurmark = null;
    }
  });

  ipcMain.handle(CANAIS.cancelarFurmark, (evento) => {
    conferirRemetente(evento, 'bench:cancelarFurmark');
    furmarkRodando?.abort();
  });
}

/**
 * v0.12.0: a bateria Blender rodando pelo app. Os 5 canais ficam em blender.ts (testados com falsos),
 * cada um com a `conferirRemetente` daqui. O renderer só manda o comando, o nome da placa de vídeo do
 * perfil (só pra achar na lista do launcher) e o plano (conferidos lá; o nome da placa do plano passa
 * pelas regras do `argsBenchmark`); caminho, endereço e argumentos saem de blender.ts. Uma execução por
 * vez; o progresso vai por evento pra quem pediu; cada cena é lida no processo principal (a tela nunca
 * recebe o stdout cru). Nenhum argumento manda resultado pro Open Data.
 */
function registrarIpcBlender(): void {
  const blender = criarCanaisBlender({ userData: app.getPath('userData'), registrar });
  canaisBlender = blender;
  registrarCanaisBlender(ipcMain, conferirRemetente, blender, registrar);
}

/** v0.10.0: o diálogo de salvar do relatório, na pasta Documentos com o nome sugerido; null = cancelou. */
async function escolherDestino(extensao: ExtensaoRelatorio): Promise<DestinoRelatorio | null> {
  const opcoes: SaveDialogOptions = {
    title: extensao === 'pdf' ? 'Salvar o relatório em PDF' : 'Salvar o arquivo .md para IA',
    defaultPath: path.join(app.getPath('documents'), nomeSugerido(extensao, new Date())),
    filters: [extensao === 'pdf' ? { name: 'PDF', extensions: ['pdf'] } : { name: 'Markdown', extensions: ['md'] }],
    properties: ['createDirectory', 'showOverwriteConfirmation', 'dontAddToRecent'],
  };
  const r = janela ? await dialog.showSaveDialog(janela, opcoes) : await dialog.showSaveDialog(opcoes);
  if (r.canceled || !r.filePath) return null;
  return destinoDoDialogo(r.filePath, extensao);
}

/**
 * v0.10.0: o PDF da rodada. Uma janela oculta abre o app em modo relatório (`?relatorio=<id>`), com o
 * mesmo preload e a mesma segurança da principal; o renderer desenha o relatório e manda "pronto";
 * aí sai o `printToPDF` (A4, com fundo, margens de 14 mm). A janela fecha no fim, dando certo ou não.
 */
async function gerarPdf(pedido: PedidoRelatorioPdf): Promise<Buffer> {
  const oculta = new BrowserWindow({
    show: false,
    // A largura da folha A4 em px (96 dpi): o relatório desenha os gráficos já no tamanho do papel.
    width: 794,
    height: 1123,
    backgroundColor: '#ffffff',
    title: 'Benchmaxxing · relatório',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      devTools: false,
      // Oculta, ela continua desenhando (o relatório espera as fontes e um quadro antes do "pronto").
      backgroundThrottling: false,
    },
  });
  janelaRelatorio = oculta;
  const conteudo = oculta.webContents;
  conteudo.setWindowOpenHandler(() => ({ action: 'deny' }));
  conteudo.on('will-navigate', (evento) => evento.preventDefault());
  let tempo: NodeJS.Timeout | undefined;
  try {
    // Um prazo só para as três etapas (carregar, "pronto" e imprimir): se uma delas pendurar, o
    // `finally` roda do mesmo jeito (a janela some e o "Exportar" volta a funcionar).
    const esgotou = new Promise<never>((_, rejeitar) => {
      tempo = setTimeout(() => rejeitar(new Error('tempo esgotado')), TEMPO_RELATORIO_MS);
    });
    esgotou.catch(() => undefined);
    const pronto = new Promise<boolean>((resolver) => {
      avisarPronto = resolver;
    });
    const pagina = MAIN_WINDOW_VITE_DEV_SERVER_URL ? MAIN_WINDOW_VITE_DEV_SERVER_URL : pathToFileURL(caminhoDoIndex()).href;
    const carregou = oculta.loadURL(enderecoDoRelatorio(pagina, pedido));
    carregou.catch(() => undefined);
    await Promise.race([carregou, esgotou]);
    if (!(await Promise.race([pronto, esgotou]))) throw new Error('o relatório não ficou pronto');
    const margem = MARGEM_PDF_POL;
    const pdf = conteudo.printToPDF({
      pageSize: 'A4',
      printBackground: true,
      margins: { top: margem, bottom: margem, left: margem, right: margem },
    });
    pdf.catch(() => undefined);
    return await Promise.race([pdf, esgotou]);
  } finally {
    if (tempo) clearTimeout(tempo);
    avisarPronto = null;
    janelaRelatorio = null;
    if (!oculta.isDestroyed()) oculta.destroy();
  }
}

function registrarIpcExportar(): void {
  ipcMain.handle(CANAIS.exportarPdf, async (evento, dado: unknown): Promise<FimExportar> => {
    conferirRemetente(evento, 'exportar:pdf');
    const pedido = conferirPedidoPdf(dado);
    if (!pedido) {
      registrar('ipc: exportar:pdf recusado (pedido inválido)');
      throw new Error('Pedido de relatório inválido.');
    }
    if (exportando) return { ok: false, erro: 'Já tem um relatório sendo exportado.' };
    exportando = true;
    try {
      let pdf: Buffer;
      try {
        pdf = await gerarPdf(pedido);
      } catch (erro) {
        registrar(`exportar: PDF não gerou (${erro instanceof Error ? erro.message : 'erro'})`);
        return { ok: false, erro: 'Não deu pra gerar o PDF. Tente de novo.' };
      }
      const destino = await escolherDestino('pdf');
      if (!destino) return { ok: false, cancelado: true };
      try {
        await writeFile(destino.caminho, pdf, { flag: flagDeGravacao(destino) });
      } catch (erro) {
        if ((erro as NodeJS.ErrnoException | null)?.code === 'EEXIST') return { ok: false, erro: ERRO_JA_EXISTE };
        registrar(`exportar: PDF não gravou (${descreverErroFs(erro)})`);
        return { ok: false, erro: 'Não deu pra salvar o PDF nessa pasta.' };
      }
      registrar('exportar: PDF salvo');
      return { ok: true };
    } finally {
      exportando = false;
    }
  });

  ipcMain.handle(CANAIS.exportarMd, async (evento, dado: unknown): Promise<FimExportar> => {
    conferirRemetente(evento, 'exportar:md');
    const texto = conferirTextoMd(dado);
    if (texto === null) {
      registrar('ipc: exportar:md recusado (texto inválido ou grande demais)');
      throw new Error('Texto do relatório inválido.');
    }
    if (exportando) return { ok: false, erro: 'Já tem um relatório sendo exportado.' };
    exportando = true;
    try {
      const destino = await escolherDestino('md');
      if (!destino) return { ok: false, cancelado: true };
      try {
        await writeFile(destino.caminho, texto, { encoding: 'utf8', flag: flagDeGravacao(destino) });
      } catch (erro) {
        if ((erro as NodeJS.ErrnoException | null)?.code === 'EEXIST') return { ok: false, erro: ERRO_JA_EXISTE };
        registrar(`exportar: .md não gravou (${descreverErroFs(erro)})`);
        return { ok: false, erro: 'Não deu pra salvar o arquivo nessa pasta.' };
      }
      registrar('exportar: .md salvo');
      return { ok: true };
    } finally {
      exportando = false;
    }
  });

  // Só a janela oculta do relatório manda "pronto" (a principal não tem o que avisar aqui).
  ipcMain.handle(CANAIS.relatorioPronto, (evento, ok: unknown) => {
    if (!veioDaJanelaRelatorio(evento)) {
      registrar('ipc: exportar:pronto recusado (fora da janela do relatório)');
      throw new Error('Pedido recusado.');
    }
    avisarPronto?.(ok === true);
  });
}

function registrarIpc(): void {
  registrarIpcRodadas();
  registrarIpcTutoriais();
  registrarIpcBenchs();
  registrarIpcBlender();
  registrarIpcExportar();
  ipcMain.handle(CANAIS.lerPerfil, (evento) => {
    // v0.10.0: o relatório em PDF (janela oculta) lê o perfil também (peças e iniciais).
    conferirRemetente(evento, 'perfil:ler', true);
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
    // v0.8.0: a pasta do log só muda pelo diálogo do sistema.
    const perfil = conferido ? comPastaLogDoDialogo(limparPerfil(conferido)) : null;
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
    // A janela nasce no --bg do tema salvo (v0.10.0): não pisca outra cor antes da página pintar
    // (quem usa o Claro não vê um quadro escuro antes).
    backgroundColor: infoTema(temaDoPerfil(perfilAtual() ?? {})).fundo,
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
  // Sem menu, os atalhos padrão somem. F11 liga e desliga a tela cheia; Esc sai dela só quando ela
  // está ligada (fora dela, o Esc segue pra página, que fecha os diálogos com ele). Sem Ctrl+R: o
  // recarregar perderia o rascunho da rodada. Em desenvolvimento, F12 ou Ctrl+Shift+I abrem as DevTools.
  conteudo.on('before-input-event', (evento, tecla) => {
    if (tecla.type !== 'keyDown' || !janela) return;
    const semModificador = !tecla.control && !tecla.alt && !tecla.shift && !tecla.meta;
    if (tecla.key === 'F11' && semModificador) {
      evento.preventDefault();
      if (!tecla.isAutoRepeat) janela.setFullScreen(!janela.isFullScreen());
      return;
    }
    if (tecla.key === 'Escape' && semModificador && janela.isFullScreen()) {
      evento.preventDefault();
      janela.setFullScreen(false);
      return;
    }
    const atalhoDevTools = tecla.key === 'F12' || (tecla.control && tecla.shift && tecla.key.toLowerCase() === 'i');
    if (devTools && atalhoDevTools) conteudo.toggleDevTools();
  });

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
    // O FurMark que o app abriu não fica aberto depois que o app fecha. O taskkill espera aqui: um
    // assíncrono morreria junto com o app antes de percorrer a árvore (os filhos do FurMark saem do
    // job do processo e não morrem sozinhos).
    if (pidFurmark !== null) matarArvoreAgora(pidFurmark);
    furmarkRodando?.abort();
    // v0.12.0: o mesmo com o launcher do Blender (e o blender.exe que ele abre) e o download em andamento.
    canaisBlender?.encerrar();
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
