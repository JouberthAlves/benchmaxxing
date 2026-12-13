/**
 * v0.14.0: as dicas com IA pela Anthropic (SDK oficial `@anthropic-ai/sdk`, modelo `claude-opus-5-5`).
 * v0.15.0: saiu do ia.ts pra cá, igual à 0.14.0, como um dos três adaptadores (`adaptadorAnthropic`).
 */
import Anthropic, {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  APIUserAbortError,
  AuthenticationError,
  BadRequestError,
  InternalServerError,
  PaymentRequiredError,
  PermissionDeniedError,
  RateLimitError,
} from '@anthropic-ai/sdk';
import type { BetaMessage, MessageCreateParamsNonStreaming } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import {
  ESQUEMA_DICAS,
  mensagemDoContexto,
  MODELO_DICAS,
  SISTEMA_DICAS,
  validarRespostaIa,
  type CandidatoUpgrade,
  type ContextoIa,
} from '../src/domain/ia';
import {
  ERROS_POR_PROVEDOR,
  fimDoTexto,
  MAX_TOKENS_DICAS,
  modeloRespondido,
  TEMPO_LIMITE_IA_MS,
  TENTATIVAS_IA,
  type AdaptadorIa,
  type FalhaIa,
  type FimComTipo,
} from './iaComum';

/** v0.14.0: o endereço fixo da API (o `ANTHROPIC_BASE_URL` do ambiente não muda pra onde a chave vai). */
export const URL_API = 'https://api.anthropic.com';

/**
 * v0.14.0: o beta do fallback do servidor. O `fallbacks: 'default'` (a forma escalar) só vale com este
 * header; o SDK 1.20.0 tipa os dois no `client.beta.messages.create` (`BetaFallbacksParam`).
 */
export const BETA_FALLBACK = 'server-side-fallback-2026-07-01';

/** v0.14.0: o pedido do "Testar chave": o menor que a API aceita e cobra quase nada. */
export const MAX_TOKENS_TESTE = 16;

/** As frases da Anthropic (as da 0.14.0). */
const ERROS = ERROS_POR_PROVEDOR.anthropic;

/** v0.14.0: quantas novas tentativas o SDK faz neste pedido: o teste (barato) repete uma vez; as dicas, nenhuma. */
export function tentativasDoPedido(params: Pick<MessageCreateParamsNonStreaming, 'max_tokens'>): number {
  return params.max_tokens > MAX_TOKENS_TESTE ? 0 : TENTATIVAS_IA;
}

/** v0.14.0: manda um pedido pra API (`client.beta.messages.create`, sem streaming) e devolve a mensagem. */
export type EnviarPedidoIa = (params: MessageCreateParamsNonStreaming, opcoes: { signal: AbortSignal }) => Promise<BetaMessage>;

/** v0.14.0: cria o cliente com a chave (um por pedido). Os testes passam um falso. */
export type FabricaClienteIa = (chave: string) => EnviarPedidoIa;

/**
 * v0.14.0: o cliente de verdade. A chave vai só no `apiKey` (o SDK não lê então nenhuma credencial do
 * ambiente); o endereço é o fixo; o log do SDK e a telemetria ficam desligados (nada de pedido no console).
 */
export const clienteAnthropic: FabricaClienteIa = (chave) => {
  const cliente = new Anthropic({
    apiKey: chave,
    baseURL: URL_API,
    maxRetries: TENTATIVAS_IA,
    timeout: TEMPO_LIMITE_IA_MS,
    logLevel: 'off',
    openTelemetry: false,
  });
  return (params, opcoes) =>
    cliente.beta.messages.create(params, { signal: opcoes.signal, maxRetries: tentativasDoPedido(params) });
};

/**
 * v0.14.0: o pedido das dicas. Modelo `claude-opus-5-5`, pensamento adaptativo, esforço médio, saída
 * estruturada pelo `ESQUEMA_DICAS`, o sistema fixo como bloco cacheável (nada que muda vai nele) e, na
 * mensagem, o contexto em JSON. Com o fallback do servidor (`fallbacks: 'default'`): se o modelo recusar
 * por política, a própria API refaz no modelo de reserva recomendado, na mesma chamada.
 */
export function pedidoDasDicas(contexto: ContextoIa): MessageCreateParamsNonStreaming {
  return {
    model: MODELO_DICAS,
    max_tokens: MAX_TOKENS_DICAS,
    betas: [BETA_FALLBACK],
    fallbacks: 'default',
    thinking: { type: 'adaptive' },
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: ESQUEMA_DICAS } },
    system: [{ type: 'text', text: SISTEMA_DICAS, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: mensagemDoContexto(contexto) }],
  };
}

/** v0.14.0: o pedido do "Testar chave": o modelo das dicas, esforço baixo e poucos tokens. */
export function pedidoDoTeste(): MessageCreateParamsNonStreaming {
  return {
    model: MODELO_DICAS,
    max_tokens: MAX_TOKENS_TESTE,
    output_config: { effort: 'low' },
    messages: [{ role: 'user', content: 'Responda só: ok' }],
  };
}

/**
 * v0.14.0: traduz o erro do SDK pela classe tipada (nunca pelo texto da mensagem). Do mais específico pro
 * menos: o cancelado e o tempo esgotado são subclasses de erro de API e de conexão; `billing_error` (o
 * `type` tipado do corpo) é falta de crédito, qualquer que seja o status.
 */
export function falhaDaIa(erro: unknown): FalhaIa {
  if (erro instanceof APIUserAbortError) return { tipo: 'cancelado', frase: ERROS.cancelado };
  if (erro instanceof APIConnectionTimeoutError) return { tipo: 'tempo', frase: ERROS.demorou };
  if (erro instanceof APIConnectionError) return { tipo: 'conexao', frase: ERROS.semInternet };
  if (erro instanceof AuthenticationError) return { tipo: '401', frase: ERROS.chaveInvalida };
  if (erro instanceof PaymentRequiredError) return { tipo: '402', frase: ERROS.semCredito };
  if (erro instanceof RateLimitError) return { tipo: '429', frase: ERROS.semCredito };
  if (erro instanceof APIError && erro.type === 'billing_error') return { tipo: `credito-${erro.status ?? '?'}`, frase: ERROS.semCredito };
  if (erro instanceof PermissionDeniedError) return { tipo: '403', frase: ERROS.semPermissao };
  if (erro instanceof BadRequestError) return { tipo: '400', frase: ERROS.pedidoInvalido };
  if (erro instanceof InternalServerError) return { tipo: `${erro.status}`, frase: ERROS.instavel };
  if (erro instanceof APIError) return { tipo: `api-${erro.status ?? '?'}`, frase: ERROS.desconhecido };
  return { tipo: 'outro', frase: ERROS.desconhecido };
}

/**
 * v0.14.0: o fim das dicas a partir da mensagem da API. A recusa (`stop_reason: 'refusal'`, de toda a
 * cadeia de fallback) vem antes de ler o conteúdo; resposta cortada (`max_tokens`) é fora do formato; o
 * texto é o dos blocos `text` (o pensamento e o bloco `fallback` ficam de fora), conferido pelo
 * `validarRespostaIa` com os candidatos enviados. O modelo é o que respondeu (o de reserva, se o
 * fallback rodou).
 */
export function fimDasDicas(m: BetaMessage, candidatos: readonly CandidatoUpgrade[]): FimComTipo {
  if (m.stop_reason === 'refusal') return { fim: { ok: false, erro: ERROS.recusa }, tipo: 'recusa' };
  if (m.stop_reason === 'max_tokens') return { fim: { ok: false, erro: ERROS.formato }, tipo: 'cortada' };
  const conteudo: unknown = m.content;
  const blocos = Array.isArray(conteudo) ? (conteudo as BetaMessage['content']) : [];
  const texto = blocos.map((b) => (b.type === 'text' ? b.text : '')).join('');
  return fimDoTexto('anthropic', validarRespostaIa(texto, candidatos), modeloRespondido(m.model, MODELO_DICAS));
}

/** v0.15.0: a Anthropic como adaptador dos canais (o mesmo pedido, o mesmo teste e os mesmos erros da 0.14.0). */
export function adaptadorAnthropic(criarCliente: FabricaClienteIa = clienteAnthropic): AdaptadorIa {
  return {
    provedor: 'anthropic',
    async pedirDicas(chave, contexto, signal) {
      return fimDasDicas(await criarCliente(chave)(pedidoDasDicas(contexto), { signal }), contexto.candidatos);
    },
    async testarChave(chave, signal) {
      // Qualquer resposta (até a recusa de um "ok") quer dizer que a chave e a conta funcionam.
      await criarCliente(chave)(pedidoDoTeste(), { signal });
    },
    falha: falhaDaIa,
  };
}
