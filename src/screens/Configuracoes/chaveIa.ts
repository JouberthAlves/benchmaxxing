/**
 * v0.14.0: os textos e a conferência do bloco "Dicas com IA (opcional)" das Configurações. A chave só
 * passa por aqui no caminho pro processo principal (que guarda cifrada); a tela nunca recebe ela de volta.
 * v0.15.0: um provedor por vez (Anthropic, OpenAI ou Google Gemini), cada um com a sua chave: os
 * cartões da escolha, a conferência e os textos são do provedor escolhido.
 */
import { daEmpresa, oProvedor } from '../../components/avisos/logicaAvisos';
import { IDS_PROVEDORES_IA, PROVEDORES_IA, chaveComPrefixoDoProvedor } from '../../domain/ia/provedor';
import type { ProvedorIa } from '../../domain/tipos';
import type { StatusIa, StatusIaPorProvedor } from '../../platform/plataforma';

/** v0.14.0: o teto da chave colada (as de verdade têm pouco mais de 100 caracteres). */
export const MAX_CHAVE = 300;

/** v0.15.0: o piso da chave colada, o mesmo do processo principal (nenhuma chave dos três é tão curta). */
export const MIN_CHAVE = 20;

export type ChaveConferida = { ok: true; chave: string } | { ok: false; erro: string };

/**
 * v0.15.0: de que provedor a chave parece ser, pelo começo ("sk-ant-" é da Anthropic, o resto de "sk-"
 * é da OpenAI, "AQ." e "AIza" do Google); null quando não dá pra dizer.
 */
export function provedorDaChave(chave: string): ProvedorIa | null {
  if (chave.startsWith('sk-ant-')) return 'anthropic';
  if (chave.startsWith('sk-')) return 'openai';
  if (PROVEDORES_IA.google.prefixosChave.some((p) => chave.startsWith(p))) return 'google';
  return null;
}

/**
 * v0.14.0: confere a chave colada antes de mandar: sem os espaços das pontas, não vazia, sem espaço no
 * meio, no teto e começando por "sk-ant-" (agente: barra o engano mais comum, colar outra coisa).
 * v0.15.0: por provedor (`chaveComPrefixoDoProvedor`): a chave de outro provedor colada no campo errado
 * diz de quem ela parece ser; no Google o prefixo é só dica.
 */
export function conferirChaveDigitada(provedor: ProvedorIa, texto: string): ChaveConferida {
  const info = PROVEDORES_IA[provedor];
  const chave = texto.trim();
  if (chave === '') return { ok: false, erro: `Cole a chave da API ${daEmpresa(provedor)} no campo.` };
  if (/\s/.test(chave)) return { ok: false, erro: 'A chave não tem espaços: confira se colou só ela.' };
  if (chave.length > MAX_CHAVE) return { ok: false, erro: 'Isso está longo demais pra ser uma chave da API.' };
  if (!chaveComPrefixoDoProvedor(provedor, chave)) {
    const outro = provedorDaChave(chave);
    if (outro !== null && outro !== provedor) {
      return {
        ok: false,
        erro: `Isso parece uma chave ${daEmpresa(outro)}, não ${daEmpresa(provedor)}. Escolha ${PROVEDORES_IA[outro].nome} acima ou cole a chave ${daEmpresa(provedor)}.`,
      };
    }
    return {
      ok: false,
      erro: `Isso não parece uma chave da API ${daEmpresa(provedor)} (ela começa com "${info.prefixosChave.join('" ou "')}").`,
    };
  }
  if (chave.length < MIN_CHAVE) return { ok: false, erro: 'Isso está curto demais pra ser uma chave da API.' };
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

/** v0.15.0: o rótulo do campo da chave ("Chave da API da OpenAI"). */
export function rotuloCampoChave(provedor: ProvedorIa): string {
  return `Chave da API ${daEmpresa(provedor)}`;
}

/** v0.15.0: a dica do campo: onde criar e como ela começa (no Google, "costuma começar": é só dica). */
export function dicaCampoChave(provedor: ProvedorIa): string {
  const info = PROVEDORES_IA[provedor];
  const prefixos = info.prefixosChave.map((p) => `"${p}"`).join(' ou ');
  const comeco = info.prefixoObrigatorio ? `Ela começa com ${prefixos}.` : `Ela costuma começar com ${prefixos}.`;
  return `Crie a chave no ${info.ondeCriar} e cole aqui. ${comeco}`;
}

/** v0.14.0: onde a chave fica (a spec, Parte 2). v0.15.0: o custo é do provedor (`PROVEDORES_IA[p].custo`). */
export const TEXTO_CHAVE_CIFRADA = 'A chave fica guardada cifrada neste PC e nunca volta pra tela.';

/** v0.15.0: a linha do modelo ("Claude Opus 5.5 (claude-opus-5-5)"). */
export function textoModelo(provedor: ProvedorIa): string {
  const info = PROVEDORES_IA[provedor];
  return `${info.nomeModelo} (${info.modelo})`;
}

export const TEXTO_O_QUE_VAI_IA =
  'O que vai: os números da rodada, as condições, o que mudou, as peças (o nome do modelo), os avisos e a base do app. Nunca vai o seu nome de usuário, pasta ou número de série.';

export const TEXTO_SO_DESKTOP_IA =
  'As dicas com IA são só no app de desktop: a chave da API fica guardada cifrada no PC, e o navegador não tem onde guardar com segurança.';

/** v0.15.0: um cartão da escolha do provedor. */
export interface CartaoProvedor {
  id: ProvedorIa;
  nome: string;
  /** "Modelo: GPT-6.3 Astra". */
  modelo: string;
  /** Na tela: "Chave salva, termina em ••••abcd", "Sem chave salva" ou "Lendo a chave…". */
  chave: string;
  /** O mesmo pro leitor de tela (sem os pontos). */
  chaveRotulo: string;
  /** Tem chave salva (o cartão ganha o destaque de "pronto pra usar"). */
  salva: boolean;
}

/** v0.15.0: os três cartões, na ordem da tela, com o estado da chave de cada um (null: ainda lendo). */
export function cartoesDosProvedores(status: StatusIaPorProvedor | null): CartaoProvedor[] {
  return IDS_PROVEDORES_IA.map((id) => {
    const info = PROVEDORES_IA[id];
    const s = status?.[id] ?? null;
    const chave = s === null ? 'Lendo a chave…' : s.chaveSalva ? textoChaveSalva(s) : 'Sem chave salva';
    const chaveRotulo = s === null ? 'Lendo a chave' : s.chaveSalva ? rotuloChaveSalva(s) : 'Sem chave salva';
    return { id, nome: info.nome, modelo: `Modelo: ${info.nomeModelo}`, chave, chaveRotulo, salva: s?.chaveSalva === true };
  });
}

/** v0.15.0: o que a região viva do bloco diz depois de trocar o provedor. */
export function avisoDaTrocaProvedor(provedor: ProvedorIa, status: StatusIa | null): string {
  const base = `Dicas com ${oProvedor(provedor)}`;
  if (status?.chaveSalva) return `${base}: a chave já está salva neste PC.`;
  return `${base}: salve a chave ${daEmpresa(provedor)} abaixo pra pedir.`;
}
