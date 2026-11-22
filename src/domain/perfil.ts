/**
 * Conferência e migração do perfil gravado (v0.6.0: sai de platform/navegador.ts). O renderer
 * (navegador e desktop) e o processo principal do Electron usam as mesmas funções, então aqui não
 * entra nada de DOM nem de Electron.
 */
import { iniciaisCompletas } from './iniciais';
import { ehResolucao } from './jogos';
import type { Perfil, SpecsPerfil } from './tipos';

/** Versão do formato do perfil gravado. */
export const VERSAO_PERFIL = 1;

const TIPOS_DISCO: readonly string[] = ['NVMe', 'SATA SSD', 'HD'];
/** v0.7.0: DDR5 é aceita (o PC pode ter); ela só não tem nota ainda (a base é só DDR4). */
const TIPOS_DDR: readonly string[] = ['DDR4', 'DDR5'];

export function ehObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Peça (CPU, GPU, placa): objeto com nome string e detalhes de texto (detalhePeca lê os valores). */
function ehPeca(v: unknown): boolean {
  return (
    ehObjeto(v) &&
    typeof v.nome === 'string' &&
    ehObjeto(v.detalhes) &&
    Object.values(v.detalhes).every((d) => typeof d === 'string')
  );
}

export function ehNumero(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function ehRam(v: unknown): boolean {
  return ehObjeto(v) && ehNumero(v.gb) && ehNumero(v.mhz) && ehNumero(v.modulos) && TIPOS_DDR.includes(v.ddr as string);
}

function ehDisco(v: unknown): boolean {
  return ehObjeto(v) && typeof v.nome === 'string' && TIPOS_DISCO.includes(v.tipo as string) && ehNumero(v.gb);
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

/** Confere o perfil inteiro: um campo errado (de versão velha ou editado à mão) não pode derrubar uma tela. */
export function ehPerfil(dado: unknown): dado is Perfil {
  if (!ehObjeto(dado)) return false;
  const { iniciais, boasVindasConcluida, jogos, specs } = dado;
  if (typeof boasVindasConcluida !== 'boolean' || typeof iniciais !== 'string') return false;
  // Concluída a boas-vindas, as iniciais têm as 3 letras; antes disso podem estar pela metade.
  if (boasVindasConcluida ? !iniciaisCompletas(iniciais) : !/^[A-Z]{0,3}$/.test(iniciais)) return false;
  if (dado.specsDeExemplo !== undefined && typeof dado.specsDeExemplo !== 'boolean') return false;
  if (!Array.isArray(jogos) || !jogos.every(ehJogo)) return false;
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
    Array.isArray(specs.armazenamento) &&
    specs.armazenamento.every(ehDisco) &&
    ehFonte(specs.fonte)
  );
}

/**
 * Lê o perfil gravado, de qualquer versão. Versão 1: só confere. Sem versão (gravado antes da
 * v0.4.0 final): se passa na conferência, vira versão 1. O resto (versão desconhecida, campo
 * errado) é descartado: devolve null e o app cai no perfil de exemplo, com a boas-vindas.
 */
export function migrarPerfil(dado: unknown): Perfil | null {
  if (!ehObjeto(dado)) return null;
  if (dado.versao !== undefined && dado.versao !== VERSAO_PERFIL) return null;
  return ehPerfil(dado) ? { ...dado, versao: VERSAO_PERFIL } : null;
}
