import { createContext, useContext } from 'react';
import { perfilExemplo } from './data/exemplo';
import type { Perfil } from './domain/tipos';

/**
 * Perfil do usuário para o app inteiro (v0.4.0): iniciais do Ranking, peças do Meu PC, jogos
 * acompanhados. Quem grava é o App (via Plataforma: localStorage no navegador, SQLite no Electron).
 */
export interface PerfilValor {
  perfil: Perfil;
  atualizarPerfil: (mudar: Perfil | ((atual: Perfil) => Perfil)) => void;
  /** "Ver a boas-vindas de novo" (Meu PC): reabre a boas-vindas já preenchida. */
  abrirBoasVindas: () => void;
}

export const PerfilContexto = createContext<PerfilValor>({
  perfil: perfilExemplo,
  atualizarPerfil: () => undefined,
  abrirBoasVindas: () => undefined,
});

export function usePerfil(): PerfilValor {
  return useContext(PerfilContexto);
}
