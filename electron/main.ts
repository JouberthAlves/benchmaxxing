/**
 * Processo principal do app de desktop (v0.6.0): janela, segurança, banco e IPC. Adaptado do
 * modelo do Electron Forge 8 (template vite + typescript), sem o electron-squirrel-startup.
 * v0.7.0: rodadas (pasta + banco), peças lidas do Windows e F11.
 * v0.8.0: tutoriais (site oficial, pasta do log, "Abrir a pasta") e a procura dos arquivos de hoje.
 */
import { app, BrowserWindow, dialog, ipcMain, Menu, shell, type IpcMainInvokeEvent, type OpenDialogOptions } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { DatabaseSync } from 'node:sqlite';
import { migrarPerfil } from '../src/domain/perfil';
import { conferirRodada } from '../src/domain/rodada';
import type { Perfil } from '../src/domain/tipos';
import { ehSiteOficial } from '../src/domain/sitesOficiais';
import type { LeituraDoPc, PastaPrograma } from '../src/platform/ponte';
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
import {
  argsBlender,
  ARGS_FURMARK,
  fracaoDoDownload,
  furmarkConcluiu,
  backendGpuDe,
  baixarLauncher,
  executar,
  IDS_EXECUTAVEIS,
  LAUNCHER,
  launcherPronto,
  lerResultadoBlender,
  TEMPO_LIMITE,
  VERSAO_BLENDER,
  type IdExecutavel,
} from './benchs';
import { iniciarTelemetria } from './telemetria';
import { abrirBanco, LIMITE_PERFIL_BYTES, lerPerfil, limparPerfil, migrar, salvarPerfil, VERSAO_BANCO } from './banco';
import { CANAIS } from './canais';
import { criarLog } from './log';
import { lerPecasDoPc } from './pecas';
import { conferirArquivos, descreverErroFs, excluirRodada, listarRodadas, pastaDaRodada, salvarRodada } from './rodadas';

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

/** Recusa o pedido que não veio da janela principal (registra só o nome do canal). */
function conferirRemetente(evento: IpcMainInvokeEvent, canal: string): void {
  if (veioDaJanelaPrincipal(evento)) return;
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

/* v0.9.0: benchmarks automáticos ------------------------------------------------------------- */

/** O que está rodando agora (download ou teste): um por vez. */
let execucaoAtual: AbortController | null = null;

function pastaDosBenchs(): string {
  return path.join(app.getPath('userData'), 'benchmarks');
}
function pastaDoLauncher(): string {
  return path.join(pastaDosBenchs(), 'blender-launcher', LAUNCHER.versao);
}
/** Marca gravada quando o Blender e as 3 cenas terminaram de baixar. */
function marcaBlenderPronto(): string {
  return path.join(pastaDosBenchs(), `blender-${VERSAO_BLENDER}-pronto`);
}
/** O launcher guarda o Blender e as cenas no %LOCALAPPDATA%: aponta pra pasta de dados do app. */
function ambienteDoLauncher(): NodeJS.ProcessEnv {
  const dados = path.join(pastaDosBenchs(), 'blender-dados');
  fs.mkdirSync(dados, { recursive: true });
  return { ...process.env, LOCALAPPDATA: dados };
}
function exeDoFurmark(): string | null {
  for (const pasta of pastasDoFurmark()) {
    const exe = path.join(pasta, 'furmark.exe');
    if (fs.existsSync(exe)) return exe;
  }
  return null;
}
function blenderPronto(): string | null {
  const exe = launcherPronto(pastaDoLauncher());
  return exe && fs.existsSync(marcaBlenderPronto()) ? exe : null;
}

function avisarProgresso(evento: IpcMainInvokeEvent, id: string, texto: string, fracao?: number): void {
  if (!evento.sender.isDestroyed()) evento.sender.send(CANAIS.progressoBench, { id, texto: texto.slice(0, 200), ...(fracao === undefined ? {} : { fracao }) });
}

const JA_RODANDO = { ok: false, erro: 'Já tem um teste rodando. Espere ele terminar ou cancele.' } as const;

/** Começa uma execução; null se já tem outra rodando (a tela recebe a mensagem, sem erro solto). */
function comecarExecucao(canal: string): AbortController | null {
  if (execucaoAtual) {
    registrar(`ipc: ${canal} recusado (já tem um teste rodando)`);
    return null;
  }
  execucaoAtual = new AbortController();
  return execucaoAtual;
}

const MENSAGEM_FIM: Record<'tempo' | 'cancelado' | 'falhou', string> = {
  tempo: 'O teste passou do tempo limite e foi encerrado.',
  cancelado: 'Teste cancelado.',
  falhou: 'O programa fechou com erro. Feche outros programas pesados e tente de novo.',
};

async function baixarBlenderCompleto(evento: IpcMainInvokeEvent, sinal: AbortSignal): Promise<{ ok: true } | { ok: false; erro: string }> {
  avisarProgresso(evento, 'blender', 'Baixando o Blender Benchmark…', 0);
  const launcher = await baixarLauncher(pastaDoLauncher(), { sinal, aoProgresso: (f) => avisarProgresso(evento, 'blender', 'Baixando o Blender Benchmark…', f * 0.1) });
  if (!launcher.ok) {
    registrar(`benchs: launcher do Blender não instalado (${launcher.erro})`);
    return launcher;
  }
  // Tamanho que cada parte ocupa no disco depois de pronta (medido no Windows com o launcher 3.3.0).
  const etapas = [
    { args: argsBlender.baixarBlender(), texto: `Baixando o Blender ${VERSAO_BLENDER} (ocupa cerca de 950 MB)…`, de: 0.1, ate: 0.6, bytes: 933_000_000 },
    { args: argsBlender.baixarCenas(), texto: 'Baixando as 3 cenas do teste (ocupam cerca de 600 MB)…', de: 0.6, ate: 1, bytes: 611_000_000 },
  ];
  const dados = path.join(pastaDosBenchs(), 'blender-dados');
  for (const etapa of etapas) {
    avisarProgresso(evento, 'blender', etapa.texto, etapa.de);
    const inicio = await tamanhoDaPasta(dados);
    // Uma contagem por vez: com a pasta grande, ela pode levar mais que o intervalo.
    let medindo = false;
    let terminou = false;
    const relogio = setInterval(() => {
      if (medindo) return;
      medindo = true;
      void tamanhoDaPasta(dados)
        .then((bytes) => {
          if (!terminou) avisarProgresso(evento, 'blender', etapa.texto, fracaoDoDownload(bytes, inicio, etapa.bytes, etapa.de, etapa.ate));
        })
        .finally(() => {
          medindo = false;
        });
    }, 2000);
    const fim = await executar(launcher.exe, etapa.args, { timeoutMs: TEMPO_LIMITE.baixar, sinal, env: ambienteDoLauncher(), cwd: pastaDoLauncher() });
    terminou = true;
    clearInterval(relogio);
    if (fim.motivo !== 'ok') {
      registrar(`benchs: download do Blender terminou (${fim.motivo}, código ${fim.codigo})`);
      return { ok: false, erro: fim.motivo === 'falhou' ? 'O download do Blender falhou. Confira a internet e o espaço livre, e tente de novo.' : MENSAGEM_FIM[fim.motivo] };
    }
  }
  fs.writeFileSync(marcaBlenderPronto(), `${new Date().toISOString()}\n`);
  avisarProgresso(evento, 'blender', 'Blender Benchmark pronto.', 1);
  return { ok: true };
}

async function rodarBlender(evento: IpcMainInvokeEvent, id: 'blenderCpu' | 'blenderGpu', sinal: AbortSignal): Promise<unknown> {
  const exe = blenderPronto();
  if (!exe) return { ok: false, erro: 'Baixe o Blender Benchmark primeiro (botão "Baixar benchmarks").' };
  const opcoes = { env: ambienteDoLauncher(), cwd: pastaDoLauncher(), sinal };
  let backend: 'CPU' | 'OPTIX' | 'HIP' | 'ONEAPI' = 'CPU';
  if (id === 'blenderGpu') {
    avisarProgresso(evento, id, 'Procurando a placa de vídeo…');
    const lista = await executar(exe, argsBlender.dispositivos(), { ...opcoes, timeoutMs: 60_000 });
    const gpu = lista.motivo === 'ok' ? backendGpuDe(lista.saida) : null;
    if (!gpu) return { ok: false, erro: 'O Blender não achou uma placa de vídeo compatível (OptiX, HIP ou oneAPI). Atualize o driver e tente de novo.' };
    backend = gpu.backend;
  }
  avisarProgresso(evento, id, 'Renderizando as 3 cenas (alguns minutos)…');
  const telemetria = iniciarTelemetria();
  const fim = await executar(exe, argsBlender.rodar(backend), {
    ...opcoes,
    timeoutMs: TEMPO_LIMITE.rodarBlender,
    aoLinha: (linha) => {
      const cena = /\b(monster|junkshop|classroom)\b/i.exec(linha)?.[1];
      if (cena) avisarProgresso(evento, id, `Renderizando a cena ${cena.toLowerCase()}…`);
    },
  });
  const serie = await telemetria.parar();
  if (fim.motivo !== 'ok') {
    registrar(`benchs: ${id} terminou (${fim.motivo}, código ${fim.codigo})`);
    return { ok: false, erro: MENSAGEM_FIM[fim.motivo] };
  }
  const lido = lerResultadoBlender(fim.saida);
  if (!lido.ok) {
    registrar(`benchs: ${id} sem resultado legível`);
    return lido;
  }
  const r = lido.resultado;
  return {
    ok: true,
    resultado: {
      bench: id,
      origem: 'executado',
      valores: { pontuacao: r.pontuacao, ...r.porCena },
      blender: { backend: r.backend, versao: r.versaoBlender, dispositivo: r.dispositivo },
      serie,
    },
  };
}

/**
 * Soma dos tamanhos dos arquivos de uma pasta e subpastas; o que não der pra ler conta 0. Assíncrona:
 * com o Blender extraído são milhares de arquivos e a versão síncrona travava o app por segundos.
 */
async function tamanhoDaPasta(pasta: string): Promise<number> {
  let itens: fs.Dirent[];
  try {
    itens = await fs.promises.readdir(pasta, { withFileTypes: true, recursive: true });
  } catch {
    return 0;
  }
  let total = 0;
  for (const item of itens) {
    if (!item.isFile()) continue;
    try {
      total += (await fs.promises.stat(path.join(item.parentPath, item.name))).size;
    } catch {
      // Arquivo apagado no meio da contagem (o .zip depois de extrair).
    }
  }
  return total;
}

/** Linhas com conteúdo de um arquivo de texto; 0 se ele não existe. */
function linhasDoArquivo(arquivo: string): number {
  try {
    return fs.readFileSync(arquivo, 'utf8').split('\n').filter((l) => l.trim()).length;
  } catch {
    return 0;
  }
}

async function rodarFurmark(evento: IpcMainInvokeEvent, sinal: AbortSignal): Promise<unknown> {
  const exe = exeDoFurmark();
  if (!exe) return { ok: false, erro: 'O FurMark 2 não está instalado. Instale pelo site oficial e tente de novo.' };
  avisarProgresso(evento, 'furmark2', 'FurMark 2 rodando por 60 segundos…');
  const scores = path.join(path.dirname(exe), '_scores.csv');
  const linhasAntes = linhasDoArquivo(scores);
  const telemetria = iniciarTelemetria();
  const fim = await executar(exe, ARGS_FURMARK, { timeoutMs: TEMPO_LIMITE.furmark, sinal, cwd: path.dirname(exe) });
  const serie = await telemetria.parar();
  if (!furmarkConcluiu(fim, linhasAntes, linhasDoArquivo(scores))) {
    registrar(`benchs: furmark2 terminou (${fim.motivo}, código ${fim.codigo})`);
    return { ok: false, erro: MENSAGEM_FIM[fim.motivo === 'ok' ? 'falhou' : fim.motivo] };
  }
  // O resultado sai no _scores.csv da pasta do FurMark: a tela pega pela procura, como o arquivo de hoje.
  return { ok: true, serie };
}

function registrarIpcBenchs(): void {
  ipcMain.handle(CANAIS.estadoBenchs, (evento) => {
    conferirRemetente(evento, 'benchs:estado');
    return { blender: blenderPronto() !== null, furmark: exeDoFurmark() !== null, rodando: execucaoAtual !== null };
  });

  ipcMain.handle(CANAIS.baixarBlender, async (evento) => {
    conferirRemetente(evento, 'benchs:baixar');
    const controle = comecarExecucao('benchs:baixar');
    if (!controle) return JA_RODANDO;
    try {
      return await baixarBlenderCompleto(evento, controle.signal);
    } catch (erro) {
      registrar('benchs: download do Blender falhou', erro);
      return { ok: false, erro: 'O download do Blender falhou.' };
    } finally {
      execucaoAtual = null;
    }
  });

  ipcMain.handle(CANAIS.executarBench, async (evento, id: unknown) => {
    conferirRemetente(evento, 'benchs:executar');
    if (!IDS_EXECUTAVEIS.includes(id as IdExecutavel)) throw new Error('Teste desconhecido.');
    const controle = comecarExecucao('benchs:executar');
    if (!controle) return JA_RODANDO;
    try {
      return id === 'furmark2' ? await rodarFurmark(evento, controle.signal) : await rodarBlender(evento, id as 'blenderCpu' | 'blenderGpu', controle.signal);
    } catch (erro) {
      registrar(`benchs: ${String(id)} falhou`, erro);
      return { ok: false, erro: 'O teste falhou.' };
    } finally {
      execucaoAtual = null;
    }
  });

  ipcMain.handle(CANAIS.cancelarBench, (evento) => {
    conferirRemetente(evento, 'benchs:cancelar');
    execucaoAtual?.abort();
  });
}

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

function registrarIpc(): void {
  registrarIpcRodadas();
  registrarIpcTutoriais();
  registrarIpcBenchs();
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
    execucaoAtual?.abort();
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
