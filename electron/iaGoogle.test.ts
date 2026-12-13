import { ApiError, ContinuationInterruptedError } from '@google/genai';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { ERRO_FORMATO_IA, esquemaDoProvedor, LIMITES_IA, mensagemDoContexto, SISTEMA_DICAS } from '../src/domain/ia';
import { cofreFalso, contextoIa, RESPOSTA } from './fixtures/ia';
import { criarCanaisIa, ERROS_POR_PROVEDOR } from './ia';
import { TempoEsgotadoIa } from './iaComum';
import {
  adaptadorGoogle,
  clienteGoogle,
  falhaGoogle,
  fimGoogle,
  MAX_TOKENS_GOOGLE,
  MODELO_GOOGLE,
  pedidoGoogle,
  URL_API_GOOGLE,
  type ClienteGoogle,
  type FabricaClienteGoogle,
  type InteracaoGoogle,
  type PedidoGoogle,
} from './iaGoogle';

/* v0.15.0: o Gemini nas dicas com IA, com cliente falso. Nenhum teste fala com a API. */

const CHAVE = 'AQ.SEGREDOsegredoSEGREDO-5555';
const ERROS = ERROS_POR_PROVEDOR.google;

const pastas: string[] = [];
afterAll(() => {
  for (const p of pastas) fs.rmSync(p, { recursive: true, force: true });
});

/** Uma interação como o SDK devolve (só os campos que o app lê importam). */
function interacao(mudar: Partial<Record<keyof InteracaoGoogle, unknown>> = {}, texto = JSON.stringify(RESPOSTA)): InteracaoGoogle {
  return { id: 'int_teste', status: 'completed', model: MODELO_GOOGLE, output_text: texto, ...mudar } as unknown as InteracaoGoogle;
}

/**
 * Os erros da Interactions API não saem do pacote: este imita a forma deles (o `status` sempre presente,
 * vazio quando não houve resposta; o corpo em `error`; o nome da classe). A mensagem traz a chave.
 */
class ErroInteracao extends Error {
  readonly status: number | undefined;
  readonly error: unknown;
  constructor(nome: string, status: number | undefined, corpo?: unknown) {
    super(`${status ?? ''} chave ${CHAVE} recusada`);
    this.name = nome;
    this.status = status;
    this.error = corpo;
  }
}

interface Chamada {
  chave: string;
  tipo: 'interacao' | 'modelo';
  params?: PedidoGoogle;
  modelo?: string;
  signal: AbortSignal;
}

function clienteFalso(responder: (c: Chamada) => Promise<unknown> | unknown) {
  const chamadas: Chamada[] = [];
  const fabrica: FabricaClienteGoogle = (chave) => {
    const cliente: ClienteGoogle = {
      criarInteracao: async (params, { signal }) => {
        const c: Chamada = { chave, tipo: 'interacao', params, signal };
        chamadas.push(c);
        return (await responder(c)) as InteracaoGoogle;
      },
      lerModelo: async (modelo, { signal }) => {
        const c: Chamada = { chave, tipo: 'modelo', modelo, signal };
        chamadas.push(c);
        return responder(c);
      },
    };
    return cliente;
  };
  return { fabrica, chamadas };
}

async function canaisProntos(responder: (c: Chamada) => Promise<unknown> | unknown, tempos = { pedidoMs: 60_000, testeMs: 60_000 }) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'bmx-ia-google-'));
  pastas.push(pasta);
  const log: string[] = [];
  const { fabrica, chamadas } = clienteFalso(responder);
  const canais = criarCanaisIa({
    pasta,
    cofre: cofreFalso(),
    adaptadores: { google: adaptadorGoogle(fabrica, tempos) },
    registrar: (evento, erro) => log.push(`${evento}${erro === undefined ? '' : ` | ${String(erro)}`}`),
  });
  expect(await canais.salvarChave('google', CHAVE)).toMatchObject({ ok: true });
  return { canais, chamadas, log };
}

/** Espera o sinal cair e rejeita como o SDK faria (o abort vira erro sem status). */
function esperarAbort(c: Chamada): Promise<never> {
  return new Promise((_ok, falha) => c.signal.addEventListener('abort', () => falha(new ErroInteracao('APIUserAbortError', undefined))));
}

describe('Gemini: o pedido', () => {
  it('Interactions API: sistema, contexto como entrada, saída JSON pelo schema, raciocínio médio, teto e store false', () => {
    const ctx = contextoIa();
    const p = pedidoGoogle(ctx);
    expect(p.model).toBe('gemini-4-carbon');
    expect(p.system_instruction).toBe(SISTEMA_DICAS);
    expect(p.input).toBe(mensagemDoContexto(ctx));
    expect(p.response_format).toEqual({ type: 'text', mime_type: 'application/json', schema: esquemaDoProvedor('google') });
    expect(p.generation_config).toEqual({ thinking_level: 'medium', max_output_tokens: MAX_TOKENS_GOOGLE });
    expect(MAX_TOKENS_GOOGLE).toBeGreaterThanOrEqual(32_768);
    expect(p.store).toBe(false);
    expect(p.stream).toBeUndefined();
    // Nada que o Gemini 4 ignora com aviso.
    expect(p.generation_config?.temperature).toBeUndefined();
    expect(p.generation_config?.top_p).toBeUndefined();
    const esquema = p.response_format as { schema: { properties: { itens: { maxItems: number } } } };
    expect(esquema.schema.properties.itens.maxItems).toBe(LIMITES_IA.itens);
    expect(URL_API_GOOGLE).toBe('https://generativelanguage.googleapis.com/');
  });
});

describe('Gemini: falhaGoogle (pelo status, nunca pelo texto)', () => {
  it('cada status na sua frase, com o nome do Google', () => {
    expect(falhaGoogle(new ErroInteracao('AuthenticationError', 401))).toEqual({ tipo: '401', frase: ERROS.chaveInvalida });
    expect(ERROS.chaveInvalida).toContain('Google');
    expect(falhaGoogle(new ErroInteracao('APIError', 402))).toEqual({ tipo: '402', frase: ERROS.semCredito });
    expect(falhaGoogle(new ErroInteracao('RateLimitError', 429))).toEqual({ tipo: '429', frase: ERROS.semCredito });
    expect(falhaGoogle(new ErroInteracao('PermissionDeniedError', 403))).toEqual({ tipo: '403', frase: ERROS.semPermissao });
    expect(falhaGoogle(new ErroInteracao('NotFoundError', 404))).toEqual({ tipo: '404', frase: ERROS.semPermissao });
    expect(falhaGoogle(new ErroInteracao('BadRequestError', 400, { error: { code: 'failed_precondition' } }))).toEqual({
      tipo: '400-precondicao',
      frase: ERROS.semPermissao,
    });
    expect(falhaGoogle(new ErroInteracao('BadRequestError', 400, { error: { code: 400, status: 'FAILED_PRECONDITION' } }))).toEqual({
      tipo: '400-precondicao',
      frase: ERROS.semPermissao,
    });
    expect(falhaGoogle(new ErroInteracao('BadRequestError', 400, { code: 'invalid_request' }))).toEqual({ tipo: '400', frase: ERROS.pedidoInvalido });
    // A chave errada, revogada ou vencida: 400 INVALID_ARGUMENT com o motivo API_KEY_INVALID, não 401.
    const chaveRuim = {
      error: {
        code: 400,
        message: 'API key not valid. Please pass a valid API key.',
        status: 'INVALID_ARGUMENT',
        details: [{ '@type': 'type.googleapis.com/google.rpc.ErrorInfo', reason: 'API_KEY_INVALID', domain: 'googleapis.com' }],
      },
    };
    expect(falhaGoogle(new ApiError({ status: 400, message: JSON.stringify(chaveRuim) }))).toEqual({ tipo: '400-chave', frase: ERROS.chaveInvalida });
    expect(falhaGoogle(new ErroInteracao('BadRequestError', 400, chaveRuim.error))).toEqual({ tipo: '400-chave', frase: ERROS.chaveInvalida });
    expect(falhaGoogle(new ErroInteracao('BadRequestError', 400, chaveRuim))).toEqual({ tipo: '400-chave', frase: ERROS.chaveInvalida });
    // Outro motivo no 400 continua pedido inválido.
    expect(
      falhaGoogle(new ErroInteracao('BadRequestError', 400, { code: 400, status: 'INVALID_ARGUMENT', details: [{ reason: 'FIELD_INVALID' }] })),
    ).toEqual({ tipo: '400', frase: ERROS.pedidoInvalido });
    expect(falhaGoogle(new ErroInteracao('InternalServerError', 503))).toEqual({ tipo: '503', frase: ERROS.instavel });
    expect(falhaGoogle(new ErroInteracao('APIError', 418))).toEqual({ tipo: 'api-418', frase: ERROS.desconhecido });
    // Sem status: conexão, cancelado, tempo do SDK e o tempo medido pelo app.
    expect(falhaGoogle(new ErroInteracao('APIConnectionError', undefined))).toEqual({ tipo: 'conexao', frase: ERROS.semInternet });
    expect(falhaGoogle(new ErroInteracao('x', undefined))).toEqual({ tipo: 'conexao', frase: ERROS.semInternet });
    expect(falhaGoogle(new ErroInteracao('APIUserAbortError', undefined))).toEqual({ tipo: 'cancelado', frase: ERROS.cancelado });
    expect(falhaGoogle(new ErroInteracao('APIConnectionTimeoutError', undefined))).toEqual({ tipo: 'tempo', frase: ERROS.demorou });
    expect(falhaGoogle(new TempoEsgotadoIa())).toEqual({ tipo: 'tempo', frase: ERROS.demorou });
    // O `models.get` (Testar chave): o ApiError exportado, e o TypeError do fetch sem rede.
    expect(falhaGoogle(new ApiError({ message: JSON.stringify({ error: { code: 401 } }), status: 401 }))).toEqual({
      tipo: '401',
      frase: ERROS.chaveInvalida,
    });
    expect(
      falhaGoogle(new ApiError({ message: JSON.stringify({ error: { code: 400, status: 'FAILED_PRECONDITION' } }), status: 400 })),
    ).toEqual({ tipo: '400-precondicao', frase: ERROS.semPermissao });
    expect(falhaGoogle(new TypeError('fetch failed'))).toEqual({ tipo: 'conexao', frase: ERROS.semInternet });
    // A continuação interrompida traz o erro de verdade no `cause`.
    const interrompida = new ContinuationInterruptedError({ message: 'x', cause: new ErroInteracao('RateLimitError', 429) });
    expect(falhaGoogle(interrompida)).toEqual({ tipo: '429', frase: ERROS.semCredito });
    expect(falhaGoogle(new Error('outro'))).toEqual({ tipo: 'outro', frase: ERROS.desconhecido });
    expect(falhaGoogle('texto')).toEqual({ tipo: 'outro', frase: ERROS.desconhecido });
  });
});

describe('Gemini: o cliente de verdade', () => {
  it('apaga o GOOGLE_GENAI_DEBUG do ambiente (com ele o SDK escreveria a chave no console), sem pedir nada', () => {
    const antes = process.env.GOOGLE_GENAI_DEBUG;
    try {
      process.env.GOOGLE_GENAI_DEBUG = '1';
      const cliente = clienteGoogle('AIzaFAKEchaveFALSAdeTESTE');
      expect(process.env.GOOGLE_GENAI_DEBUG).toBeUndefined();
      expect(typeof cliente.criarInteracao).toBe('function');
    } finally {
      if (antes === undefined) delete process.env.GOOGLE_GENAI_DEBUG;
      else process.env.GOOGLE_GENAI_DEBUG = antes;
    }
  });
});

describe('Gemini: fimGoogle (a interação vira o fim conferido)', () => {
  const { candidatos } = contextoIa();

  it('completa: o output_text conferido e o modelo que respondeu', () => {
    expect(fimGoogle(interacao(), candidatos)).toEqual({
      fim: { ok: true, provedor: 'google', modelo: MODELO_GOOGLE, resposta: { ...RESPOSTA, upgrade: null } },
      tipo: 'ok',
    });
  });

  it('bloqueio de segurança (failed com o código em errors): recusa', () => {
    for (const code of ['safety', 'PROHIBITED_CONTENT', 'recitation', 'blocklist']) {
      expect(fimGoogle(interacao({ status: 'failed', errors: [{ code, message: 'x' }], output_text: undefined }), candidatos)).toEqual({
        fim: { ok: false, erro: ERROS.recusa },
        tipo: 'recusa',
      });
    }
  });

  it('failed por limite, por instabilidade ou sem código; orçamento estourado', () => {
    expect(fimGoogle(interacao({ status: 'failed', errors: [{ code: 'quota_exceeded' }] }), candidatos).fim).toEqual({
      ok: false,
      erro: ERROS.semCredito,
    });
    expect(fimGoogle(interacao({ status: 'failed', errors: [{ code: 'service_unavailable' }] }), candidatos).fim).toEqual({
      ok: false,
      erro: ERROS.instavel,
    });
    expect(fimGoogle(interacao({ status: 'failed' }), candidatos).fim).toEqual({ ok: false, erro: ERROS.desconhecido });
    expect(fimGoogle(interacao({ status: 'budget_exceeded' }), candidatos).fim).toEqual({ ok: false, erro: ERROS.semCredito });
    expect(fimGoogle(interacao({ status: 'in_progress' }), candidatos).fim).toEqual({ ok: false, erro: ERROS.desconhecido });
  });

  it('cortada (incomplete, requires_continuation), vazia, JSON quebrado: fora do formato', () => {
    expect(fimGoogle(interacao({ status: 'incomplete' }, '{"itens":['), candidatos)).toEqual({
      fim: { ok: false, erro: ERRO_FORMATO_IA },
      tipo: 'cortada',
    });
    expect(fimGoogle(interacao({ status: 'requires_continuation' }), candidatos).tipo).toBe('cortada');
    expect(fimGoogle(interacao({}, ''), candidatos)).toEqual({ fim: { ok: false, erro: ERRO_FORMATO_IA }, tipo: 'vazia' });
    expect(fimGoogle(interacao({ output_text: undefined }), candidatos).tipo).toBe('vazia');
    expect(fimGoogle(interacao({}, '{"itens": ['), candidatos)).toEqual({ fim: { ok: false, erro: ERRO_FORMATO_IA }, tipo: 'formato' });
  });
});

describe('Gemini: os canais com o cliente falso', () => {
  it('sucesso: a chave só no cliente, o pedido do Gemini, a resposta conferida e o provedor no fim', async () => {
    const { canais, chamadas, log } = await canaisProntos(() => interacao());
    const ctx = contextoIa();
    expect(await canais.pedirDicas('google', ctx)).toEqual({
      ok: true,
      provedor: 'google',
      modelo: MODELO_GOOGLE,
      resposta: { ...RESPOSTA, upgrade: null },
    });
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0].chave).toBe(CHAVE);
    expect(chamadas[0].params).toEqual(pedidoGoogle(ctx));
    expect(JSON.stringify(chamadas[0].params)).not.toContain('SEGREDO');
    expect(log.some((l) => l.includes('dicas (google) terminou (ok)'))).toBe(true);
    expect(log.join('\n')).not.toContain('SEGREDO');
  });

  it('chave inválida, limite e sem internet: frases curtas; no log só o rótulo', async () => {
    for (const [erro, frase] of [
      [new ErroInteracao('AuthenticationError', 401), ERROS.chaveInvalida],
      [new ErroInteracao('RateLimitError', 429), ERROS.semCredito],
      [new ErroInteracao('APIConnectionError', undefined), ERROS.semInternet],
    ] as const) {
      const { canais, log } = await canaisProntos(() => {
        throw erro;
      });
      expect(await canais.pedirDicas('google', contextoIa())).toEqual({ ok: false, erro: frase });
      expect(await canais.testarChave('google')).toEqual({ ok: false, erro: frase });
      expect(log.join('\n')).not.toContain('SEGREDO');
      expect(log.some((l) => l.includes('(google) falhou ('))).toBe(true);
    }
  });

  it('bloqueio, JSON quebrado e cortada pelos canais', async () => {
    const bloqueio = interacao({ status: 'failed', errors: [{ code: 'safety' }], output_text: undefined });
    expect(await (await canaisProntos(() => bloqueio)).canais.pedirDicas('google', contextoIa())).toEqual({ ok: false, erro: ERROS.recusa });
    expect(await (await canaisProntos(() => interacao({}, '{"itens"'))).canais.pedirDicas('google', contextoIa())).toEqual({
      ok: false,
      erro: ERRO_FORMATO_IA,
    });
    expect(await (await canaisProntos(() => interacao({ status: 'incomplete' }, ''))).canais.pedirDicas('google', contextoIa())).toEqual({
      ok: false,
      erro: ERRO_FORMATO_IA,
    });
  });

  it('cancelar: o sinal chega ao cliente, sai como cancelado e libera a vez', async () => {
    let vez = 0;
    const { canais, chamadas } = await canaisProntos((c) => (vez++ === 0 ? esperarAbort(c) : interacao()));
    const pedido = canais.pedirDicas('google', contextoIa());
    // v1.0.0: a chave é lida de forma assíncrona antes do cliente; espera o pedido chegar nele.
    await vi.waitFor(() => expect(chamadas).toHaveLength(1));
    canais.cancelar();
    expect(await pedido).toEqual({ ok: false, erro: ERROS.cancelado, cancelado: true });
    expect(chamadas[0].signal.aborted).toBe(true);
    expect(await canais.pedirDicas('google', contextoIa())).toMatchObject({ ok: true });
  });

  it('tempo limite medido pelo app: o sinal cai no cliente e a frase é "demorou", não "cancelado"', async () => {
    const { canais, chamadas, log } = await canaisProntos((c) => esperarAbort(c), { pedidoMs: 20, testeMs: 20 });
    expect(await canais.pedirDicas('google', contextoIa())).toEqual({ ok: false, erro: ERROS.demorou });
    expect(chamadas[0].signal.aborted).toBe(true);
    expect(await canais.testarChave('google')).toEqual({ ok: false, erro: ERROS.demorou });
    expect(log.some((l) => l.includes('(google) falhou (tempo)'))).toBe(true);
  });

  it('testar a chave: lê o modelo das dicas (não gera texto)', async () => {
    const { canais, chamadas } = await canaisProntos(() => ({ name: `models/${MODELO_GOOGLE}` }));
    expect(await canais.testarChave('google')).toEqual({ ok: true });
    expect(chamadas).toEqual([expect.objectContaining({ tipo: 'modelo', modelo: 'gemini-4-carbon', chave: CHAVE })]);
    const { canais: semPermissao } = await canaisProntos(() => {
      throw new ApiError({ message: JSON.stringify({ error: { code: 403, status: 'PERMISSION_DENIED' } }), status: 403 });
    });
    expect(await semPermissao.testarChave('google')).toEqual({ ok: false, erro: ERROS.semPermissao });
  });
});
