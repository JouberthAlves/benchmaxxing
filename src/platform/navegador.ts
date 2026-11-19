import { rodadasExemplo } from '../data/exemplo';
import type { Rodada } from '../domain/tipos';
import type { Plataforma } from './plataforma';

const CHAVE = 'benchmaxxing:rodadas';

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

/** Implementação do navegador: não roda programa, não lê specs, arquivos só marcam "importado (exemplo)". */
export function criarPlataformaNavegador(): Plataforma {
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
