/**
 * v0.14.0: os textos e a conferência do bloco "Dicas com IA (opcional)" das Configurações. A chave só
 * passa por aqui no caminho pro processo principal (que guarda cifrada); a tela nunca recebe ela de volta.
 */
import type { StatusIa } from '../../platform/plataforma';

/** v0.14.0: o prefixo das chaves da API da Anthropic ("sk-ant-api03-…"). */
export const PREFIXO_CHAVE = 'sk-ant-';

/** v0.14.0: o teto da chave colada (as de verdade têm pouco mais de 100 caracteres). */
export const MAX_CHAVE = 300;

export type ChaveConferida = { ok: true; chave: string } | { ok: false; erro: string };

/**
 * v0.14.0: confere a chave colada antes de mandar: sem os espaços das pontas, não vazia, sem espaço no
 * meio, no teto e começando por "sk-ant-" (agente: barra o engano mais comum, colar outra coisa).
 */
export function conferirChaveDigitada(texto: string): ChaveConferida {
  const chave = texto.trim();
  if (chave === '') return { ok: false, erro: 'Cole a chave da API da Anthropic no campo.' };
  if (/\s/.test(chave)) return { ok: false, erro: 'A chave não tem espaços: confira se colou só ela.' };
  if (chave.length > MAX_CHAVE) return { ok: false, erro: 'Isso está longo demais pra ser uma chave da API.' };
  if (!chave.startsWith(PREFIXO_CHAVE)) {
    return { ok: false, erro: `Isso não parece uma chave da API da Anthropic (ela começa com "${PREFIXO_CHAVE}").` };
  }
  return { ok: true, chave };
}

/** v0.14.0: "Chave salva, termina em ••••abcd" (sem o final: "Chave salva."). */
export function textoChaveSalva(status: Pick<StatusIa, 'final'>): string {
  return status.final ? `Chave salva, termina em ••••${status.final}` : 'Chave salva.';
}

/** v0.14.0: o rótulo acessível do texto da chave, sem os pontos ("termina em abcd"). */
export function rotuloChaveSalva(status: Pick<StatusIa, 'final'>): string {
  return status.final ? `Chave salva, termina em ${status.final}` : 'Chave salva';
}

/** v0.14.0: o que o bloco diz do custo e do que vai pra Anthropic (a spec, Parte 2). */
export const TEXTO_CUSTO_IA =
  'As dicas usam a sua conta da Anthropic e são cobradas nela (uns centavos por dica). A chave fica guardada cifrada neste PC e nunca volta pra tela.';

export const TEXTO_O_QUE_VAI_IA =
  'O que vai: os números da rodada, as condições, o que mudou, as peças (o nome do modelo), os avisos e a base do app. Nunca vai o seu nome de usuário, pasta ou número de série.';

export const TEXTO_SO_DESKTOP_IA =
  'As dicas com IA são só no app de desktop: a chave da API fica guardada cifrada no PC, e o navegador não tem onde guardar com segurança.';
