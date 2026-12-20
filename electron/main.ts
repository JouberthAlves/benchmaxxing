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
 * v0.13.0: as decisões da seção 7 (remetente, página, janelas novas, navegação) foram pra guardas.ts,
 * com teste; o zoom pelo teclado e pela roda (WCAG 1.4.4); o diálogo da pasta do log só abre numa pasta
 * conhecida; os limites do perfil e da rodada ao salvar.
 * v0.14.0: as dicas com IA (ia.ts): a chave cifrada pelo safeStorage na pasta do app, o pedido pelo SDK
 * oficial, um por vez, cancelado ao fechar.
 * v0.15.0: três provedores das dicas (Anthropic, OpenAI e Google Gemini), cada um com a sua chave e o
 * seu SDK oficial (iaAnthropic.ts, iaOpenai.ts, iaGoogle.ts); um pedido por vez entre todos.
 * v1.4.0: o MCP local (mcp.ts): o resumo pro servidor MCP gravado ao abrir e a cada perfil ou rodada
 * salva, e os canais do cartão "Claude (MCP)" (o servidor e a extensão existem? abrir a extensão).
 * v1.5.0: o MCP que conduz a bateria: o named pipe da ponte (ponteMcp.ts, com o `ponte.json` apagado ao
 * fechar) e o condutor (bateriaMcp.ts): só o FurMark 2, com a chave do perfil, a janela de confirmação
 * nativa e a parada por temperatura pelo log do HWiNFO (hwinfoLog.ts). O FurMark pedido pelo Claude e o
 * do botão "Rodar pelo app" dividem a mesma vez (um por vez).
 */
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  safeStorage,
  shell,
  type IpcMainInvokeEvent,
  type OpenDialogOptions,
  type SaveDialogOptions,
} from 'electron';
import { writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import { PASTA_MCP } from '../src/domain/mcp/resumo';
import { migrarPerfil, perfilNosLimites } from '../src/domain/perfil';
import { conferirRodada, rodadaNosLimites } from '../src/domain/rodada';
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
import { acharFurmark, matarArvoreAgora, rodarFurmark, type ResultadoFurmark, type ScoresDoFurmark } from './benchs';
import { confirmarNaJanela, criarBateriaMcp, type BateriaMcp } from './bateriaMcp';
import { criarCanaisBlender, registrarCanaisBlender, type CanaisBlender } from './blender';
import {
  abrirBanco,
  ARQUIVO_BANCO,
  LIMITE_PERFIL_BYTES,
  lerPerfil,
  limparPerfil,
  migrar,
  PASTA_BANCO,
  salvarPerfil,
  VERSAO_BANCO,
} from './banco';
import { CANAIS } from './canais';
import { lerCondicoesDoPc } from './condicoes';
import { criarCanaisIa, PASTA_IA, registrarCanaisIa, type CanaisIa } from './ia';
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
import {
  abrirNoNavegador,
  acaoDeZoom,
  origemDoPedido,
  pastaInicialDoDialogo,
  podeChamar,
  podeNavegar,
  PREFIXO_CANAL,
  proximoZoom,
  semBuscaNemAncora,
  type AcaoZoom,
} from './guardas';
import { verLogHwinfo } from './hwinfoLog';
import { criarLog } from './log';
import { caminhosMcp, ehArquivo, gravarResumoMcp, infoMcp, textoResumoMcp } from './mcp';
import { lerPecasDoPc } from './pecas';
import { abrirPonte, type PonteAberta } from './ponteMcp';
import {
  atualizarRodada,
  conferirArquivos,
  descreverErroFs,
  excluirRodada,
  listarRodadas,
  PASTA_RODADAS,
  pastaDaRodada,
  salvarRodada,
} from './rodadas';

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
/** v0.14.0: os canais da IA (um pedido por vez); nascem no `registrarIpcIa`, com o userData já definido. */
let canaisIa: CanaisIa | null = null;
/** v1.5.0: o condutor da bateria pelo Claude e o pipe da ponte (null até abrir, ou se não abriu). */
let bateriaMcp: BateriaMcp | null = null;
let ponteMcp: PonteAberta | null = null;

/** Pasta das rodadas: uma subpasta por rodada, com os originais e o resumo.json. */
function pastaDasRodadas(): string {
  return path.join(app.getPath('userData'), PASTA_RODADAS);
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

/** De qual janela do app veio o pedido de IPC (v0.13.0: a decisão é a `origemDoPedido`, testada). */
function origem(evento: IpcMainInvokeEvent) {
  return origemDoPedido(evento, janela, janelaRelatorio, enderecoDaPagina());
}

function abrirOBanco(): void {
  const caminho = path.join(app.getPath('userData'), PASTA_BANCO, ARQUIVO_BANCO);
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
 * Recusa o pedido de quem não pode chamar o canal (registra só o nome do canal). v0.13.0: quem pode o
 * quê fica na `podeChamar` (guardas.ts): a janela principal, todos menos o "pronto"; a janela oculta do
 * relatório, só `rodadas:listar`, `perfil:ler` e `exportar:pronto`; iframe, outra página ou outra
 * janela, nenhum.
 */
function conferirRemetente(evento: IpcMainInvokeEvent, canal: string): void {
  if (podeChamar(origem(evento), PREFIXO_CANAL + canal)) return;
  registrar(`ipc: ${canal} recusado (remetente sem permissão)`);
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


/** v1.4.0: as gravações do resumo do MCP, uma depois da outra (a mais nova nunca fica por baixo). */
let filaDoMcp: Promise<void> = Promise.resolve();
let repetirMcp: ReturnType<typeof setTimeout> | null = null;
/** (agente) Depois de uma gravação que falhou, quanto esperar pra gravar de novo sozinho. */
const REPETIR_MCP_MS = 30_000;

/**
 * v1.4.0: grava o resumo do MCP (`userData/mcp/resumo.json`) com o perfil e as rodadas de agora (lidos
 * já, gravados na fila). Arquivo preso por outro programa: o `gravarResumoMcp` tenta de novo e, se não
 * der, apaga o resumo velho (o Claude diz que não tem resumo em vez de mostrar uma rodada excluída).
 * Falha só vai pro log (com o código do erro, sem caminho) e grava de novo daqui a pouco, uma vez; o app
 * segue.
 */
function gravarResumoDoMcp(deNovo = false): void {
  let texto: string;
  try {
    texto = textoResumoMcp(banco, app.getVersion(), perfilAtual());
  } catch (erro) {
    registrar(`mcp: o resumo não gravou (${descreverErroFs(erro)})`);
    return;
  }
  const userData = app.getPath('userData');
  filaDoMcp = filaDoMcp.then(async () => {
    try {
      await gravarResumoMcp(userData, texto);
    } catch (erro) {
      registrar(`mcp: o resumo não gravou (${descreverErroFs(erro)})`);
      if (deNovo || repetirMcp) return;
      repetirMcp = setTimeout(() => {
        repetirMcp = null;
        gravarResumoDoMcp(true);
      }, REPETIR_MCP_MS);
      repetirMcp.unref();
    }
  });
}

function registrarIpcRodadas(): void {
  ipcMain.handle(CANAIS.listarRodadas, (evento) => {
    // v0.10.0: o relatório em PDF (janela oculta) lê as rodadas também.
    conferirRemetente(evento, 'rodadas:listar');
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
    // v0.13.0: os mesmos limites dos campos (números negativos ou absurdos são recusados aqui também).
    if (!rodada || !rodadaNosLimites(rodada)) {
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
      gravarResumoDoMcp();
    } catch (erro) {
      // Só a etapa e o código do erro (EBUSY, EACCES…): a mensagem do fs traz o nome do arquivo e os caminhos.
      registrar(`ipc: rodadas:salvar falhou (${descreverErroFs(erro)})`);
      // Sem `cause`: o erro cru (com caminho do disco) não atravessa o IPC.
      // eslint-disable-next-line preserve-caught-error
      throw new Error('Não deu pra salvar a rodada.');
    }
  });

  // v0.14.0: grava de novo uma rodada já salva (as ressalvas do "usar mesmo assim" e as dicas com IA).
  // Nunca cria pasta nem linha: a rodada do mesmo id e data tem que existir.
  ipcMain.handle(CANAIS.atualizarRodada, (evento, dado: unknown) => {
    conferirRemetente(evento, 'rodadas:atualizar');
    const rodada = conferirRodada(dado);
    if (!rodada || !rodadaNosLimites(rodada)) {
      registrar('ipc: rodadas:atualizar recusado (rodada inválida)');
      throw new Error('Rodada inválida.');
    }
    const db = bancoDasRodadas('rodadas:atualizar');
    try {
      atualizarRodada(db, pastaDasRodadas(), rodada, app.getVersion());
      registrar('rodada atualizada');
      gravarResumoDoMcp();
    } catch (erro) {
      registrar(`ipc: rodadas:atualizar falhou (${descreverErroFs(erro)})`);
      // eslint-disable-next-line preserve-caught-error
      throw new Error('Não deu pra gravar a mudança na rodada.');
    }
  });

  ipcMain.handle(CANAIS.excluirRodada, (evento, dado: unknown) => {
    conferirRemetente(evento, 'rodadas:excluir');
    const id = conferirId(dado);
    const db = bancoDasRodadas('rodadas:excluir');
    try {
      excluirRodada(db, pastaDasRodadas(), id);
      registrar('rodada excluída');
      gravarResumoDoMcp();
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
    // v0.13.0: o caminho que veio do renderer só vale se for uma pasta conhecida (escolhida aqui ou a
    // salva no perfil); o disco nem é consultado com outro.
    const inicio = pastaInicialDoDialogo(atual, {
      formaOk: formaDeCaminho,
      conhecida: pastaLogConhecida,
      existe: ehPastaDeVerdade,
      padrao: pastaLogPadrao(),
      documentos: app.getPath('documents'),
    });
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

/**
 * v0.14.0: as dicas com IA. Os 6 canais ficam em ia.ts (testados com cofre, cliente e IPC falsos), cada um
 * com a `conferirRemetente` daqui. A chave fica cifrada pelo `safeStorage` em `userData/ia` e só é lida
 * na hora do pedido; nunca volta pra tela nem vai pro log. v0.15.0: uma chave por provedor (`chave-<provedor>.bin`;
 * o `chave.bin` da 0.14.0 vira o da Anthropic ao criar os canais) e o provedor conferido em cada canal.
 * v1.0.0: ia.ts usa só as chamadas assíncronas do `safeStorage` (as síncronas estão obsoletas no Electron).
 */
function registrarIpcIa(): void {
  const ia = criarCanaisIa({ pasta: path.join(app.getPath('userData'), PASTA_IA), cofre: safeStorage, registrar });
  canaisIa = ia;
  registrarCanaisIa(ipcMain, conferirRemetente, ia);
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
  // v0.13.0: o zoom (Ctrl + =/-) pode valer pra toda a mesma origem (no dev, o localhost): o relatório
  // sai sempre em 100% e a janela principal volta ao zoom dela no fim.
  const zoomPrincipal = janela && !janela.isDestroyed() ? janela.webContents.getZoomFactor() : null;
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
    if (conteudo.getZoomFactor() !== 1) conteudo.setZoomFactor(1);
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
    if (zoomPrincipal !== null && janela && !janela.isDestroyed() && janela.webContents.getZoomFactor() !== zoomPrincipal) {
      janela.webContents.setZoomFactor(zoomPrincipal);
    }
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
    conferirRemetente(evento, 'exportar:pronto');
    avisarPronto?.(ok === true);
  });
}

/** v1.4.0: a pasta do servidor MCP e da extensão: `resources/` no app empacotado; `out-mcp/` no dev (`npm run mcp`). */
function pastaDoMcp(): string {
  return app.isPackaged ? process.resourcesPath : path.join(app.getAppPath(), 'out-mcp');
}

/**
 * v1.4.0: o cartão "Claude (MCP)" das Configurações. O `mcp:info` diz se o servidor e a extensão existem e
 * monta o comando do Claude Code; o `mcp:abrirExtensao` abre o .mcpb com o programa do Windows (o Claude
 * Desktop abre a janela de instalação). Nenhum caminho vem da página.
 */
function registrarIpcMcp(): void {
  ipcMain.handle(CANAIS.mcpInfo, (evento) => {
    conferirRemetente(evento, 'mcp:info');
    // No dev os dados ficam no Benchmaxxing-dev: o comando leva a pasta (no zip, o servidor acha sozinho).
    const info = infoMcp(caminhosMcp(pastaDoMcp()), app.isPackaged ? undefined : app.getPath('userData'));
    if (!info.servidor && !app.isPackaged) registrar('mcp: o servidor não está em out-mcp/ (rode npm run mcp)');
    return info;
  });

  ipcMain.handle(CANAIS.mcpAbrirExtensao, async (evento) => {
    conferirRemetente(evento, 'mcp:abrirExtensao');
    const { extensao } = caminhosMcp(pastaDoMcp());
    if (!ehArquivo(extensao)) {
      registrar('mcp: a extensão .mcpb não está na pasta do app');
      // No dev, o out-mcp/ só sai do `npm run mcp` (o `npm start` não gera).
      const erro = app.isPackaged
        ? 'A extensão do Claude não está na pasta do app. Baixe o Benchmaxxing de novo.'
        : 'A extensão do Claude não está em out-mcp/. Rode npm run mcp para gerar a extensão.';
      return { ok: false, erro };
    }
    const falha = await shell.openPath(extensao);
    if (falha) {
      registrar('ipc: mcp:abrirExtensao falhou');
      return { ok: false, erro: 'Não deu pra abrir a extensão. Confira se o Claude Desktop está instalado.' };
    }
    registrar('mcp: extensão aberta');
    return { ok: true };
  });
}

/**
 * v1.5.0: a pasta do log do HWiNFO que o condutor vigia: a salva no perfil (a escolhida na Preparar), senão
 * a padrão; null quando a salva sumiu (não cai em silêncio na padrão, como na procura).
 */
function pastaDoLogDoPerfil(): string | null {
  const salva = perfilAtual()?.preparacao?.pastaLogHwinfo;
  if (salva === undefined) return pastaLogPadrao();
  return formaDeCaminho(salva) && ehPastaDeVerdade(salva) ? path.resolve(salva) : null;
}

/**
 * v1.5.0: o FurMark pedido pelo Claude, com a mesma vez do botão "Rodar pelo app" (`furmarkRodando`: o
 * botão recusa enquanto este roda). Quem fecha este: o `cancelar_teste` do Claude, a parada por
 * temperatura ou pelo log parado (o `sinal`), ou o app fechando (mata a árvore pelo `pidFurmark`); a tela
 * não tem um Cancelar pra ele. null = já tem um rodando. Já cancelado: nem abre o FurMark. `exe` vem da
 * lista fixa (`acharFurmark`).
 */
function rodarFurmarkPeloClaude(exe: string, sinal: AbortSignal): Promise<ResultadoFurmark> | null {
  if (furmarkRodando) return null;
  if (sinal.aborted) return Promise.resolve({ ok: false, motivo: 'cancelado' });
  const controle = new AbortController();
  furmarkRodando = controle;
  const repassar = () => controle.abort();
  if (sinal.aborted) controle.abort();
  else sinal.addEventListener('abort', repassar, { once: true });
  return rodarFurmark(exe, {
    sinal: controle.signal,
    aoAbrir: (filho) => {
      pidFurmark = filho.pid ?? null;
    },
  }).finally(() => {
    sinal.removeEventListener('abort', repassar);
    if (furmarkRodando === controle) {
      furmarkRodando = null;
      pidFurmark = null;
    }
  });
}

/**
 * v1.5.0: o FurMark pedido pelo Claude terminou com pontuação: o `_scores.csv` vira um arquivo achado
 * (como o do botão) e a tela fica sabendo (a Nova rodada aberta no FurMark usa como o resultado do
 * botão; senão ele fica achável pela procura de arquivos de hoje). Nada é salvo como rodada.
 */
function avisarFurmarkDoClaude(arquivo: ScoresDoFurmark): void {
  achadosPermitidos.add(chaveDoCaminho(arquivo.caminho));
  pastasDaProcura.add(path.dirname(arquivo.caminho));
  if (janela && !janela.isDestroyed()) janela.webContents.send(CANAIS.mcpFurmarkConcluido, arquivo);
}

/** v1.5.0: abre a ponte do MCP (o pipe e o `ponte.json`). Não abriu: só o log; o app segue sem ela. */
async function abrirPonteMcp(): Promise<void> {
  const bateria = criarBateriaMcp({
    chaveLigada: () => perfilAtual()?.claudePodePedirTestes === true,
    acharFurmark: () => acharFurmark(),
    furmarkOcupado: () => furmarkRodando !== null,
    // A bateria do Blender também carrega a GPU: o FurMark do Claude não começa junto.
    outroTesteRodando: () => canaisBlender?.ocupado() === true,
    verLog: (agoraMs) => verLogHwinfo(pastaDoLogDoPerfil(), agoraMs),
    confirmar: (sinal) => {
      // A janela do app vem pra frente: a caixa de confirmação é dela.
      if (janela && !janela.isDestroyed()) {
        if (janela.isMinimized()) janela.restore();
        janela.focus();
      }
      const dona = janela && !janela.isDestroyed() ? janela : null;
      return confirmarNaJanela({ showMessageBox: (j: BrowserWindow, o) => dialog.showMessageBox(j, o) }, dona, sinal);
    },
    rodar: rodarFurmarkPeloClaude,
    aoConcluir: avisarFurmarkDoClaude,
    registrar,
  });
  bateriaMcp = bateria;
  try {
    ponteMcp = await abrirPonte({
      pasta: path.join(app.getPath('userData'), PASTA_MCP),
      versaoApp: app.getVersion(),
      tratar: (pedido) => bateria.tratar(pedido),
      registrar,
    });
    registrar('mcp: ponte aberta');
  } catch (erro) {
    registrar(`mcp: a ponte não abriu (${descreverErroFs(erro)})`);
  }
}

function registrarIpc(): void {
  registrarIpcRodadas();
  registrarIpcTutoriais();
  registrarIpcBenchs();
  registrarIpcBlender();
  registrarIpcExportar();
  registrarIpcIa();
  registrarIpcMcp();
  ipcMain.handle(CANAIS.lerPerfil, (evento) => {
    // v0.10.0: o relatório em PDF (janela oculta) lê o perfil também (peças e iniciais).
    conferirRemetente(evento, 'perfil:ler');
    if (perfilEmMemoria || !banco) return perfilEmMemoria;
    try {
      perfilEmMemoria = lerPerfil(banco);
    } catch (erro) {
      registrar('ipc: perfil:ler falhou', erro);
    }
    return perfilEmMemoria;
  });

  ipcMain.handle(CANAIS.salvarPerfil, (evento, dado: unknown) => {
    conferirRemetente(evento, 'perfil:salvar');
    const conferido = migrarPerfil(dado);
    // Só os campos do Perfil seguem (o migrarPerfil mantém os desconhecidos), e com teto de tamanho.
    // v0.8.0: a pasta do log só muda pelo diálogo do sistema.
    const perfil = conferido ? comPastaLogDoDialogo(limparPerfil(conferido)) : null;
    // v0.13.0: os mesmos limites dos campos (nomes longos, números fora da faixa, jogos demais).
    if (!perfil || !perfilNosLimites(perfil) || JSON.stringify(perfil).length > LIMITE_PERFIL_BYTES) {
      registrar('ipc: perfil:salvar recusado (perfil inválido)');
      throw new Error('Perfil inválido.');
    }
    perfilEmMemoria = perfil;
    // v1.5.0: desligar "O Claude pode pedir testes" também cancela o teste que o Claude pediu (janela ou FurMark).
    if (perfil.claudePodePedirTestes !== true) void bateriaMcp?.chaveDesligada();
    if (!banco) {
      gravarResumoDoMcp();
      return;
    }
    try {
      salvarPerfil(banco, perfil);
    } catch (erro) {
      registrar('ipc: perfil:salvar falhou; fica só em memória', erro);
      // Sem `cause` de propósito: o erro cru (com caminho do disco) não atravessa o IPC; ele fica no log.
      // eslint-disable-next-line preserve-caught-error
      throw new Error('Não deu pra salvar o perfil.');
    }
    gravarResumoDoMcp();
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
  // v1.5.0: o Windows saindo da sessão ou desligando com o app aberto não dispara o `will-quit`: o
  // `ponte.json` sai aqui (senão fica um arquivo velho apontando pra um pipe que outra conta pode criar).
  janela.on('session-end', () => {
    bateriaMcp?.encerrar();
    ponteMcp?.fechar();
  });

  const conteudo = janela.webContents;
  // Link que abriria janela nova: nunca abre no app. v0.13.0: vai pro navegador do sistema só um
  // endereço das listas fixas (sites oficiais e fontes do FPS), não qualquer https.
  conteudo.setWindowOpenHandler(({ url }) => {
    if (abrirNoNavegador(url)) void shell.openExternal(url);
    else registrar('janela: janela nova recusada (fora das listas)');
    return { action: 'deny' };
  });
  conteudo.on('will-navigate', (evento, url) => {
    if (!podeNavegar(url, enderecoDaPagina())) evento.preventDefault();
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
  // v0.13.0: zoom (WCAG 1.4.4). Sem menu, os atalhos de zoom somem, e o Ctrl+roda só vira o evento
  // 'zoom-changed' (o Electron não amplia sozinho): os dois passam pela `proximoZoom` (50% a 300%).
  const ajustarZoom = (acao: AcaoZoom): void => {
    conteudo.setZoomFactor(proximoZoom(conteudo.getZoomFactor(), acao));
  };
  conteudo.on('zoom-changed', (_evento, direcao) => ajustarZoom(direcao === 'in' ? 'mais' : 'menos'));
  // Sem menu, os atalhos padrão somem. F11 liga e desliga a tela cheia; Esc sai dela só quando ela
  // está ligada (fora dela, o Esc segue pra página, que fecha os diálogos com ele). Ctrl + =/+, - e 0
  // ampliam, reduzem e voltam o zoom. Sem Ctrl+R: o recarregar perderia o rascunho da rodada. Em
  // desenvolvimento, F12 ou Ctrl+Shift+I abrem as DevTools.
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
    const zoom = acaoDeZoom(tecla);
    if (zoom) {
      evento.preventDefault();
      ajustarZoom(zoom);
      return;
    }
    const atalhoDevTools = tecla.key === 'F12' || (tecla.control && tecla.shift && tecla.key.toLowerCase() === 'i');
    if (devTools && atalhoDevTools) conteudo.toggleDevTools();
  });

  // loadURL com o mesmo href de enderecoDaPagina(), não loadFile: o loadFile deixa um `%` do caminho
  // cru, o endereço do quadro deixa de bater e todo pedido de IPC seria recusado.
  // v0.13.0, nota da CSP (vite.config.ts, só no build): a política é fechada (script-src 'self' sem
  // inline nem eval, object-src e base-uri 'none', connect-src 'self', nenhum host remoto), mas numa
  // página file:// o 'self' do Chromium vale pra qualquer arquivo local, não só a pasta do app. Hoje não
  // há onde injetar HTML (nenhum innerHTML nem dangerouslySetInnerHTML em src/), então é só defesa em
  // profundidade. O passo seguinte é servir a página por um protocolo próprio (protocol.handle('app'),
  // só a pasta .vite/renderer) e desligar o fuse GrantFileProtocolExtraPrivileges; fica fora da
  // v0.13.0 porque mexe no build, nos fuses e no endereço do relatório de uma vez.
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
    // v0.14.0: o pedido pra IA em andamento é cancelado.
    canaisIa?.encerrar();
    // v1.5.0: a janela de confirmação do Claude fecha, o pipe fecha e o `ponte.json` sai (o servidor MCP
    // passa a dizer "Abra o Benchmaxxing").
    bateriaMcp?.encerrar();
    ponteMcp?.fechar();
    fecharOBanco();
  });

  void app.whenReady().then(() => {
    registrar(
      `app: iniciado (versão ${app.getVersion()}, Electron ${process.versions.electron}, Node ${process.versions.node}, ${app.isPackaged ? 'empacotado' : 'desenvolvimento'})`,
    );
    Menu.setApplicationMenu(null);
    // O banco abre antes da janela; se falhar, a janela abre do mesmo jeito.
    abrirOBanco();
    // v1.4.0: o resumo do MCP sai ao abrir (o Claude vê os dados mesmo sem mexer em nada no app).
    gravarResumoDoMcp();
    registrarIpc();
    criarJanela();
    // v1.5.0: a ponte do Claude abre depois da janela (a confirmação de um pedido é uma caixa dela).
    void abrirPonteMcp();
  });
}

// Uma instância só: a segunda abertura foca a janela que já existe e sai.
if (app.requestSingleInstanceLock()) iniciar();
else app.quit();
