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
  /** v0.8.0: "Preparar a bateria" (Meu PC): abre a tela de preparar a bateria. */
  abrirPreparacao: () => void;
}

export const PerfilContexto = createContext<PerfilValor>({
  perfil: perfilExemplo,
  atualizarPerfil: () => undefined,
  abrirBoasVindas: () => undefined,
  abrirPreparacao: () => undefined,
});

export function usePerfil(): PerfilValor {
  return useContext(PerfilContexto);
}
