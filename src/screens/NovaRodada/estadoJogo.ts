import type { JogoAcompanhado, Resolucao } from '../../domain/tipos';
import type { Estado } from './bateria';

/** O que já foi feito com cada jogo acompanhado nesta rodada (passo 3 da Nova rodada). */
export interface EstadoJogo {
  estado: Estado;
  arquivo?: string;
  valores?: Record<string, string>;
  resolucao: Resolucao;
  preset: string;
}

/** Sem nada guardado: pendente, com a resolução e o preset do perfil. */
export function estadoDoJogo(jogo: JogoAcompanhado, guardados: Record<string, EstadoJogo>): EstadoJogo {
  return guardados[jogo.id] ?? { estado: 'pendente', resolucao: jogo.resolucao, preset: jogo.preset };
}
