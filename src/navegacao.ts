import { createContext, useContext } from 'react';

export type Aba = 'ranking' | 'nota' | 'nova-rodada' | 'comparar' | 'fps' | 'meu-pc' | 'rodadas' | 'configuracoes';

export interface ParametrosNav {
  /** Rodada aberta na aba Nota. */
  rodadaId?: string;
  /** Rodadas escolhidas na aba Comparar (b = null: só uma rodada). */
  compararA?: string;
  compararB?: string | null;
}

export type IrPara = (aba: Aba, parametros?: ParametrosNav) => void;

export const NavegacaoContexto = createContext<IrPara>(() => undefined);

export function useIrPara(): IrPara {
  return useContext(NavegacaoContexto);
}
