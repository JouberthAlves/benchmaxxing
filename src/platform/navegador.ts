import { rodadasExemplo } from '../data/exemplo';
import { migrarPerfil, VERSAO_PERFIL } from '../domain/perfil';
import type { Perfil, Rodada } from '../domain/tipos';
import type { Plataforma } from './plataforma';

const CHAVE = 'benchmaxxing:rodadas';
/** Perfil do usuário (v0.4.0), só no navegador. No desktop vai para o SQLite (platform/electron.ts). */
const CHAVE_PERFIL = 'benchmaxxing.perfil.v1';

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

/** O que o perfil não usa: no desktop (v0.6.0) estas partes continuam iguais às do navegador até a 0.7.0. */
export type PartesSemPerfil = Omit<Plataforma, 'lerPerfil' | 'salvarPerfil'>;

/**
 * Arquivos, programas, specs e rodadas do navegador: não roda programa, não lê specs, arquivos só
 * marcam "importado (exemplo)" e as rodadas ficam no localStorage (memória como reserva).
 */
export function criarPartesDoNavegador(): PartesSemPerfil {
  let salvas: Rodada[] = lerSalvas();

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
  };
}

/** Implementação do navegador: as partes acima mais o perfil no localStorage. */
export function criarPlataformaNavegador(): Plataforma {
  let perfil: Perfil | null = lerPerfilSalvo();

  return {
    ...criarPartesDoNavegador(),
    async lerPerfil() {
      return perfil;
    },
    async salvarPerfil(novo) {
      perfil = { ...novo, versao: VERSAO_PERFIL };
      gravarPerfil(novo);
    },
  };
}
