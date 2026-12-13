/**
 * v0.15.0: o que os três provedores das dicas com IA (Anthropic, OpenAI e Google Gemini) dividem no
 * processo principal: as frases de erro (com o nome de quem recusou), a forma do adaptador de cada um, o
 * tempo limite e a leitura do nome do modelo que respondeu. Sem SDK e sem `import` de 'electron': cada
 * provedor fica no seu arquivo (iaAnthropic.ts, iaOpenai.ts, iaGoogle.ts) e o ia.ts junta tudo.
 */
import {
  ERRO_FORMATO_IA,
  LIMITES_IA,
  PROVEDORES_IA,
  type ContextoIa,
  type ProvedorIa,
  type ValidacaoIa,
} from '../src/domain/ia';
import type { FimDicasIa } from '../src/platform/plataforma';

/**
 * v0.14.0: quanto o pedido das dicas espera a resposta: o padrão do SDK da Anthropic pra pedido sem
 * streaming (10 min). Com 16 mil tokens de saída e o raciocínio, uma resposta longa pode passar de 4 min.
 * v0.15.0: o mesmo pros três provedores.
 */
export const TEMPO_LIMITE_IA_MS = 600_000;

/**
 * v0.15.0: quanto o "Testar chave" da OpenAI e do Google espera (é uma leitura de metadados, sem gerar
 * texto: responde em segundos).
 */
export const TEMPO_TESTE_CHAVE_MS = 30_000;

/**
 * v0.14.0: uma nova tentativa no máximo, só no "Testar chave". O pedido das dicas nunca repete: repetir
 * depois do tempo limite cobraria de novo e faria a pessoa esperar o dobro.
 */
export const TENTATIVAS_IA = 1;

/**
 * v0.14.0: o teto de saída das dicas. O raciocínio conta aqui também; a resposta em si fica em ~2 mil
 * tokens. v0.15.0: o mesmo na OpenAI (`max_output_tokens`); o Gemini tem o seu (iaGoogle.ts).
 */
export const MAX_TOKENS_DICAS = 16000;

/** v0.15.0: como cada provedor aparece nas frases (o artigo muda: "a Anthropic", "o Google"). */
const NOMES: Readonly<Record<ProvedorIa, { O: string; do: string; como: string; onde: string }>> = {
  anthropic: { O: 'A Anthropic', do: 'da Anthropic', como: 'com a Anthropic', onde: 'console da Anthropic' },
  openai: { O: 'A OpenAI', do: 'da OpenAI', como: 'com a OpenAI', onde: 'painel da OpenAI' },
  google: { O: 'O Google', do: 'do Google', como: 'com o Google', onde: 'Google AI Studio' },
};

/** v0.15.0: as frases de um provedor (a tela mostra como texto). As da Anthropic são as da 0.14.0. */
export interface ErrosIa {
  semCifra: string;
  chaveMalFormada: string;
  /** v0.15.0: a chave colada começa como a de outro provedor (a da Anthropic no campo da OpenAI). */
  chaveDeOutro: string;
  naoSalvou: string;
  naoRemoveu: string;
  semChave: string;
  ocupado: string;
  contexto: string;
  chaveInvalida: string;
  semPermissao: string;
  semCredito: string;
  semInternet: string;
  demorou: string;
  pedidoInvalido: string;
  instavel: string;
  recusa: string;
  formato: string;
  cancelado: string;
  desconhecido: string;
  /** v0.15.0: o provedor que veio da tela não é um dos que o app conhece. */
  provedor: string;
}

/** v0.15.0: o "(ela começa com sk-ant-)" da frase da chave; sem prefixo obrigatório (Google), "sem espaços". */
function dicaDoPrefixo(provedor: ProvedorIa): string {
  const info = PROVEDORES_IA[provedor];
  return info.prefixoObrigatorio && info.prefixosChave.length > 0
    ? `(ela começa com ${info.prefixosChave.join(' ou ')})`
    : 'sem espaços';
}

/** v0.15.0: o "sem permissão" de cada um (no Google, o modelo das dicas pede conta paga). */
function semPermissao(provedor: ProvedorIa): string {
  const n = NOMES[provedor];
  if (provedor === 'google') {
    return `Esta chave não pode usar o ${PROVEDORES_IA.google.nomeModelo} (sem permissão ou sem faturamento ativo: ele é só pra conta paga). Confira no ${n.onde}.`;
  }
  return `Esta chave não tem permissão pra usar o modelo. Confira a chave no ${n.onde}.`;
}

/** v0.15.0: monta as frases do provedor. */
export function errosIa(provedor: ProvedorIa): ErrosIa {
  const n = NOMES[provedor];
  return {
    semCifra:
      'Este PC não ofereceu um jeito de guardar a chave cifrada (safeStorage do sistema), então o app não salva a chave.',
    chaveMalFormada: `Isso não parece uma chave da API ${n.do}. Cole a chave inteira ${dicaDoPrefixo(provedor)}.`,
    chaveDeOutro: `Essa chave parece ser de outra IA. Cole aqui a chave da API ${n.do}.`,
    naoSalvou: 'Não deu pra salvar a chave. Tente de novo.',
    naoRemoveu: 'Não deu pra remover a chave. Tente de novo.',
    semChave: `Nenhuma chave salva. Cole a chave da API ${n.do} nas Configurações.`,
    ocupado: 'Já tem um pedido pra IA em andamento. Espere ele terminar.',
    contexto: 'Os dados desta rodada não passaram na conferência do app. Tente de novo.',
    chaveInvalida: `${n.O} recusou a chave (inválida ou revogada). Confira a chave e salve de novo.`,
    semPermissao: semPermissao(provedor),
    semCredito: `A conta ${n.do} está sem crédito ou chegou no limite de uso. Confira o saldo no ${n.onde} ou tente daqui a pouco.`,
    semInternet: `Sem conexão ${n.como}. Confira a internet e tente de novo.`,
    demorou: 'A IA demorou demais pra responder. Tente de novo.',
    pedidoInvalido: `${n.O} recusou o pedido (formato inválido). Se repetir, atualize o app.`,
    instavel: `O serviço ${n.do} está instável agora. Tente daqui a pouco.`,
    recusa: 'A IA se recusou a responder a este pedido. Tente pedir de novo; os avisos do app continuam valendo.',
    formato: ERRO_FORMATO_IA,
    cancelado: 'Pedido cancelado.',
    desconhecido: 'Não deu pra falar com a IA agora. Tente de novo.',
    provedor: 'O app não fala com esta IA. Escolha outra nas Configurações.',
  };
}

/** v0.15.0: as frases dos três, montadas uma vez. */
export const ERROS_POR_PROVEDOR: Readonly<Record<ProvedorIa, ErrosIa>> = {
  anthropic: errosIa('anthropic'),
  openai: errosIa('openai'),
  google: errosIa('google'),
};

/** v0.14.0: o que deu errado num pedido: um rótulo curto pro log (nunca a mensagem crua) e a frase da tela. */
export interface FalhaIa {
  tipo: string;
  frase: string;
}

/** v0.15.0: o fim das dicas de um adaptador e o rótulo pro log ("ok", "recusa", "cortada", "formato"…). */
export interface FimComTipo {
  fim: FimDicasIa;
  tipo: string;
}

/**
 * v0.15.0: um provedor visto pelos canais: pede as dicas e testa a chave com o cliente do SDK dele
 * (criado com a chave, um por pedido) e traduz os erros tipados do SDK pras frases. Os pedidos lançam o
 * erro do SDK; quem chama (os canais) passa pelo `falha`.
 */
export interface AdaptadorIa {
  provedor: ProvedorIa;
  pedirDicas(chave: string, contexto: ContextoIa, signal: AbortSignal): Promise<FimComTipo>;
  /** O pedido mais barato que prova a chave; resolve se a chave foi aceita. */
  testarChave(chave: string, signal: AbortSignal): Promise<void>;
  falha(erro: unknown): FalhaIa;
}

/** v0.15.0: o tempo limite que este app mesmo mediu (o OpenAI e o Gemini têm o seu; aqui, o do Gemini). */
export class TempoEsgotadoIa extends Error {
  constructor() {
    super('tempo limite do pedido');
    this.name = 'TempoEsgotadoIa';
  }
}

/**
 * v0.15.0: roda `executar` com um sinal que cai no cancelamento (`signal`) ou no tempo limite (`ms`), o
 * que vier primeiro. Se foi o tempo, lança `TempoEsgotadoIa` no lugar do erro do SDK (que pode vir como
 * erro de conexão ou de abort, sem dizer qual).
 */
export async function comTempoLimite<T>(
  signal: AbortSignal,
  ms: number,
  executar: (sinal: AbortSignal) => Promise<T>,
): Promise<T> {
  const tempo = new AbortController();
  const relogio = setTimeout(() => tempo.abort(), ms);
  try {
    return await executar(AbortSignal.any([signal, tempo.signal]));
  } catch (erro) {
    if (tempo.signal.aborted && !signal.aborted) throw new TempoEsgotadoIa();
    throw erro;
  } finally {
    clearTimeout(relogio);
  }
}

/** v0.15.0: o nome do modelo que respondeu, se vier em forma de nome; senão o modelo pedido. */
export function modeloRespondido(modelo: unknown, padrao: string): string {
  return typeof modelo === 'string' && modelo.trim() !== '' && modelo.length <= LIMITES_IA.modelo ? modelo.trim() : padrao;
}

/** v0.15.0: o fim de quando a resposta tem texto: conferido pelo `validarRespostaIa` (quem chama passa). */
export function fimDoTexto(
  provedor: ProvedorIa,
  validada: ValidacaoIa,
  modelo: string,
): FimComTipo {
  if (!validada.ok) return { fim: { ok: false, erro: validada.erro }, tipo: 'formato' };
  return { fim: { ok: true, resposta: validada.resposta, modelo, provedor }, tipo: 'ok' };
}
