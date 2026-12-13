import { idDoJogo, idNovoJogo, JOGOS_CONHECIDOS, MAX_JOGOS, mesmoNome, sugerirJogo } from '../../domain/jogos';
import type { JogoAcompanhado, Rodada } from '../../domain/tipos';

/** Jogos medidos em alguma rodada (inclusive os que não são mais acompanhados): id e nome guardado. */
function jogosMedidos(rodadas: readonly Rodada[]): { id: string; nome: string }[] {
  return rodadas.flatMap((r) => (r.jogos ?? []).map((m) => ({ id: m.jogoId, nome: m.nome })));
}

/**
 * v0.13.0 (saiu do EscolhaJogos): o jogo do nome digitado em "+ Outro jogo", ou a mensagem de erro.
 * Voltar a acompanhar um jogo já medido usa o mesmo id, pra comparação seguir.
 */
export function novoOutroJogo(
  digitado: string,
  jogos: readonly JogoAcompanhado[],
  rodadas: readonly Rodada[],
): JogoAcompanhado | string {
  const nome = digitado.trim().replace(/\s+/g, ' ');
  if (!nome) return 'Digite o nome do jogo.';
  // Repetido só quando o nome já existe (sem diferença de maiúsculas), não quando o id coincide.
  if (JOGOS_CONHECIDOS.some((j) => mesmoNome(j.nome, nome))) return 'Esse jogo já está na lista: é só ligar o chip dele.';
  if (jogos.some((j) => mesmoNome(j.nome, nome))) return 'Esse jogo já está na lista.';
  // v0.13.0: sem teto aqui, o 51º jogo fazia o perfil:salvar recusar tudo dali em diante, sem aviso.
  if (jogos.length >= MAX_JOGOS) return `Limite de ${MAX_JOGOS} jogos acompanhados: desligue um pra adicionar outro.`;
  const escolhidos = new Set(jogos.map((j) => j.id));
  const idsConhecidos = JOGOS_CONHECIDOS.map((j) => idDoJogo(j.nome));
  const medidos = jogosMedidos(rodadas);
  const antigo = medidos.find((m) => mesmoNome(m.nome, nome) && !escolhidos.has(m.id));
  const ocupados = new Set([...escolhidos, ...idsConhecidos, ...medidos.map((m) => m.id)]);
  return sugerirJogo(nome, antigo?.id ?? idNovoJogo(nome, ocupados));
}

/**
 * v0.13.0: a lista que "Salvar jogos" (diálogo) e "Concluir" (boas-vindas) gravam. O nome digitado em
 * "+ Outro jogo" e ainda não adicionado entra na lista (antes sumia sem aviso); se ele não vale, volta
 * o erro pra mostrar no campo, e nada é gravado. Campo fechado ou vazio: a lista como está.
 */
export function jogosParaSalvar(
  digitado: string | null,
  jogos: readonly JogoAcompanhado[],
  rodadas: readonly Rodada[],
): { jogos: JogoAcompanhado[] } | { erro: string } {
  if (digitado === null || !digitado.trim()) return { jogos: [...jogos] };
  const novo = novoOutroJogo(digitado, jogos, rodadas);
  return typeof novo === 'string' ? { erro: novo } : { jogos: [...jogos, novo] };
}
