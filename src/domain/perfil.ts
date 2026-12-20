/**
 * Conferência e migração do perfil gravado (v0.6.0: sai de platform/navegador.ts). O renderer
 * (navegador e desktop) e o processo principal do Electron usam as mesmas funções, então aqui não
 * entra nada de DOM nem de Electron.
 */
import { ehProvedorIa } from './ia/provedor';
import { iniciaisCompletas } from './iniciais';
import { ehResolucao, JOGOS_CONHECIDOS, MAX_JOGOS, MAX_NOME_JOGO, MAX_TRECHO } from './jogos';
import { ehIdTema } from './temas';
import type {
  Armazenamento,
  AvisoDispensado,
  IdPreparacao,
  PecaAfetada,
  Peca,
  Perfil,
  Preparacao,
  SpecsPerfil,
  TipoBateria,
} from './tipos';

/** Versão do formato do perfil gravado. */
export const VERSAO_PERFIL = 1;

/** v0.12.0: as baterias de testes, na ordem da aba Configurações. */
export const TIPOS_BATERIA: readonly TipoBateria[] = ['classica', 'blender'];

/** v0.12.0: a bateria de quem nunca escolheu (perfil ou rodada sem o campo `bateria`). */
export const BATERIA_PADRAO: TipoBateria = 'classica';

/** v0.12.0: o nome de cada bateria na tela (Configurações, Ranking, Rodadas, relatório). */
export const NOME_BATERIA: Readonly<Record<TipoBateria, string>> = { classica: 'Clássica', blender: 'Blender' };

export function ehTipoBateria(v: unknown): v is TipoBateria {
  return typeof v === 'string' && (TIPOS_BATERIA as readonly string[]).includes(v);
}

/**
 * v0.12.0: a bateria que vale para um perfil ou uma rodada: sem o campo (perfis e rodadas de antes da
 * 0.12.0), ou com um valor que não é bateria, a Clássica.
 */
export function bateriaDe(x: { bateria?: unknown }): TipoBateria {
  return ehTipoBateria(x.bateria) ? x.bateria : BATERIA_PADRAO;
}

const TIPOS_DISCO: readonly string[] = ['NVMe', 'SATA SSD', 'HD'];
/** DDR4 e DDR5 (v0.9.0: as duas têm nota). */
const TIPOS_DDR: readonly string[] = ['DDR4', 'DDR5'];

export function ehObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Array sem buracos: o `every` pula os buracos de um array esparso (que o structured clone do IPC
 * mantém) e o JSON grava cada um como `null`, que a próxima leitura recusa.
 */
export function ehListaDensa(v: unknown): v is unknown[] {
  return Array.isArray(v) && Object.keys(v).length === v.length;
}

/** Teto do `baseId` (os ids da base têm menos de 60 caracteres). */
export const MAX_BASE_ID = 80;

/** v0.9.0: o `baseId`, quando há, é um texto curto que não é vazio. */
function ehBaseIdOpcional(v: unknown): boolean {
  return v === undefined || (typeof v === 'string' && v !== '' && v.length <= MAX_BASE_ID);
}

/** Peça (CPU, GPU, placa): objeto com nome string e detalhes de texto (detalhePeca lê os valores). */
function ehPeca(v: unknown): boolean {
  return (
    ehObjeto(v) &&
    typeof v.nome === 'string' &&
    ehObjeto(v.detalhes) &&
    Object.values(v.detalhes).every((d) => typeof d === 'string') &&
    ehBaseIdOpcional(v.baseId)
  );
}

export function ehNumero(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function ehRam(v: unknown): boolean {
  return ehObjeto(v) && ehNumero(v.gb) && ehNumero(v.mhz) && ehNumero(v.modulos) && TIPOS_DDR.includes(v.ddr as string);
}

function ehDisco(v: unknown): boolean {
  return (
    ehObjeto(v) &&
    typeof v.nome === 'string' &&
    TIPOS_DISCO.includes(v.tipo as string) &&
    ehNumero(v.gb) &&
    ehBaseIdOpcional(v.baseId)
  );
}

function ehFonte(v: unknown): boolean {
  return v === null || (ehObjeto(v) && ehNumero(v.watts) && v.watts > 0 && typeof v.certificacao === 'string');
}

function ehJogo(v: unknown): boolean {
  return (
    ehObjeto(v) &&
    typeof v.id === 'string' &&
    v.id !== '' &&
    typeof v.nome === 'string' &&
    ehResolucao(v.resolucao) &&
    typeof v.preset === 'string' &&
    typeof v.trecho === 'string'
  );
}

/** Os programas da "Preparar a bateria" (v0.8.0), na ordem da tela. */
export const IDS_PREPARACAO: readonly IdPreparacao[] = ['hwinfo', 'cpuz', 'furmark2', 'crystaldiskmark', 'cyberpunk'];

/** Teto do caminho da pasta do log (o mesmo dos caminhos que o processo principal aceita). */
export const MAX_CAMINHO_PASTA = 1024;

/**
 * A preparação da bateria (v0.8.0, campo opcional do perfil): `feitos` só com os programas
 * conhecidos, `concluida` booleano e a pasta do log, quando há, um texto que não é vazio.
 */
export function ehPreparacao(v: unknown): v is Preparacao {
  if (!ehObjeto(v) || typeof v.concluida !== 'boolean') return false;
  if (!Array.isArray(v.feitos) || v.feitos.length > IDS_PREPARACAO.length * 2) return false;
  if (!v.feitos.every((f) => IDS_PREPARACAO.includes(f as IdPreparacao))) return false;
  const pasta = v.pastaLogHwinfo;
  return pasta === undefined || (typeof pasta === 'string' && pasta.trim() !== '' && pasta.length <= MAX_CAMINHO_PASTA);
}

/* ------------------------------------------------------------------ */
/* v0.14.0: avisos dispensados                                         */
/* ------------------------------------------------------------------ */

/** v0.14.0: quantos avisos dispensados o perfil guarda. */
export const MAX_AVISOS_DISPENSADOS = 50;

/** v0.14.0: o id de um aviso (o mesmo `ID_AVISO_VALIDO` da rodada; aqui pra não importar a rodada). */
const ID_AVISO = /^[a-z0-9-]{1,60}$/;

/** Data ISO (AAAA-MM-DD, com hora e fuso opcionais), como as da rodada. */
const DATA_ISO = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?)?$/;

/**
 * v0.14.0: as peças do "o que mudou" (as de `PECAS_AFETADAS` em `mudancas.ts`, que importa daqui; um
 * teste confere que são as mesmas).
 */
export const PECAS_DE_AVISO: readonly PecaAfetada[] = ['cpu', 'gpu', 'disco', 'ram', 'placa', 'fonte', 'fans'];

function ehAvisoDispensado(v: unknown): v is AvisoDispensado {
  return (
    ehObjeto(v) &&
    typeof v.id === 'string' &&
    ID_AVISO.test(v.id) &&
    (v.valor === null || ehNumero(v.valor)) &&
    typeof v.data === 'string' &&
    DATA_ISO.test(v.data) &&
    (v.peca === null || PECAS_DE_AVISO.includes(v.peca as PecaAfetada))
  );
}

/** v0.14.0: os avisos dispensados (campo opcional do perfil): até 50, um por id. */
export function ehAvisosDispensados(v: unknown): v is AvisoDispensado[] {
  return (
    ehListaDensa(v) &&
    v.length <= MAX_AVISOS_DISPENSADOS &&
    v.every(ehAvisoDispensado) &&
    new Set(v.map((d) => d.id)).size === v.length
  );
}

/** v0.14.0: cópia só com os campos de cada aviso dispensado (quem chama já conferiu). */
export function limparAvisosDispensados(lista: readonly AvisoDispensado[]): AvisoDispensado[] {
  return lista.map(({ id, valor, data, peca }) => ({ id, valor, data, peca }));
}

/** Confere o perfil inteiro: um campo errado (de versão velha ou editado à mão) não pode derrubar uma tela. */
export function ehPerfil(dado: unknown): dado is Perfil {
  if (!ehObjeto(dado)) return false;
  const { iniciais, boasVindasConcluida, jogos, specs } = dado;
  if (typeof boasVindasConcluida !== 'boolean' || typeof iniciais !== 'string') return false;
  // Concluída a boas-vindas, as iniciais têm as 3 letras; antes disso podem estar pela metade.
  if (boasVindasConcluida ? !iniciaisCompletas(iniciais) : !/^[A-Z]{0,3}$/.test(iniciais)) return false;
  if (dado.specsDeExemplo !== undefined && typeof dado.specsDeExemplo !== 'boolean') return false;
  if (!Array.isArray(jogos) || !jogos.every(ehJogo)) return false;
  if (dado.preparacao !== undefined && !ehPreparacao(dado.preparacao)) return false;
  if (dado.tema !== undefined && !ehIdTema(dado.tema)) return false;
  if (dado.bateria !== undefined && !ehTipoBateria(dado.bateria)) return false;
  if (dado.avisosDispensados !== undefined && !ehAvisosDispensados(dado.avisosDispensados)) return false;
  if (dado.provedorIa !== undefined && !ehProvedorIa(dado.provedorIa)) return false;
  if (dado.claudePodePedirTestes !== undefined && typeof dado.claudePodePedirTestes !== 'boolean') return false;
  return ehSpecsPerfil(specs);
}

/** As peças do perfil (também as lidas do PC no desktop, que o renderer confere antes de usar). */
export function ehSpecsPerfil(specs: unknown): specs is SpecsPerfil {
  if (!ehObjeto(specs)) return false;
  return (
    ehPeca(specs.cpu) &&
    ehPeca(specs.gpu) &&
    (specs.placa === null || ehPeca(specs.placa)) &&
    ehRam(specs.ram) &&
    ehListaDensa(specs.armazenamento) &&
    specs.armazenamento.every(ehDisco) &&
    ehFonte(specs.fonte)
  );
}

/* ------------------------------------------------------------------ */
/* v0.13.0: limites ao salvar (processo principal)                     */
/* ------------------------------------------------------------------ */

/**
 * v0.13.0: os limites que os campos já impõem, conferidos de novo no `perfil:salvar` e no
 * `rodadas:salvar` (quem chama a ponte direto, sem o formulário). Só no caminho de salvar: o `ehPerfil`
 * e o `ehSpecsPerfil` também guardam a leitura e continuam como estão. Os números copiam os de
 * `pecas.ts` (`WATTS_MIN`, `WATTS_MAX`, `LIMITES_RAM`), que não entra aqui pra não trazer a base de
 * peças pro processo principal; o teste confere que são os mesmos.
 */
export const LIMITES_PERFIL = {
  /** Nome de peça, de disco, da certificação e cada detalhe (os nomes lidos do Windows vão até 200). */
  texto: 200,
  /** Chaves de `detalhes` numa peça. */
  detalhes: 20,
  wattsMin: 100,
  wattsMax: 2000,
  ramGb: { min: 1, max: 2048 },
  /**
   * v0.13.0: só o teto do campo. Embaixo vale qualquer inteiro positivo (0 = velocidade não lida do PC),
   * porque a leitura do Windows copia o ConfiguredClockSpeed como vem, e SMBIOS antigo dá o clock e não
   * os MT/s (DDR3-1333 lida como 667). Recusar isso travava todo perfil:salvar e rodadas:salvar no PC.
   */
  ramMhzMax: 12000,
  /** v0.13.0: mais folgado que os 16 pentes do campo: estação de trabalho e servidor leem mais que isso. */
  ramModulos: { min: 1, max: 64 },
  discoGbMax: 9_999_999,
  /** v0.13.0: os 50 do "+ Outro jogo" (`MAX_JOGOS`) mais os chips dos jogos conhecidos, ligados depois. */
  jogos: MAX_JOGOS + JOGOS_CONHECIDOS.length,
  idJogo: 80,
  preset: 60,
} as const;

function inteiroEntre(n: number, min: number, max: number): boolean {
  return Number.isInteger(n) && n >= min && n <= max;
}

function textoCurto(t: string): boolean {
  return t.length <= LIMITES_PERFIL.texto;
}

function pecaNosLimites(p: Peca, tipo: Peca['tipo']): boolean {
  const detalhes = Object.values(p.detalhes);
  return p.tipo === tipo && textoCurto(p.nome) && detalhes.length <= LIMITES_PERFIL.detalhes && detalhes.every(textoCurto);
}

/** v0.13.0: as peças (do perfil ou gravadas na rodada) nos limites dos campos. Quem chama já conferiu a forma. */
export function specsNosLimites(s: SpecsPerfil): boolean {
  const L = LIMITES_PERFIL;
  const { ram, fonte } = s;
  return (
    pecaNosLimites(s.cpu, 'cpu') &&
    pecaNosLimites(s.gpu, 'gpu') &&
    (s.placa === null || pecaNosLimites(s.placa, 'placa')) &&
    inteiroEntre(ram.gb, L.ramGb.min, L.ramGb.max) &&
    inteiroEntre(ram.modulos, L.ramModulos.min, L.ramModulos.max) &&
    inteiroEntre(ram.mhz, 0, L.ramMhzMax) &&
    (fonte === null || (inteiroEntre(fonte.watts, L.wattsMin, L.wattsMax) && textoCurto(fonte.certificacao))) &&
    s.armazenamento.every((d) => textoCurto(d.nome) && inteiroEntre(d.gb, 0, L.discoGbMax))
  );
}

/**
 * v0.13.0: o perfil inteiro nos limites dos campos: as peças (`specsNosLimites`) e os jogos (até 57, id
 * até 80, nome até 60, trecho até 80, preset até 60). Quem chama já conferiu a forma (`migrarPerfil`).
 * v0.14.0: e os avisos dispensados (até 50, id até 60, `ehAvisosDispensados`).
 */
export function perfilNosLimites(p: Perfil): boolean {
  const L = LIMITES_PERFIL;
  return (
    specsNosLimites(p.specs) &&
    (p.avisosDispensados === undefined || ehAvisosDispensados(p.avisosDispensados)) &&
    p.jogos.length <= L.jogos &&
    p.jogos.every(
      (j) =>
        j.id.length <= L.idJogo &&
        j.nome.length <= MAX_NOME_JOGO &&
        j.trecho.length <= MAX_TRECHO &&
        j.preset.length <= L.preset,
    )
  );
}

function limparPeca(peca: Peca): Peca {
  return {
    tipo: peca.tipo,
    nome: peca.nome,
    detalhes: { ...peca.detalhes },
    ...(peca.baseId === undefined ? {} : { baseId: peca.baseId }),
  };
}

function limparDisco(d: Armazenamento): Armazenamento {
  return { nome: d.nome, tipo: d.tipo, gb: d.gb, ...(d.baseId === undefined ? {} : { baseId: d.baseId }) };
}

/**
 * Cópia só com os campos das peças (quem chama já conferiu com `ehSpecsPerfil`): extras não vão pro
 * banco. Usada no perfil e nas peças gravadas na rodada (v0.9.0).
 */
export function limparSpecsPerfil(specs: SpecsPerfil): SpecsPerfil {
  return {
    cpu: limparPeca(specs.cpu),
    gpu: limparPeca(specs.gpu),
    placa: specs.placa === null ? null : limparPeca(specs.placa),
    fonte: specs.fonte === null ? null : { watts: specs.fonte.watts, certificacao: specs.fonte.certificacao },
    ram: { gb: specs.ram.gb, mhz: specs.ram.mhz, modulos: specs.ram.modulos, ddr: specs.ram.ddr },
    armazenamento: specs.armazenamento.map(limparDisco),
  };
}

/**
 * Campos opcionais que saem sozinhos quando não passam na conferência: um deles errado não pode jogar
 * fora as iniciais e as peças. v0.8.0: a `preparacao`; v0.10.0: o `tema` (um tema que esta versão não
 * conhece, gravado por um app mais novo, volta ao padrão); v0.12.0: a `bateria` (uma bateria
 * desconhecida volta à Clássica); v0.14.0: os `avisosDispensados` (uma lista estragada some e os
 * avisos voltam a aparecer); v0.15.0: o `provedorIa` (um provedor desconhecido volta à Anthropic);
 * v1.5.0: o `claudePodePedirTestes` (um valor que não é booleano volta a desligado).
 */
const OPCIONAIS_QUE_SAEM: Readonly<Record<string, (v: unknown) => boolean>> = {
  preparacao: ehPreparacao,
  tema: ehIdTema,
  bateria: ehTipoBateria,
  avisosDispensados: ehAvisosDispensados,
  provedorIa: ehProvedorIa,
  claudePodePedirTestes: (v) => typeof v === 'boolean',
};

/**
 * Lê o perfil gravado, de qualquer versão. Versão 1: só confere. Sem versão (gravado antes da
 * v0.4.0 final): se passa na conferência, vira versão 1. O resto (versão desconhecida, campo
 * errado) é descartado: devolve null e o app cai no perfil de exemplo, com a boas-vindas.
 * Os opcionais de `OPCIONAIS_QUE_SAEM` que não passam na conferência saem sozinhos.
 */
export function migrarPerfil(dado: unknown): Perfil | null {
  if (!ehObjeto(dado)) return null;
  if (dado.versao !== undefined && dado.versao !== VERSAO_PERFIL) return null;
  const errados = Object.entries(OPCIONAIS_QUE_SAEM)
    .filter(([k, confere]) => dado[k] !== undefined && !confere(dado[k]))
    .map(([k]) => k);
  const semOpcionalErrado =
    errados.length > 0 ? Object.fromEntries(Object.entries(dado).filter(([k]) => !errados.includes(k))) : dado;
  return ehPerfil(semOpcionalErrado) ? { ...semOpcionalErrado, versao: VERSAO_PERFIL } : null;
}

/**
 * O perfil que a boas-vindas devolve (iniciais, peças, jogos) por cima do atual: a boas-vindas não
 * mexe na `preparacao` (v0.8.0), no `tema` (v0.10.0), na `bateria` (v0.12.0), nos
 * `avisosDispensados` (v0.14.0), no `provedorIa` (v0.15.0) nem no `claudePodePedirTestes` (v1.5.0),
 * então o que já estava salvo continua.
 */
export function perfilDaBoasVindas(atual: Perfil, novo: Perfil): Perfil {
  return {
    ...novo,
    ...(atual.preparacao ? { preparacao: atual.preparacao } : {}),
    ...(atual.tema ? { tema: atual.tema } : {}),
    ...(atual.bateria ? { bateria: atual.bateria } : {}),
    ...(atual.avisosDispensados ? { avisosDispensados: atual.avisosDispensados } : {}),
    ...(atual.provedorIa ? { provedorIa: atual.provedorIa } : {}),
    ...(atual.claudePodePedirTestes !== undefined ? { claudePodePedirTestes: atual.claudePodePedirTestes } : {}),
  };
}

/**
 * A "Preparar a bateria" abre sozinha antes da primeira rodada (v0.8.0): ao entrar na Nova rodada sem
 * nenhuma rodada salva e sem a preparação concluída (e sem ter pulado nesta abertura do app).
 */
export function preparacaoAbreSozinha(e: {
  naNovaRodada: boolean;
  carregando: boolean;
  rodadasSalvas: number;
  preparacao: Preparacao | undefined;
  pulada: boolean;
}): boolean {
  return e.naNovaRodada && !e.carregando && e.rodadasSalvas === 0 && !e.preparacao?.concluida && !e.pulada;
}
