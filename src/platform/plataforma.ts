import { createContext, useContext } from 'react';
import type { Perfil, Rodada, Specs } from '../domain/tipos';

/** O que a plataforma devolve ao receber um arquivo de resultado. */
export interface ArquivoLido {
  nome: string;
  tamanhoBytes: number;
  /** true quando a leitura não é de verdade (v1 no navegador). */
  exemplo: boolean;
}

/**
 * Tudo que a interface precisa do "mundo de fora". Duas implementações: a do navegador
 * (platform/navegador.ts) e a do desktop (platform/electron.ts, v0.6.0), sem mexer nas telas.
 */
export interface Plataforma {
  lerArquivo(arquivo: File): Promise<ArquivoLido>;
  /** Pode rodar os benchs sozinho (desktop) ou não (navegador). */
  podeRodarPrograma(): boolean;
  /** Specs lidas do PC; null quando não dá pra ler (navegador usa o exemplo). */
  lerSpecsDoPc(): Promise<Specs | null>;
  salvarRodada(rodada: Rodada): Promise<void>;
  listarRodadas(): Promise<Rodada[]>;
  /** Perfil do usuário (iniciais, peças, jogos); null antes da primeira boas-vindas. */
  lerPerfil(): Promise<Perfil | null>;
  salvarPerfil(perfil: Perfil): Promise<void>;
}

export const PlataformaContexto = createContext<Plataforma | null>(null);

export function usePlataforma(): Plataforma {
  const p = useContext(PlataformaContexto);
  if (!p) throw new Error('PlataformaContexto sem valor');
  return p;
}
