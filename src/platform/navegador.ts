import { rodadasExemplo } from '../data/exemplo';
import { iniciaisCompletas } from '../domain/iniciais';
import { ehResolucao } from '../domain/jogos';
import type { Perfil, Rodada } from '../domain/tipos';
import type { Plataforma } from './plataforma';

const CHAVE = 'benchmaxxing:rodadas';
/** Perfil do usuário (v0.4.0). No Electron vai para o SQLite. */
const CHAVE_PERFIL = 'benchmaxxing.perfil.v1';
/** Versão do formato do perfil gravado. */
const VERSAO_PERFIL = 1;

function lerSalvas(): Rodada[] {
  try {
    const bruto = window.localStorage.getItem(CHAVE);
    if (!bruto) return [];
    const dado: unknown = JSON.parse(bruto);
    return Array.isArray(dado) ? (dado as Rodada[]) : [];
  } catch {
    return [];
  }
}

function gravarSalvas(rodadas: Rodada[]): void {
  try {
    window.localStorage.setItem(CHAVE, JSON.stringify(rodadas));
  } catch {
    // Sem localStorage (modo privado, bloqueado): fica só em memória.
  }
}

const TIPOS_DISCO: readonly string[] = ['NVMe', 'SATA SSD', 'HD'];

function ehObjeto(v: unknown): v is Record<string, unknown> {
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

function ehNumero(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v);
}

function ehRam(v: unknown): boolean {
  return ehObjeto(v) && ehNumero(v.gb) && ehNumero(v.mhz) && ehNumero(v.modulos) && v.ddr === 'DDR4';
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
function ehPerfil(dado: unknown): dado is Perfil {
  if (!ehObjeto(dado)) return false;
  const { iniciais, boasVindasConcluida, jogos, specs } = dado;
  if (typeof boasVindasConcluida !== 'boolean' || typeof iniciais !== 'string') return false;
  // Concluída a boas-vindas, as iniciais têm as 3 letras; antes disso podem estar pela metade.
  if (boasVindasConcluida ? !iniciaisCompletas(iniciais) : !/^[A-Z]{0,3}$/.test(iniciais)) return false;
  if (dado.specsDeExemplo !== undefined && typeof dado.specsDeExemplo !== 'boolean') return false;
  if (!Array.isArray(jogos) || !jogos.every(ehJogo)) return false;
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

function lerPerfilSalvo(): Perfil | null {
  try {
    const bruto = window.localStorage.getItem(CHAVE_PERFIL);
    if (!bruto) return null;
    const perfil = migrarPerfil(JSON.parse(bruto));
    if (!perfil) window.localStorage.removeItem(CHAVE_PERFIL);
    return perfil;
  } catch {
    // JSON quebrado ou sem localStorage: descarta e começa do perfil de exemplo.
    return null;
  }
}

function gravarPerfil(perfil: Perfil): void {
  try {
    window.localStorage.setItem(CHAVE_PERFIL, JSON.stringify({ ...perfil, versao: VERSAO_PERFIL }));
  } catch {
    // Sem localStorage: o perfil fica só em memória enquanto o app estiver aberto.
  }
}

/** Implementação do navegador: não roda programa, não lê specs, arquivos só marcam "importado (exemplo)". */
export function criarPlataformaNavegador(): Plataforma {
  let salvas: Rodada[] = lerSalvas();
  let perfil: Perfil | null = lerPerfilSalvo();

  return {
    async lerArquivo(arquivo) {
      return { nome: arquivo.name, tamanhoBytes: arquivo.size, exemplo: true };
    },
    podeRodarPrograma() {
      return false;
    },
    async lerSpecsDoPc() {
      return null;
    },
    async salvarRodada(rodada) {
      salvas = [...salvas.filter((r) => r.id !== rodada.id), rodada];
      gravarSalvas(salvas);
    },
    async listarRodadas() {
      const ids = new Set(rodadasExemplo.map((r) => r.id));
      return [...rodadasExemplo, ...salvas.filter((r) => !ids.has(r.id))];
    },
    async lerPerfil() {
      return perfil;
    },
    async salvarPerfil(novo) {
      perfil = { ...novo, versao: VERSAO_PERFIL };
      gravarPerfil(novo);
    },
  };
}
