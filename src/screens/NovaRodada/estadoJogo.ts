import type { JogoAcompanhado, Resolucao } from '../../domain/tipos';
import type { Estado } from './bateria';

/** O que já foi feito com cada jogo acompanhado nesta rodada (passo 3 da Nova rodada). */
export interface EstadoJogo {
  estado: Estado;
  /** Nome do arquivo solto ("summary.json + frames.csv" quando são os dois do Cyberpunk). */
  arquivo?: string;
  /** Digitado; num jogo importado, as correções feitas à mão. */
  valores?: Record<string, string>;
  /** v0.8.0 (Cyberpunk 2077): os números lidos do summary.json e do frames.csv. */
  importados?: Record<string, number>;
  avisos?: string[];
  erro?: string;
  resolucao: Resolucao;
  preset: string;
}

/** Sem nada guardado: pendente, com a resolução e o preset do perfil. */
export function estadoDoJogo(jogo: JogoAcompanhado, guardados: Record<string, EstadoJogo>): EstadoJogo {
  return guardados[jogo.id] ?? { estado: 'pendente', resolucao: jogo.resolucao, preset: jogo.preset };
}

/** O único jogo com leitor de arquivo (v0.8.0); CapFrameX e PresentMon ficam pra depois. */
export const ID_CYBERPUNK = 'cyberpunk-2077';
