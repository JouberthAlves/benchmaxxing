/**
 * v0.15.0: as dicas com IA pelo Google Gemini (SDK oficial `@google/genai`, Interactions API, a API do
 * Gemini do AI Studio, nunca a Vertex). O mesmo pedido das outras: o sistema fixo no
 * `system_instruction`, o contexto (conferido de novo no ia.ts) como a entrada da pessoa, saída
 * estruturada pelo schema do Gemini, raciocínio médio, teto de saída, sem guardar no servidor
 * (`store: false`), nenhuma nova tentativa e o tempo limite medido aqui (`comTempoLimite`). A resposta
 * passa pelo `validarRespostaIa`. Os testes passam um cliente falso (`FabricaClienteGoogle`).
 *
 * Os erros da Interactions API não saem na raiz do pacote (só o `ApiError` do `models.get` e o
 * `ContinuationInterruptedError`): o app lê o `status` numérico deles, nunca o texto nem o nome da classe
 * (que o empacotador pode trocar).
 */
import { ApiError, ContinuationInterruptedError, GoogleGenAI, type GoogleGenAIInteraction, type Interactions } from '@google/genai';
import {
  esquemaDoProvedor,
  mensagemDoContexto,
  PROVEDORES_IA,
  SISTEMA_DICAS,
  validarRespostaIa,
  type CandidatoUpgrade,
  type ContextoIa,
} from '../src/domain/ia';
import {
  comTempoLimite,
  ERROS_POR_PROVEDOR,
  fimDoTexto,
  modeloRespondido,
  TEMPO_LIMITE_IA_MS,
  TEMPO_TESTE_CHAVE_MS,
  TempoEsgotadoIa,
  type AdaptadorIa,
  type FalhaIa,
  type FimComTipo,
} from './iaComum';

/** v0.15.0: o endereço fixo da API do Gemini (o `GOOGLE_GEMINI_BASE_URL` do ambiente não muda pra onde a chave vai). */
export const URL_API_GOOGLE = 'https://generativelanguage.googleapis.com/';

/** v0.15.0: o modelo das dicas no Gemini. */
export const MODELO_GOOGLE = PROVEDORES_IA.google.modelo;

/**
 * v0.15.0: o teto de saída no Gemini. Conta o raciocínio junto, e o Gemini 4 Carbon raciocina mais que
 * os outros: a documentação pede pelo menos 32.768 pra quem baixa o teto padrão (65.536).
 */
export const MAX_TOKENS_GOOGLE = 32_768;

const ERROS = ERROS_POR_PROVEDOR.google;

/** v0.15.0: o pedido de uma interação de modelo, sem streaming. */
export type PedidoGoogle = Interactions.InteractionCreateParams.CreateModelInteractionParamsNonStreaming;

/** v0.15.0: os campos da interação que o app lê. */
export type InteracaoGoogle = Pick<GoogleGenAIInteraction, 'status' | 'output_text' | 'errors' | 'model'>;

/** v0.15.0: o pedaço do cliente do Gemini que o app usa (o de verdade embrulha o SDK; os testes, um falso). */
export interface ClienteGoogle {
  /** `ai.interactions.create`, sem nova tentativa. */
  criarInteracao(params: PedidoGoogle, opcoes: { signal: AbortSignal }): Promise<InteracaoGoogle>;
  /** `ai.models.get`: lê os dados do modelo, sem gerar texto (o "Testar chave"). */
  lerModelo(modelo: string, opcoes: { signal: AbortSignal }): Promise<unknown>;
}

/** v0.15.0: cria o cliente com a chave (um por pedido). */
export type FabricaClienteGoogle = (chave: string) => ClienteGoogle;

/**
 * v0.15.0: o cliente de verdade. A chave vai só no `apiKey` (o SDK não lê então `GEMINI_API_KEY` nem
 * `GOOGLE_API_KEY`); `vertexai: false` explícito (o ambiente não troca pra Vertex); o endereço é o fixo;
 * o `GOOGLE_GENAI_DEBUG` do ambiente é apagado (com ele o SDK escreveria a chave no console).
 */
export const clienteGoogle: FabricaClienteGoogle = (chave) => {
  // v0.15.0: a ponte da Interactions API loga cabeçalhos (com a chave) e o corpo no console se essa
  // variável existir, e o SDK não aceita desligar por opção (a Anthropic e a OpenAI usam `logLevel: 'off'`).
  // O SDK lê o ambiente na hora de cada pedido, então apagar aqui basta.
  delete process.env.GOOGLE_GENAI_DEBUG;
  const ai = new GoogleGenAI({ apiKey: chave, vertexai: false, httpOptions: { baseUrl: URL_API_GOOGLE } });
  return {
    criarInteracao: (params, { signal }) =>
      ai.interactions.create(params, { signal, timeout_ms: TEMPO_LIMITE_IA_MS, retries: { strategy: 'none' } }),
    lerModelo: (modelo, { signal }) => ai.models.get({ model: modelo, config: { abortSignal: signal } }),
  };
};

/**
 * v0.15.0: o pedido das dicas na Interactions API. A saída estruturada vai em `response_format` (o schema
 * do Gemini, com `maxItems`); o raciocínio médio (o padrão do modelo, como na Anthropic); nada de
 * temperatura, `top_p` ou `top_k` (o Gemini 4 ignora e avisa).
 */
export function pedidoGoogle(contexto: ContextoIa): PedidoGoogle {
  return {
    model: MODELO_GOOGLE,
    system_instruction: SISTEMA_DICAS,
    input: mensagemDoContexto(contexto),
    response_format: { type: 'text', mime_type: 'application/json', schema: esquemaDoProvedor('google') },
    generation_config: { thinking_level: 'medium', max_output_tokens: MAX_TOKENS_GOOGLE },
    store: false,
  };
}

/** v0.15.0: os códigos de conteúdo bloqueado da página de erros da API do Gemini (viram "recusa"). */
const CODIGOS_BLOQUEIO: ReadonlySet<string> = new Set([
  'safety',
  'recitation',
  'language',
  'prohibited_content',
  'spii',
  'blocklist',
  'content_blocked',
]);

/** v0.15.0: códigos de limite e de crédito (viram "sem crédito ou limite"). */
const CODIGOS_CREDITO: ReadonlySet<string> = new Set([
  'rate_limit_exceeded',
  'quota_exceeded',
  'too_many_requests',
  'payment_required',
  'resource_exhausted',
]);

/** v0.15.0: códigos do serviço fora do ar ou lento (viram "instável"). */
const CODIGOS_INSTAVEL: ReadonlySet<string> = new Set(['service_unavailable', 'api_error', 'deadline_exceeded', 'internal', 'unavailable']);

function ehObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null;
}

/** v0.15.0: os textos curtos de um objeto de erro (`code`, `status`, `type`), em minúsculas. */
function codigosDe(v: unknown): string[] {
  if (!ehObjeto(v)) return [];
  return [v.code, v.status, v.type].filter((c): c is string => typeof c === 'string' && c.length <= 60).map((c) => c.toLowerCase());
}

/**
 * v0.15.0: o corpo do erro: o `error` já lido pelo SDK (Interactions) ou, no `ApiError` do `models.get`,
 * o corpo em JSON que o SDK põe como mensagem. Nunca vai pro log nem pra tela.
 */
function corpoDoErro(erro: unknown): unknown {
  const corpo: unknown = ehObjeto(erro) ? erro.error : undefined;
  if (corpo !== undefined || !(erro instanceof ApiError)) return corpo;
  try {
    return JSON.parse(erro.message);
  } catch {
    return undefined;
  }
}

/** v0.15.0: os códigos do corpo (veja `corpoDoErro`), na raiz e no `error` de dentro. */
function codigosDoCorpo(erro: unknown): string[] {
  const corpo = corpoDoErro(erro);
  return [...codigosDe(corpo), ...(ehObjeto(corpo) ? codigosDe(corpo.error) : [])];
}

/**
 * v0.15.0: os motivos (`details[].reason`) do corpo do erro, em minúsculas. A chave errada, revogada ou
 * vencida do Gemini volta 400 `INVALID_ARGUMENT` com o motivo `API_KEY_INVALID`, não 401.
 */
function motivosDoCorpo(erro: unknown): string[] {
  const corpo = corpoDoErro(erro);
  const e = ehObjeto(corpo) && ehObjeto(corpo.error) ? corpo.error : corpo;
  const detalhes = ehObjeto(e) ? e.details : undefined;
  if (!Array.isArray(detalhes)) return [];
  return detalhes.flatMap((d: unknown) => (ehObjeto(d) && typeof d.reason === 'string' && d.reason.length <= 60 ? [d.reason.toLowerCase()] : []));
}

/** v0.15.0: o status HTTP do erro do SDK (número), se tiver. */
function statusDe(erro: unknown): number | undefined {
  const status = ehObjeto(erro) ? erro.status : undefined;
  return typeof status === 'number' && Number.isInteger(status) ? status : undefined;
}

/**
 * v0.15.0: traduz o erro do SDK do Gemini pelo status HTTP (nunca pelo texto). Sem status: o tempo
 * limite medido aqui, o cancelado e o erro de conexão do SDK (todo erro da Interactions API tem o campo
 * `status`, vazio quando não houve resposta) ou o `TypeError` do fetch sem rede (no `models.get`).
 */
export function falhaGoogle(erro: unknown): FalhaIa {
  if (erro instanceof ContinuationInterruptedError && erro.cause !== undefined && erro.cause !== erro) {
    return falhaGoogle(erro.cause);
  }
  if (erro instanceof TempoEsgotadoIa) return { tipo: 'tempo', frase: ERROS.demorou };
  const status = statusDe(erro);
  if (status === undefined) {
    const nome = erro instanceof Error ? erro.name : '';
    if (nome === 'AbortError' || nome === 'APIUserAbortError') return { tipo: 'cancelado', frase: ERROS.cancelado };
    if (nome === 'TimeoutError' || nome === 'APIConnectionTimeoutError') return { tipo: 'tempo', frase: ERROS.demorou };
    if (erro instanceof TypeError || (ehObjeto(erro) && 'status' in erro && erro instanceof Error)) {
      return { tipo: 'conexao', frase: ERROS.semInternet };
    }
    return { tipo: 'outro', frase: ERROS.desconhecido };
  }
  if (status === 401) return { tipo: '401', frase: ERROS.chaveInvalida };
  if (status === 402) return { tipo: '402', frase: ERROS.semCredito };
  if (status === 429) return { tipo: '429', frase: ERROS.semCredito };
  if (status === 403) return { tipo: '403', frase: ERROS.semPermissao };
  if (status === 404) return { tipo: '404', frase: ERROS.semPermissao };
  if (status === 400) {
    if (motivosDoCorpo(erro).includes('api_key_invalid')) return { tipo: '400-chave', frase: ERROS.chaveInvalida };
    const codigos = codigosDoCorpo(erro);
    if (codigos.includes('failed_precondition')) return { tipo: '400-precondicao', frase: ERROS.semPermissao };
    if (codigos.some((c) => CODIGOS_CREDITO.has(c))) return { tipo: '400-credito', frase: ERROS.semCredito };
    return { tipo: '400', frase: ERROS.pedidoInvalido };
  }
  if (status === 499) return { tipo: '499', frase: ERROS.cancelado };
  if (status >= 500) return { tipo: `${status}`, frase: ERROS.instavel };
  return { tipo: `api-${status}`, frase: ERROS.desconhecido };
}

/** v0.15.0: o fim de uma interação `failed`, pelos códigos de `errors` (bloqueio de conteúdo = recusa). */
function fimDaFalha(r: InteracaoGoogle): FimComTipo {
  const lista: unknown = r.errors;
  const codigos = Array.isArray(lista) ? lista.flatMap((e) => codigosDe(e)) : [];
  const primeiro = codigos[0]?.slice(0, 40) ?? '?';
  if (codigos.some((c) => CODIGOS_BLOQUEIO.has(c))) return { fim: { ok: false, erro: ERROS.recusa }, tipo: 'recusa' };
  if (codigos.some((c) => CODIGOS_CREDITO.has(c))) return { fim: { ok: false, erro: ERROS.semCredito }, tipo: `falhou-${primeiro}` };
  if (codigos.some((c) => CODIGOS_INSTAVEL.has(c))) return { fim: { ok: false, erro: ERROS.instavel }, tipo: `falhou-${primeiro}` };
  return { fim: { ok: false, erro: ERROS.desconhecido }, tipo: `falhou-${primeiro}` };
}

/**
 * v0.15.0: o fim das dicas a partir da interação. A Interactions API não tem campo de recusa: o bloqueio
 * vem como `failed` com o código em `errors`. `incomplete` (o teto de tokens) e `requires_continuation`
 * são resposta cortada (fora do formato, como na Anthropic); `budget_exceeded` é o limite da conta; outro
 * status que não seja `completed` é erro desconhecido. Completa: o `output_text` (sem o raciocínio) pelo
 * `validarRespostaIa`; vazio é fora do formato.
 */
export function fimGoogle(r: InteracaoGoogle, candidatos: readonly CandidatoUpgrade[]): FimComTipo {
  const status: unknown = r.status;
  if (status === 'failed') return fimDaFalha(r);
  if (status === 'incomplete' || status === 'requires_continuation') {
    return { fim: { ok: false, erro: ERROS.formato }, tipo: 'cortada' };
  }
  if (status === 'budget_exceeded') return { fim: { ok: false, erro: ERROS.semCredito }, tipo: 'orcamento' };
  if (status !== 'completed') {
    return { fim: { ok: false, erro: ERROS.desconhecido }, tipo: `status-${String(status).slice(0, 20)}` };
  }
  const texto: unknown = r.output_text;
  if (typeof texto !== 'string' || texto.trim() === '') return { fim: { ok: false, erro: ERROS.formato }, tipo: 'vazia' };
  return fimDoTexto('google', validarRespostaIa(texto, candidatos), modeloRespondido(r.model, MODELO_GOOGLE));
}

/** v0.15.0: os tempos do adaptador (os testes encurtam). */
export interface TemposGoogle {
  pedidoMs: number;
  testeMs: number;
}

/**
 * v0.15.0: o Gemini como adaptador dos canais. O teste da chave lê o modelo das dicas (`models.get`, não
 * gera texto); ele não prova que a conta tem faturamento (o modelo é só pra conta paga): isso só aparece
 * no primeiro pedido, como "sem permissão".
 */
export function adaptadorGoogle(
  criarCliente: FabricaClienteGoogle = clienteGoogle,
  tempos: TemposGoogle = { pedidoMs: TEMPO_LIMITE_IA_MS, testeMs: TEMPO_TESTE_CHAVE_MS },
): AdaptadorIa {
  return {
    provedor: 'google',
    async pedirDicas(chave, contexto, signal) {
      const cliente = criarCliente(chave);
      const r = await comTempoLimite(signal, tempos.pedidoMs, (sinal) => cliente.criarInteracao(pedidoGoogle(contexto), { signal: sinal }));
      return fimGoogle(r, contexto.candidatos);
    },
    async testarChave(chave, signal) {
      const cliente = criarCliente(chave);
      await comTempoLimite(signal, tempos.testeMs, (sinal) => cliente.lerModelo(MODELO_GOOGLE, { signal: sinal }));
    },
    falha: falhaGoogle,
  };
}
