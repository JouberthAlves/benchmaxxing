/**
 * Conferência e migração do perfil gravado (v0.6.0: sai de platform/navegador.ts). O renderer
 * (navegador e desktop) e o processo principal do Electron usam as mesmas funções, então aqui não
 * entra nada de DOM nem de Electron.
 */
import { iniciaisCompletas } from './iniciais';
import { ehResolucao } from './jogos';
import { ehIdTema } from './temas';
import type { Armazenamento, IdPreparacao, Peca, Perfil, Preparacao, SpecsPerfil, TipoBateria } from './tipos';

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
 * desconhecida volta à Clássica).
 */
const OPCIONAIS_QUE_SAEM: Readonly<Record<string, (v: unknown) => boolean>> = {
  preparacao: ehPreparacao,
  tema: ehIdTema,
  bateria: ehTipoBateria,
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
 * mexe na `preparacao` (v0.8.0), no `tema` (v0.10.0) nem na `bateria` (v0.12.0), então o que já estava
 * salvo continua.
 */
export function perfilDaBoasVindas(atual: Perfil, novo: Perfil): Perfil {
  return {
    ...novo,
    ...(atual.preparacao ? { preparacao: atual.preparacao } : {}),
    ...(atual.tema ? { tema: atual.tema } : {}),
    ...(atual.bateria ? { bateria: atual.bateria } : {}),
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
