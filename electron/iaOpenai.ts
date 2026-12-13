/**
 * v0.15.0: as dicas com IA pela OpenAI (SDK oficial `openai`, Responses API, modelo da `PROVEDORES_IA`).
 * O mesmo pedido das outras: o sistema fixo nas `instructions`, o contexto (conferido de novo no ia.ts)
 * como a mensagem da pessoa, saída estruturada pelo schema da OpenAI (`strict: true`), raciocínio médio,
 * teto de saída, sem guardar o pedido no servidor (`store: false`) e nenhuma nova tentativa. A resposta
 * passa pelo `validarRespostaIa`. Os testes passam um cliente falso (`FabricaClienteOpenai`).
 */
import OpenAI, {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  APIUserAbortError,
  AuthenticationError,
  BadRequestError,
  InternalServerError,
  NotFoundError,
  PermissionDeniedError,
  RateLimitError,
} from 'openai';
import type { Response as RespostaOpenai, ResponseCreateParamsNonStreaming } from 'openai/resources/responses/responses';
import {
  esquemaDoProvedor,
  mensagemDoContexto,
  NOME_ESQUEMA_DICAS,
  PROVEDORES_IA,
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
  TEMPO_TESTE_CHAVE_MS,
  TENTATIVAS_IA,
  type AdaptadorIa,
  type FalhaIa,
  type FimComTipo,
} from './iaComum';

/** v0.15.0: o endereço fixo da API (o `OPENAI_BASE_URL` do ambiente não muda pra onde a chave vai). */
export const URL_API_OPENAI = 'https://api.openai.com/v1';

/** v0.15.0: o modelo das dicas na OpenAI. */
export const MODELO_OPENAI = PROVEDORES_IA.openai.modelo;

const ERROS = ERROS_POR_PROVEDOR.openai;

/** v0.15.0: o pedaço do cliente da OpenAI que o app usa (o de verdade embrulha o SDK; os testes, um falso). */
export interface ClienteOpenai {
  /** `client.responses.create` sem streaming e sem nova tentativa. */
  criarResposta(params: ResponseCreateParamsNonStreaming, opcoes: { signal: AbortSignal }): Promise<RespostaOpenai>;
  /** `client.models.retrieve`: lê os dados do modelo, sem gerar texto (o "Testar chave"). */
  lerModelo(modelo: string, opcoes: { signal: AbortSignal }): Promise<unknown>;
}

/** v0.15.0: cria o cliente com a chave (um por pedido). */
export type FabricaClienteOpenai = (chave: string) => ClienteOpenai;

/**
 * v0.15.0: o cliente de verdade. A chave vai só no `apiKey`; o endereço é o fixo; organização, projeto e
 * chave de admin explícitos em null (o SDK não lê então nada disso do ambiente); o log do SDK desligado.
 * O pedido das dicas não repete (repetir cobraria de novo); o teste da chave repete uma vez.
 */
export const clienteOpenai: FabricaClienteOpenai = (chave) => {
  const cliente = new OpenAI({
    apiKey: chave,
    baseURL: URL_API_OPENAI,
    organization: null,
    project: null,
    adminAPIKey: null,
    maxRetries: 0,
    timeout: TEMPO_LIMITE_IA_MS,
    logLevel: 'off',
  });
  return {
    criarResposta: (params, { signal }) => cliente.responses.create(params, { signal, maxRetries: 0 }),
    lerModelo: (modelo, { signal }) =>
      cliente.models.retrieve(modelo, { signal, maxRetries: TENTATIVAS_IA, timeout: TEMPO_TESTE_CHAVE_MS }),
  };
};

/**
 * v0.15.0: o pedido das dicas na Responses API. A saída estruturada vai em `text.format` (o schema da
 * OpenAI, com `maxItems`); o raciocínio médio, como na Anthropic; nada de temperatura ou `top_p` (o
 * modelo de raciocínio não usa); `store: false` (sem isso a OpenAI guarda o pedido por 30 dias).
 */
export function pedidoOpenai(contexto: ContextoIa): ResponseCreateParamsNonStreaming {
  return {
    model: MODELO_OPENAI,
    instructions: SISTEMA_DICAS,
    input: [{ role: 'user', content: mensagemDoContexto(contexto) }],
    reasoning: { effort: 'medium' },
    max_output_tokens: MAX_TOKENS_DICAS,
    text: {
      format: { type: 'json_schema', name: NOME_ESQUEMA_DICAS, strict: true, schema: esquemaDoProvedor('openai') },
    },
    store: false,
  };
}

/** v0.15.0: o crédito acabou (o 429 da OpenAI também vem pra limite por minuto; a frase cobre os dois). */
function semCredito(erro: APIError): boolean {
  return erro.code === 'credit_balance_exhausted' || erro.code === 'insufficient_quota' || erro.type === 'insufficient_quota';
}

/**
 * v0.15.0: traduz o erro do SDK da OpenAI pela classe tipada (nunca pelo texto da mensagem), do mais
 * específico pro menos (o cancelado e o tempo esgotado são subclasses de erro de API e de conexão). O
 * 404 é o modelo que não aparece pra esta chave (no teste e no pedido).
 */
export function falhaOpenai(erro: unknown): FalhaIa {
  if (erro instanceof APIUserAbortError) return { tipo: 'cancelado', frase: ERROS.cancelado };
  if (erro instanceof APIConnectionTimeoutError) return { tipo: 'tempo', frase: ERROS.demorou };
  if (erro instanceof APIConnectionError) return { tipo: 'conexao', frase: ERROS.semInternet };
  if (erro instanceof AuthenticationError) return { tipo: '401', frase: ERROS.chaveInvalida };
  if (erro instanceof RateLimitError) return { tipo: semCredito(erro) ? '429-credito' : '429', frase: ERROS.semCredito };
  if (erro instanceof APIError && semCredito(erro)) return { tipo: `credito-${erro.status ?? '?'}`, frase: ERROS.semCredito };
  if (erro instanceof PermissionDeniedError) return { tipo: '403', frase: ERROS.semPermissao };
  if (erro instanceof NotFoundError) return { tipo: '404', frase: ERROS.semPermissao };
  if (erro instanceof BadRequestError) return { tipo: '400', frase: ERROS.pedidoInvalido };
  if (erro instanceof InternalServerError) return { tipo: `${erro.status}`, frase: ERROS.instavel };
  if (erro instanceof APIError) return { tipo: `api-${erro.status ?? '?'}`, frase: ERROS.desconhecido };
  return { tipo: 'outro', frase: ERROS.desconhecido };
}

/** v0.15.0: o `error.code` de uma resposta `failed` vira a frase (a política do modelo = recusa). */
function fimDaFalha(r: RespostaOpenai): FimComTipo {
  const codigo: unknown = r.error?.code;
  const tipo = typeof codigo === 'string' ? codigo.slice(0, 40) : '?';
  if (codigo === 'rate_limit_exceeded') return { fim: { ok: false, erro: ERROS.semCredito }, tipo: `falhou-${tipo}` };
  if (codigo === 'server_error' || codigo === 'vector_store_timeout') {
    return { fim: { ok: false, erro: ERROS.instavel }, tipo: `falhou-${tipo}` };
  }
  if (codigo === 'invalid_prompt') return { fim: { ok: false, erro: ERROS.pedidoInvalido }, tipo: `falhou-${tipo}` };
  if (codigo === 'bio_policy' || codigo === 'misalignment_policy_violation') {
    return { fim: { ok: false, erro: ERROS.recusa }, tipo: 'recusa' };
  }
  return { fim: { ok: false, erro: ERROS.desconhecido }, tipo: `falhou-${tipo}` };
}

/** v0.15.0: as partes da resposta: o texto das mensagens e se alguma parte é recusa. */
function partesDaResposta(r: RespostaOpenai): { texto: string; recusou: boolean } {
  const saida: unknown = r.output;
  let recusou = false;
  const textos: string[] = [];
  let achouMensagem = false;
  for (const item of Array.isArray(saida) ? (saida as RespostaOpenai['output']) : []) {
    if (item.type !== 'message') continue;
    achouMensagem = true;
    const conteudo: unknown = item.content;
    for (const parte of Array.isArray(conteudo) ? (conteudo as typeof item.content) : []) {
      if (parte.type === 'refusal') recusou = true;
      else if (parte.type === 'output_text' && typeof parte.text === 'string') textos.push(parte.text);
    }
  }
  const texto = achouMensagem ? textos.join('') : typeof r.output_text === 'string' ? r.output_text : '';
  return { texto, recusou };
}

/**
 * v0.15.0: o fim das dicas a partir da resposta da OpenAI. Na ordem: a falha (`status: 'failed'`), a
 * resposta incompleta (filtro de conteúdo = recusa; teto de tokens ou outro corte = fora do formato, como
 * a resposta cortada da Anthropic), outro status que não seja `completed`, a parte de recusa
 * (`type: 'refusal'`) e, por fim, o texto das mensagens pelo `validarRespostaIa`.
 */
export function fimOpenai(r: RespostaOpenai, candidatos: readonly CandidatoUpgrade[]): FimComTipo {
  const status: unknown = r.status;
  if (status === 'failed') return fimDaFalha(r);
  if (status === 'incomplete') {
    const motivo: unknown = r.incomplete_details?.reason;
    if (motivo === 'content_filter') return { fim: { ok: false, erro: ERROS.recusa }, tipo: 'recusa' };
    if (motivo === 'reasoning_deadline_exceeded') return { fim: { ok: false, erro: ERROS.demorou }, tipo: 'prazo' };
    return { fim: { ok: false, erro: ERROS.formato }, tipo: 'cortada' };
  }
  if (status !== undefined && status !== 'completed') {
    return { fim: { ok: false, erro: ERROS.desconhecido }, tipo: `status-${String(status).slice(0, 20)}` };
  }
  const { texto, recusou } = partesDaResposta(r);
  if (recusou) return { fim: { ok: false, erro: ERROS.recusa }, tipo: 'recusa' };
  return fimDoTexto('openai', validarRespostaIa(texto, candidatos), modeloRespondido(r.model, MODELO_OPENAI));
}

/** v0.15.0: a OpenAI como adaptador dos canais. O teste da chave lê o modelo das dicas (não gera texto). */
export function adaptadorOpenai(criarCliente: FabricaClienteOpenai = clienteOpenai): AdaptadorIa {
  return {
    provedor: 'openai',
    async pedirDicas(chave, contexto, signal) {
      return fimOpenai(await criarCliente(chave).criarResposta(pedidoOpenai(contexto), { signal }), contexto.candidatos);
    },
    async testarChave(chave, signal) {
      await criarCliente(chave).lerModelo(MODELO_OPENAI, { signal });
    },
    falha: falhaOpenai,
  };
}
