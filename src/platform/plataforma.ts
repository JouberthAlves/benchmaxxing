import { createContext, useContext } from 'react';
import type { Perfil, Rodada, SpecsPerfil } from '../domain/tipos';
import type { ArquivoDaRodada } from './ponte';

export type { ArquivoDaRodada } from './ponte';

/** O que a plataforma devolve ao receber um arquivo de resultado. */
export interface ArquivoLido {
  nome: string;
  tamanhoBytes: number;
  /** true quando o arquivo não é guardado de verdade (navegador: só demonstração). */
  exemplo: boolean;
}

/**
 * Tudo que a interface precisa do "mundo de fora". Duas implementações: a do navegador
 * (platform/navegador.ts) e a do desktop (platform/electron.ts), sem mexer nas telas.
 */
export interface Plataforma {
  /** v0.7.0: o navegador é a demonstração (dados de exemplo ligados por padrão); o desktop, o app de verdade. */
  tipo: 'navegador' | 'desktop';
  lerArquivo(arquivo: File): Promise<ArquivoLido>;
  /** Pode rodar os benchs sozinho (desktop) ou não (navegador). */
  podeRodarPrograma(): boolean;
  /** Peças lidas do PC (fonte = null: o PC não sabe os watts); null quando não dá pra ler (navegador). */
  lerSpecsDoPc(): Promise<SpecsPerfil | null>;
  /** Versão e build do Windows (desktop); null no navegador. */
  versaoDoWindows(): Promise<string | null>;
  /** Grava a rodada; no desktop, também copia os originais pra pasta dela (o navegador ignora os arquivos). */
  salvarRodada(rodada: Rodada, arquivos: ArquivoDaRodada[]): Promise<void>;
  /** Só as rodadas salvas (o exemplo vem do `verExemplo`, nunca daqui). */
  listarRodadas(): Promise<Rodada[]>;
  excluirRodada(id: string): Promise<void>;
  /** Abre a pasta da rodada no Explorador (só no desktop). */
  abrirPastaRodada?(id: string): Promise<void>;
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
