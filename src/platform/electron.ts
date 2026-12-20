import type { DispositivoListado, EscolhaGpu } from '../domain/blender/suporte';
import {
  CENAS_BLENDER,
  TIPOS_DISPOSITIVO,
  type CenaBlender,
  type CenaMedida,
  type TipoDispositivo,
} from '../domain/blender/tipos';
import { ehFonteDeFps } from '../domain/fontesFps';
import type { CandidatoUpgrade } from '../domain/ia/pedido';
import { IDS_PROVEDORES_IA, PROVEDORES_IA } from '../domain/ia/provedor';
import { LIMITES_IA, validarRespostaIa } from '../domain/ia/resposta';
import { perfilComBaseId, specsComBase } from '../domain/pecas';
import { ehSpecsPerfil, migrarPerfil, VERSAO_PERFIL } from '../domain/perfil';
import { conferirRodada, type ExecucaoBlender } from '../domain/rodada';
import type { Perfil, ProvedorIa, Rodada } from '../domain/tipos';
import { arquivoAchado, conferirAchados } from './achados';
import type {
  CenaRodadaBlender,
  DispositivosBlender,
  FalhaBlender,
  FimBaixarBlender,
  FimBlender,
  FimAbrirExtensao,
  FimDicasIa,
  FimTesteChaveIa,
  InfoMcp,
  Plataforma,
  ProgressoBaixarBlender,
  ProgressoBlender,
  StatusBlender,
  StatusIa,
  StatusIaPorProvedor,
} from './plataforma';
import {
  ERRO_FURMARK,
  MAX_TEXTO_CONDICAO,
  type ArquivoAchadoDaRodada,
  type ArquivoDaRodada,
  type CondicoesDoPc,
  type FimExportar,
  type FimFurmark,
  type LeituraDoPc,
  type PonteBenchmaxxing,
  type StatusFurmark,
} from './ponte';

function ehObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** v0.9.1: o status do FurMark 2 que veio da ponte, conferido. */
export function conferirStatusFurmark(v: unknown): StatusFurmark {
  if (!ehObjeto(v) || v.instalado !== true) return { instalado: false, caminho: null };
  const caminho = typeof v.caminho === 'string' && v.caminho !== '' && v.caminho.length <= 1024 ? v.caminho : null;
  return { instalado: true, caminho };
}

/** v0.9.1: o fim do "Rodar pelo app" que veio da ponte, conferido (o `_scores.csv` só com a forma certa). */
export function conferirFimFurmark(v: unknown): FimFurmark {
  if (!ehObjeto(v)) return { ok: false, erro: ERRO_FURMARK };
  if (v.ok === true) {
    const arquivo = arquivoAchado(v.arquivo);
    return arquivo ? { ok: true, arquivo } : { ok: false, erro: ERRO_FURMARK };
  }
  if (v.cancelado === true) return { ok: false, cancelado: true };
  return { ok: false, erro: typeof v.erro === 'string' && v.erro !== '' ? v.erro.slice(0, 300) : ERRO_FURMARK };
}

/** v0.9.1: o plano de energia e o driver que vieram da ponte, conferidos (texto curto ou null). */
export function conferirCondicoes(v: unknown): CondicoesDoPc {
  const curto = (x: unknown): string | null =>
    typeof x === 'string' && x.trim() !== '' && x.length <= MAX_TEXTO_CONDICAO ? x.trim() : null;
  if (!ehObjeto(v)) return { planoEnergia: null, driverGpu: null };
  return { planoEnergia: curto(v.planoEnergia), driverGpu: curto(v.driverGpu) };
}

/** v0.10.0: quando a exportação falha sem dizer por quê. */
export const ERRO_EXPORTAR = 'Não deu pra exportar. Tente de novo.';

/** v0.10.0: o fim de um "Exportar" que veio da ponte, conferido (erro só como texto curto). */
export function conferirFimExportar(v: unknown): FimExportar {
  if (!ehObjeto(v)) return { ok: false, erro: ERRO_EXPORTAR };
  if (v.ok === true) return { ok: true };
  if (v.cancelado === true) return { ok: false, cancelado: true };
  return { ok: false, erro: typeof v.erro === 'string' && v.erro !== '' ? v.erro.slice(0, 300) : ERRO_EXPORTAR };
}

/* ------------------------------------------------------------------ */
/* v0.12.0: a bateria Blender pelo app                                 */
/* ------------------------------------------------------------------ */

/** v0.12.0: quando o canal do Blender falha sem dizer por quê (o IPC caiu, a resposta veio estranha). */
export const ERRO_BAIXAR_BLENDER = 'Não deu pra baixar o Blender agora. Tente de novo.';
export const ERRO_DISPOSITIVOS_BLENDER = 'Não deu pra ver as placas de vídeo pelo Blender agora. Tente de novo.';
export const ERRO_RODAR_BLENDER = 'Não deu pra rodar o Blender agora. Tente de novo; se repetir, reinicie o app.';

/** Teto das frases que vêm do processo principal (como as do FurMark e do exportar). */
const MAX_FRASE = 300;
/** Teto do nome de um dispositivo (o mesmo do `argsBenchmark`, em electron/blender.ts). */
const MAX_NOME_DISPOSITIVO = 200;
/** Teto do nome do dispositivo de uma cena medida (o mesmo dos textos da rodada). */
const MAX_DISPOSITIVO_MEDIDO = 260;
/** Itens da lista do `devices` (o mesmo teto do processo principal). */
const MAX_DISPOSITIVOS = 32;
/** As cenas de uma bateria: 3 no processador e 3 na placa de vídeo. */
const MAX_CENAS = CENAS_BLENDER.length * 2;

const FALHAS_BLENDER: readonly FalhaBlender[] = [
  'launcher-desatualizado',
  'sem-internet',
  'arquivos-faltando',
  'versao-indisponivel',
  'cena-falhou',
  'placa-nao-encontrada',
  'tempo',
  'cancelado',
  'desconhecida',
];

function ehTextoAte(v: unknown, max: number): v is string {
  return typeof v === 'string' && v.trim() !== '' && v.length <= max;
}

function ehAlvo(v: unknown): v is 'cpu' | 'gpu' {
  return v === 'cpu' || v === 'gpu';
}

function ehCena(v: unknown): v is CenaBlender {
  return (CENAS_BLENDER as readonly unknown[]).includes(v);
}

function ehTipoDispositivo(v: unknown): v is TipoDispositivo {
  return (TIPOS_DISPOSITIVO as readonly unknown[]).includes(v);
}

function ehFalhaBlender(v: unknown): v is FalhaBlender {
  return (FALHAS_BLENDER as readonly unknown[]).includes(v);
}

/** Bytes: inteiro, não negativo. */
function ehBytes(v: unknown): v is number {
  return typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
}

/** A frase que veio do processo principal (curta), ou a padrão. */
function frase(v: unknown, padrao: string): string {
  return typeof v === 'string' && v.trim() !== '' ? v.slice(0, MAX_FRASE) : padrao;
}

/** v0.12.1: o `falta` do status, só com algo faltando (os dois campos booleanos, um deles true); senão null. */
function faltaConferida(v: unknown): { blender: boolean; cenas: boolean } | null {
  if (!ehObjeto(v) || typeof v.blender !== 'boolean' || typeof v.cenas !== 'boolean') return null;
  return v.blender || v.cenas ? { blender: v.blender, cenas: v.cenas } : null;
}

/**
 * v0.12.0: o status do Blender que veio da ponte, conferido (o que não tem a forma certa vira "não sei").
 * v0.12.1: o `falta` só vale com o launcher e o `prontoParaRodar` false (`faltaConferida`); senão, null (a
 * tela conta o Blender e as cenas como faltando).
 */
export function conferirStatusBlender(v: unknown): StatusBlender {
  if (!ehObjeto(v)) return { launcher: false, versaoLauncher: null, prontoParaRodar: null, falta: null, espacoLivreBytes: null };
  const launcher = v.launcher === true;
  const versao = v.versaoLauncher;
  const prontoParaRodar = typeof v.prontoParaRodar === 'boolean' ? v.prontoParaRodar : null;
  return {
    launcher,
    versaoLauncher: launcher && typeof versao === 'string' && /^\d{1,4}\.\d{1,4}\.\d{1,4}$/.test(versao) ? versao : null,
    prontoParaRodar,
    falta: launcher && prontoParaRodar === false ? faltaConferida(v.falta) : null,
    espacoLivreBytes: ehBytes(v.espacoLivreBytes) ? v.espacoLivreBytes : null,
  };
}

/** v0.12.0: um aviso de progresso do download, conferido; null quando não é do download. */
export function conferirProgressoBaixar(v: unknown): ProgressoBaixarBlender | null {
  if (!ehObjeto(v) || (v.etapa !== 'launcher' && v.etapa !== 'blender' && v.etapa !== 'cenas')) return null;
  const p: ProgressoBaixarBlender = { etapa: v.etapa };
  if (ehBytes(v.bytes)) p.bytes = v.bytes;
  if (ehBytes(v.total) && v.total > 0) p.total = v.total;
  return p;
}

/**
 * v0.12.0: um aviso de progresso da bateria (a cena da vez), conferido; null quando não é da bateria. A
 * medida só vale no `terminou` e passa pela mesma conferência do fim da bateria (`cenaMedida`: a cena do
 * aviso, amostras finitas e maiores que 0, textos curtos); a que não passa fica de fora e o aviso segue.
 * v0.12.1: a fase só vale no `comecou` e só `aquecendo` ou `renderizando`; o resto fica de fora e o
 * aviso segue (como um `comecou` sem fase).
 */
export function conferirProgressoBlender(v: unknown): ProgressoBlender | null {
  if (!ehObjeto(v)) return null;
  const { alvo, cena, indice, total, estado, fase } = v;
  if (!ehAlvo(alvo) || !ehCena(cena)) return null;
  if (typeof total !== 'number' || !Number.isInteger(total) || total < 1 || total > MAX_CENAS) return null;
  if (typeof indice !== 'number' || !Number.isInteger(indice) || indice < 1 || indice > total) return null;
  if (estado !== 'comecou' && estado !== 'terminou' && estado !== 'falhou') return null;
  const p: ProgressoBlender = { alvo, cena, indice, total, estado };
  if (estado === 'comecou' && (fase === 'aquecendo' || fase === 'renderizando')) p.fase = fase;
  const medida = estado === 'terminou' && v.medida !== undefined ? cenaMedida(v.medida, cena) : null;
  return medida ? { ...p, medida } : p;
}

/** v0.12.0: o fim do download que veio da ponte, conferido (cancelado sem mensagem; erro como frase curta). */
export function conferirFimBaixarBlender(v: unknown): FimBaixarBlender {
  if (!ehObjeto(v)) return { ok: false, erro: ERRO_BAIXAR_BLENDER };
  if (v.ok === true) return { ok: true };
  if (v.cancelado === true) return { ok: false, cancelado: true };
  return { ok: false, erro: frase(v.erro, ERRO_BAIXAR_BLENDER) };
}

function dispositivoListado(v: unknown): DispositivoListado | null {
  if (!ehObjeto(v)) return null;
  const { nome, tipo, nomeLauncher } = v;
  if (!ehTextoAte(nome, MAX_NOME_DISPOSITIVO) || !ehTextoAte(nomeLauncher, MAX_NOME_DISPOSITIVO) || !ehTipoDispositivo(tipo)) {
    return null;
  }
  return { nome, tipo, nomeLauncher };
}

/** A placa escolhida: um item da própria lista (é o nome dele que vai pro `blenderRodar`), ou o motivo. */
function escolhaGpu(v: unknown, lista: readonly DispositivoListado[]): EscolhaGpu | null {
  if (!ehObjeto(v)) return null;
  if (v.ok === true) {
    const d = dispositivoListado(v.dispositivo);
    if (!d || !lista.some((x) => x.nome === d.nome && x.tipo === d.tipo && x.nomeLauncher === d.nomeLauncher)) return null;
    return { ok: true, dispositivo: d };
  }
  const { motivo, texto } = v;
  if (v.ok !== false || (motivo !== 'nao-listada' && motivo !== 'driver-antigo' && motivo !== 'ambigua')) return null;
  if (!ehTextoAte(texto, MAX_FRASE)) return null;
  return { ok: false, motivo, texto };
}

/** v0.12.0: a lista de dispositivos e a placa escolhida que vieram da ponte, conferidas. */
export function conferirDispositivosBlender(v: unknown): DispositivosBlender {
  if (!ehObjeto(v)) return { ok: false, erro: ERRO_DISPOSITIVOS_BLENDER };
  if (v.ok !== true) return { ok: false, erro: frase(v.erro, ERRO_DISPOSITIVOS_BLENDER) };
  if (!Array.isArray(v.lista)) return { ok: false, erro: ERRO_DISPOSITIVOS_BLENDER };
  const lista = v.lista
    .slice(0, MAX_DISPOSITIVOS)
    .map(dispositivoListado)
    .filter((d): d is DispositivoListado => d !== null);
  const escolha = escolhaGpu(v.escolha, lista);
  return escolha ? { ok: true, lista, escolha } : { ok: false, erro: ERRO_DISPOSITIVOS_BLENDER };
}

/** Uma cena medida (lida no processo principal), conferida: tem de ser da cena do item. */
function cenaMedida(v: unknown, cena: CenaBlender): CenaMedida | null {
  if (!ehObjeto(v) || v.cena !== cena) return null;
  const { amostrasPorMinuto, versaoBlender, tipoDispositivo, dispositivo, threadsCpu, momento } = v;
  if (typeof amostrasPorMinuto !== 'number' || !Number.isFinite(amostrasPorMinuto) || amostrasPorMinuto <= 0) return null;
  if (!ehTextoAte(versaoBlender, 20) || !ehTipoDispositivo(tipoDispositivo) || !ehTextoAte(dispositivo, MAX_DISPOSITIVO_MEDIDO)) {
    return null;
  }
  const medida: CenaMedida = { cena, amostrasPorMinuto, versaoBlender, tipoDispositivo, dispositivo };
  if (typeof threadsCpu === 'number' && Number.isSafeInteger(threadsCpu) && threadsCpu > 0) medida.threadsCpu = threadsCpu;
  if (ehTextoAte(momento, 40)) medida.momento = momento;
  return medida;
}

function cenaRodada(v: unknown): CenaRodadaBlender | null {
  if (!ehObjeto(v)) return null;
  const { alvo, cena } = v;
  if (!ehAlvo(alvo) || !ehCena(cena)) return null;
  if (v.ok === true) {
    const medida = cenaMedida(v.medida, cena);
    return medida ? { alvo, cena, ok: true, medida } : null;
  }
  if (v.ok !== false) return null;
  return { alvo, cena, ok: false, falha: ehFalhaBlender(v.falha) ? v.falha : null, erro: frase(v.erro, ERRO_RODAR_BLENDER) };
}

function execucaoBlender(v: unknown): ExecucaoBlender | null {
  if (!ehObjeto(v)) return null;
  const { alvo, inicio, fim } = v;
  const ehData = (x: unknown): x is string => ehTextoAte(x, 40) && !Number.isNaN(Date.parse(x));
  return ehAlvo(alvo) && ehData(inicio) && ehData(fim) ? { alvo, inicio, fim } : null;
}

/** O `blenderRodar` sem resposta que sirva: nada do Blender vale. */
function fimFalhou(erroGeral = ERRO_RODAR_BLENDER): FimBlender {
  return { cenas: [], cancelado: false, falhaGeral: 'desconhecida', erroGeral, execucoes: [] };
}

/**
 * v0.12.0: o fim da bateria que veio da ponte, conferido. Cena com a forma errada fica de fora; a frase
 * geral só vem com a falha geral; marca com data que não dá pra ler fica de fora.
 */
export function conferirFimBlender(v: unknown): FimBlender {
  if (!ehObjeto(v) || !Array.isArray(v.cenas)) return fimFalhou();
  const cenas = v.cenas
    .slice(0, MAX_CENAS)
    .map(cenaRodada)
    .filter((c): c is CenaRodadaBlender => c !== null);
  const falhaGeral = ehFalhaBlender(v.falhaGeral) ? v.falhaGeral : null;
  const execucoes = Array.isArray(v.execucoes)
    ? v.execucoes
        .slice(0, 2)
        .map(execucaoBlender)
        .filter((e): e is ExecucaoBlender => e !== null)
    : [];
  return {
    cenas,
    cancelado: v.cancelado === true,
    falhaGeral,
    erroGeral: falhaGeral ? frase(v.erroGeral, ERRO_RODAR_BLENDER) : null,
    execucoes,
  };
}

/* ------------------------------------------------------------------ */
/* v0.14.0: as dicas com IA                                            */
/* ------------------------------------------------------------------ */

/** v0.14.0: quando o canal da IA falha sem dizer por quê (o IPC caiu, a resposta veio estranha). */
export const ERRO_IA = 'Não deu pra falar com a IA agora. Tente de novo.';
export const ERRO_SALVAR_CHAVE_IA = 'Não deu pra salvar a chave. Tente de novo.';
export const ERRO_REMOVER_CHAVE_IA = 'Não deu pra remover a chave. Tente de novo.';

/** O final da chave: até 4 caracteres visíveis (o processo principal nunca manda mais que isso). */
const FINAL_CHAVE = /^[\x21-\x7E]{1,4}$/;

/** v0.14.0: o status da chave que veio da ponte, conferido (o que não tem a forma certa vira "sem chave"). */
export function conferirStatusIa(v: unknown): StatusIa {
  if (!ehObjeto(v) || v.chaveSalva !== true) return { chaveSalva: false, final: null };
  return { chaveSalva: true, final: typeof v.final === 'string' && FINAL_CHAVE.test(v.final) ? v.final : null };
}

/**
 * v0.15.0: o status das chaves de todos os provedores que veio da ponte, conferido um a um (o que falta
 * ou não tem a forma certa vira "sem chave" daquele provedor).
 */
export function conferirStatusIaPorProvedor(v: unknown): StatusIaPorProvedor {
  const cru = ehObjeto(v) ? v : {};
  return Object.fromEntries(IDS_PROVEDORES_IA.map((p) => [p, conferirStatusIa(cru[p])])) as StatusIaPorProvedor;
}

/**
 * v0.14.0: o fim do salvar a chave que veio da ponte: o status novo, ou a frase do erro (que a plataforma
 * lança). v0.15.0: o status de todos os provedores; deu certo só com a chave do `provedor` salva.
 */
export function conferirFimSalvarChaveIa(
  v: unknown,
  provedor: ProvedorIa,
): { ok: true; status: StatusIaPorProvedor } | { ok: false; erro: string } {
  if (!ehObjeto(v)) return { ok: false, erro: ERRO_SALVAR_CHAVE_IA };
  if (v.ok === true) {
    const status = conferirStatusIaPorProvedor(v.status);
    return status[provedor].chaveSalva ? { ok: true, status } : { ok: false, erro: ERRO_SALVAR_CHAVE_IA };
  }
  return { ok: false, erro: frase(v.erro, ERRO_SALVAR_CHAVE_IA) };
}

/** v0.14.0: o fim do "Testar chave" que veio da ponte, conferido. */
export function conferirFimTesteChaveIa(v: unknown): FimTesteChaveIa {
  if (!ehObjeto(v)) return { ok: false, erro: ERRO_IA };
  if (v.ok === true) return { ok: true };
  return { ok: false, erro: frase(v.erro, ERRO_IA) };
}

/**
 * v0.14.0: o fim das dicas que veio da ponte, conferido: a resposta passa de novo pelo `validarRespostaIa`
 * com os candidatos enviados (o upgrade só com um id da lista); o modelo é um texto curto, senão o das
 * dicas. Cancelado: a frase segue, com a marca. v0.15.0: o provedor é o do pedido (`provedor`), e o
 * modelo de reserva é o dele.
 */
export function conferirFimDicasIa(
  v: unknown,
  candidatos: readonly CandidatoUpgrade[],
  provedor: ProvedorIa,
): FimDicasIa {
  if (!ehObjeto(v)) return { ok: false, erro: ERRO_IA };
  if (v.ok === true) {
    const validada = validarRespostaIa(v.resposta, candidatos);
    if (!validada.ok) return { ok: false, erro: validada.erro };
    const modelo = ehTextoAte(v.modelo, LIMITES_IA.modelo) ? v.modelo.trim() : PROVEDORES_IA[provedor].modelo;
    return { ok: true, resposta: validada.resposta, modelo, provedor };
  }
  if (v.cancelado === true) return { ok: false, erro: frase(v.erro, 'Pedido cancelado.'), cancelado: true };
  return { ok: false, erro: frase(v.erro, ERRO_IA) };
}

/** v1.4.0: o comando do Claude Code tem esta cara (o caminho entre aspas vem do processo principal). */
const COMANDO_CLAUDE_CODE = /^claude mcp add --transport stdio benchmaxxing -- node "[^"\r\n]{1,1024}"( --dados "[^"\r\n]{1,1024}")?$/;
/** v1.4.0: a forma do PowerShell, com aspas simples (o `'` do caminho vai dobrado). */
const COMANDO_CLAUDE_CODE_POWERSHELL =
  /^claude mcp add --transport stdio benchmaxxing -- node '(?:[^'\r\n]|''){1,1024}'( --dados '(?:[^'\r\n]|''){1,1024}')?$/;

export const ERRO_ABRIR_EXTENSAO = 'Não deu pra abrir a extensão do Claude. Tente de novo.';

/** v1.4.0: o `infoMcp` que veio da ponte, conferido (o que não tem a forma certa vira "não está"). */
export function conferirInfoMcp(v: unknown): InfoMcp {
  if (!ehObjeto(v)) return { extensao: false, servidor: false, comando: null, comandoPowerShell: null };
  const servidor = v.servidor === true;
  const comando = servidor && typeof v.comando === 'string' && COMANDO_CLAUDE_CODE.test(v.comando) ? v.comando : null;
  const comandoPowerShell =
    comando !== null && typeof v.comandoPowerShell === 'string' && COMANDO_CLAUDE_CODE_POWERSHELL.test(v.comandoPowerShell)
      ? v.comandoPowerShell
      : null;
  return { extensao: v.extensao === true, servidor: comando !== null, comando, comandoPowerShell };
}

/** v1.4.0: o fim do "Ligar ao Claude" que veio da ponte, conferido. */
export function conferirFimAbrirExtensao(v: unknown): FimAbrirExtensao {
  if (!ehObjeto(v)) return { ok: false, erro: ERRO_ABRIR_EXTENSAO };
  if (v.ok === true) return { ok: true };
  return { ok: false, erro: frase(v.erro, ERRO_ABRIR_EXTENSAO) };
}

/**
 * Plataforma do desktop. v0.6.0: o perfil vai e volta do SQLite pela ponte do preload, nunca pelo
 * localStorage. v0.7.0: rodadas salvas de verdade (banco + pasta com os originais) e as peças lidas
 * do Windows. O renderer não confia no que vem da ponte: confere perfil, rodadas e peças.
 * v0.8.0: tutoriais (site oficial, pasta do log, "Abrir a pasta") e os arquivos achados pela procura.
 * v0.9.1: o FurMark 2 rodando pelo app (status, rodar, cancelar), com a resposta conferida, e o
 * plano de energia e o driver da GPU lidos do Windows.
 * v0.10.0: exportar o relatório (PDF e .md) pelo diálogo de salvar do processo principal.
 * v0.11.0: o link das fontes do FPS estimado (só a lista fixa de domínios).
 * v0.12.0: a bateria Blender pelo app (status, download, dispositivos, bateria e cancelar), com cada
 * resposta e cada aviso de progresso conferidos; o progresso é ouvido só durante a chamada.
 * v0.14.0: as dicas com IA (status, salvar, remover e testar a chave, pedir e cancelar), com cada resposta
 * conferida; a chave só vai no salvar e nunca vem de volta.
 * v1.4.0: o MCP local (a extensão e o servidor existem? abrir a extensão), com as respostas conferidas.
 */
export function criarPlataformaElectron(ponte: PonteBenchmaxxing): Plataforma {
  // Reserva em memória: se a ponte falhar, o app segue com o último perfil que conhece.
  let perfil: Perfil | null = null;
  // Uma leitura das peças por abertura (o processo principal também guarda a dele). Leitura que
  // falhou (`specs: null`) não fica guardada: a próxima tenta de novo, como no processo principal.
  let leitura: Promise<LeituraDoPc | null> | null = null;
  // A versão do Windows chega junto com qualquer leitura, até a que falhou nas peças.
  let windows: string | null = null;
  // v0.8.0: o `File` montado com os bytes de um arquivo achado lembra o caminho dele no disco: ao
  // salvar, o original vai pra pasta da rodada por esse caminho (não há arquivo solto pra o preload).
  const caminhosAchados = new WeakMap<File, string>();

  /**
   * v0.12.0: ouve o progresso do Blender durante uma chamada. Só passa o aviso com a forma que a chamada
   * espera (o evento é o mesmo pro download e pra bateria); a tela que lança não derruba nada. Devolve a
   * função que para de ouvir (que também não lança).
   */
  function ouvirProgresso<T>(conferir: (v: unknown) => T | null, aoProgresso: (p: T) => void): () => void {
    let parar: () => void;
    try {
      parar = ponte.aoProgressoBlender((bruto) => {
        const p = conferir(bruto);
        if (p === null) return;
        try {
          aoProgresso(p);
        } catch (erro) {
          console.warn('A tela não recebeu o progresso do Blender.', erro);
        }
      });
    } catch (erro) {
      console.warn('Não deu pra ouvir o progresso do Blender.', erro);
      return () => {};
    }
    return () => {
      try {
        parar();
      } catch (erro) {
        console.warn('Não deu pra parar de ouvir o progresso do Blender.', erro);
      }
    };
  }

  function lerOPc(): Promise<LeituraDoPc | null> {
    if (leitura) return leitura;
    const atual: Promise<LeituraDoPc | null> = ponte.lerSpecsDoPc().then(
      (lido) => {
        if (typeof lido?.windows === 'string' && lido.windows.length <= 200) windows = lido.windows;
        if (!lido || lido.specs === null) leitura = null;
        return lido;
      },
      (erro: unknown) => {
        console.warn('Não deu pra ler as peças do PC.', erro);
        leitura = null;
        return null;
      },
    );
    leitura = atual;
    return atual;
  }

  return {
    tipo: 'desktop',
    async lerArquivo(arquivo) {
      // Os números saem dos leitores (v0.8.0, no renderer); o original vai pra pasta da rodada ao salvar.
      const bytes = new Uint8Array(await arquivo.arrayBuffer());
      return { nome: arquivo.name, tamanhoBytes: arquivo.size, bytes, exemplo: false };
    },
    async lerSpecsDoPc() {
      const lido = await lerOPc();
      if (!lido || !ehSpecsPerfil(lido.specs)) return null;
      // v0.9.0: casamento com a base real (grava o baseId).
      return specsComBase(lido.specs);
    },
    async versaoDoWindows() {
      if (windows !== null) return windows;
      await (leitura ?? lerOPc());
      return windows;
    },
    async salvarRodada(rodada, arquivos) {
      const paraPonte: (ArquivoDaRodada | ArquivoAchadoDaRodada)[] = arquivos.map((a) => {
        const caminhoAchado = caminhosAchados.get(a.arquivo);
        return caminhoAchado ? { chave: a.chave, caminhoAchado } : a;
      });
      await ponte.salvarRodada(rodada, paraPonte);
    },
    async listarRodadas() {
      const lidas = await ponte.listarRodadas();
      if (!Array.isArray(lidas)) return [];
      return lidas.map(conferirRodada).filter((r): r is Rodada => r !== null);
    },
    async excluirRodada(id) {
      await ponte.excluirRodada(id);
    },
    async atualizarRodada(rodada) {
      await ponte.atualizarRodada(rodada);
    },
    async abrirPastaRodada(id) {
      await ponte.abrirPastaRodada(id);
    },
    async abrirSiteOficial(url) {
      await ponte.abrirSiteOficial(url);
    },
    async escolherPasta(atual) {
      const escolhida = await ponte.escolherPasta(atual);
      return typeof escolhida === 'string' && escolhida !== '' && escolhida.length <= 1024 ? escolhida : null;
    },
    async procurarArquivos(pedido) {
      return conferirAchados(await ponte.procurarArquivos(pedido));
    },
    async lerArquivoAchado(achado) {
      const bytes = await ponte.lerArquivoAchado(achado.caminho);
      if (!(bytes instanceof Uint8Array)) throw new Error('A leitura do arquivo achado não devolveu bytes.');
      const quando = Date.parse(achado.modificadoEm);
      // O ArrayBuffer próprio (o da ponte pode ser maior que os bytes do arquivo).
      const arquivo = new File([bytes.slice()], achado.nome, Number.isNaN(quando) ? {} : { lastModified: quando });
      caminhosAchados.set(arquivo, achado.caminho);
      return arquivo;
    },
    async abrirPastaDoPrograma(qual, pastaLog) {
      await ponte.abrirPastaDoPrograma(qual, pastaLog);
    },
    async furmarkStatus() {
      try {
        return conferirStatusFurmark(await ponte.furmarkStatus());
      } catch {
        return { instalado: false, caminho: null };
      }
    },
    async rodarFurmark() {
      try {
        return conferirFimFurmark(await ponte.rodarFurmark());
      } catch {
        return { ok: false, erro: ERRO_FURMARK };
      }
    },
    async cancelarFurmark() {
      try {
        await ponte.cancelarFurmark();
      } catch {
        // O processo principal já registrou; quem chama não tem o que fazer com o erro.
      }
    },
    async lerCondicoesDoPc() {
      try {
        return conferirCondicoes(await ponte.lerCondicoes());
      } catch (erro) {
        console.warn('Não deu pra ler o plano de energia e o driver do PC.', erro);
        return { planoEnergia: null, driverGpu: null };
      }
    },
    async exportarMarkdown(texto) {
      // O nome sugerido e a pasta saem do processo principal: daqui só vai o texto.
      try {
        return conferirFimExportar(await ponte.exportarMd(texto));
      } catch (erro) {
        console.warn('Não deu pra exportar o .md.', erro);
        return { ok: false, erro: ERRO_EXPORTAR };
      }
    },
    async exportarPdf(pedido) {
      try {
        return conferirFimExportar(await ponte.exportarPdf({ rodadaId: pedido.rodadaId, exemplo: pedido.exemplo }));
      } catch (erro) {
        console.warn('Não deu pra exportar o PDF.', erro);
        return { ok: false, erro: ERRO_EXPORTAR };
      }
    },
    relatorioPronto(ok) {
      ponte.relatorioPronto(ok).catch((erro: unknown) => {
        console.warn('Não deu pra avisar que o relatório está pronto.', erro);
      });
    },
    async abrirFonteFps(url) {
      // v0.11.0: conferido aqui também (o processo principal confere de novo): fora da lista nem vai.
      if (!ehFonteDeFps(url)) throw new Error('Este endereço não é de uma fonte da lista.');
      await ponte.abrirFonteFps(url);
    },
    async blenderStatus() {
      try {
        return conferirStatusBlender(await ponte.blenderStatus());
      } catch (erro) {
        console.warn('Não deu pra ver se o Blender está pronto.', erro);
        return conferirStatusBlender(null);
      }
    },
    async blenderBaixar(aoProgresso) {
      // Ouve antes de pedir: o primeiro aviso não se perde.
      const parar = ouvirProgresso(conferirProgressoBaixar, aoProgresso);
      try {
        return conferirFimBaixarBlender(await ponte.blenderBaixar());
      } catch (erro) {
        console.warn('Não deu pra baixar o Blender.', erro);
        return { ok: false, erro: ERRO_BAIXAR_BLENDER };
      } finally {
        parar();
      }
    },
    async blenderDispositivos(nomeGpu) {
      try {
        return conferirDispositivosBlender(await ponte.blenderDispositivos(nomeGpu));
      } catch (erro) {
        console.warn('Não deu pra listar os dispositivos do Blender.', erro);
        return { ok: false, erro: ERRO_DISPOSITIVOS_BLENDER };
      }
    },
    async blenderRodar(plano, aoProgresso) {
      const parar = ouvirProgresso(conferirProgressoBlender, aoProgresso);
      try {
        // Só os campos do plano vão (o processo principal confere de novo).
        const gpu = plano.gpu ? { tipo: plano.gpu.tipo, nome: plano.gpu.nome } : null;
        return conferirFimBlender(await ponte.blenderRodar({ cpu: plano.cpu === true, gpu }));
      } catch (erro) {
        console.warn('Não deu pra rodar o Blender.', erro);
        return fimFalhou();
      } finally {
        parar();
      }
    },
    async blenderCancelar() {
      try {
        await ponte.blenderCancelar();
      } catch (erro) {
        // O processo principal já registrou; quem chama não tem o que fazer com o erro.
        console.warn('Não deu pra cancelar o Blender.', erro);
      }
    },
    async iaStatus() {
      try {
        return conferirStatusIaPorProvedor(await ponte.iaStatus());
      } catch (erro) {
        console.warn('Não deu pra ver se há chave da IA salva.', erro);
        return conferirStatusIaPorProvedor(null);
      }
    },
    async iaSalvarChave(provedor, chave) {
      let fim: unknown;
      try {
        fim = await ponte.iaSalvarChave(provedor, chave);
      } catch {
        // Sem o erro no console: o pedido levava a chave.
        console.warn('Não deu pra salvar a chave da IA.');
        throw new Error(ERRO_SALVAR_CHAVE_IA);
      }
      const conferido = conferirFimSalvarChaveIa(fim, provedor);
      if (!conferido.ok) throw new Error(conferido.erro);
      return conferido.status;
    },
    async iaRemoverChave(provedor) {
      try {
        await ponte.iaRemoverChave(provedor);
      } catch (erro) {
        console.warn('Não deu pra remover a chave da IA.', erro);
        throw new Error(ERRO_REMOVER_CHAVE_IA, { cause: erro });
      }
    },
    async iaTestarChave(provedor) {
      try {
        return conferirFimTesteChaveIa(await ponte.iaTestarChave(provedor));
      } catch (erro) {
        console.warn('Não deu pra testar a chave da IA.', erro);
        return { ok: false, erro: ERRO_IA };
      }
    },
    async iaPedirDicas(provedor, contexto) {
      try {
        return conferirFimDicasIa(await ponte.iaPedirDicas(provedor, contexto), contexto.candidatos, provedor);
      } catch (erro) {
        console.warn('Não deu pra pedir as dicas da IA.', erro);
        return { ok: false, erro: ERRO_IA };
      }
    },
    async iaCancelar() {
      try {
        await ponte.iaCancelar();
      } catch (erro) {
        // O processo principal já registrou; quem chama não tem o que fazer com o erro.
        console.warn('Não deu pra cancelar o pedido da IA.', erro);
      }
    },
    async infoMcp() {
      try {
        return conferirInfoMcp(await ponte.infoMcp());
      } catch (erro) {
        console.warn('Não deu pra ver se a extensão do Claude está no app.', erro);
        return conferirInfoMcp(null);
      }
    },
    async abrirExtensaoClaude() {
      try {
        return conferirFimAbrirExtensao(await ponte.abrirExtensaoClaude());
      } catch (erro) {
        console.warn('Não deu pra abrir a extensão do Claude.', erro);
        return { ok: false, erro: ERRO_ABRIR_EXTENSAO };
      }
    },
    aoFurmarkDoClaude(ouvinte) {
      // v1.5.0: só um arquivo achado com a forma certa chega na tela (o `lerArquivoAchado` confere de novo).
      return ponte.aoFurmarkDoClaude((bruto) => {
        const arquivo = arquivoAchado(bruto);
        if (arquivo) ouvinte(arquivo);
      });
    },
    async lerPerfil() {
      try {
        // O renderer não confia no que vem: perfil que não passa na conferência vira null (boas-vindas).
        const lido = migrarPerfil(await ponte.lerPerfil());
        // Perfil de antes da 0.9.0: as peças que casam com a base pelo nome ganham o `baseId` (e o
        // perfil é gravado de novo, uma vez).
        perfil = lido ? perfilComBaseId(lido) : null;
        if (lido && perfil && perfil !== lido) {
          await ponte.salvarPerfil({ ...perfil, versao: VERSAO_PERFIL }).catch((erro: unknown) => {
            console.warn('Não deu pra gravar o id da base nas peças do perfil; fica só em memória.', erro);
          });
        }
      } catch (erro) {
        console.warn('Não deu pra ler o perfil do banco; segue com o que está em memória.', erro);
      }
      return perfil;
    },
    async salvarPerfil(novo) {
      perfil = { ...novo, versao: VERSAO_PERFIL };
      try {
        await ponte.salvarPerfil(perfil);
      } catch (erro) {
        console.warn('Não deu pra salvar o perfil no banco; ele fica só em memória.', erro);
      }
    },
  };
}
