import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { APIConnectionError, APIConnectionTimeoutError, APIError, APIUserAbortError } from 'openai';
import type { Response as RespostaOpenai, ResponseCreateParamsNonStreaming } from 'openai/resources/responses/responses';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { ERRO_FORMATO_IA, esquemaDoProvedor, LIMITES_IA, mensagemDoContexto, SISTEMA_DICAS } from '../src/domain/ia';
import { cofreFalso, contextoIa, RESPOSTA } from './fixtures/ia';
import { criarCanaisIa, ERROS_POR_PROVEDOR } from './ia';
import { MAX_TOKENS_DICAS } from './iaComum';
import {
  falhaOpenai,
  fimOpenai,
  MODELO_OPENAI,
  pedidoOpenai,
  URL_API_OPENAI,
  type ClienteOpenai,
  type FabricaClienteOpenai,
} from './iaOpenai';

/* v0.15.0: a OpenAI nas dicas com IA, com cliente falso. Nenhum teste fala com a API. */

const CHAVE = 'sk-proj-SEGREDOsegredoSEGREDO-9876';
const ERROS = ERROS_POR_PROVEDOR.openai;

const pastas: string[] = [];
afterAll(() => {
  for (const p of pastas) fs.rmSync(p, { recursive: true, force: true });
});

/** Uma resposta da Responses API como o SDK devolve (só os campos que o app lê importam). */
function resposta(mudar: Record<string, unknown> = {}, texto = JSON.stringify(RESPOSTA)): RespostaOpenai {
  return {
    id: 'resp_teste',
    object: 'response',
    model: 'gpt-6.3-astra-2026-11-20',
    status: 'completed',
    error: null,
    incomplete_details: null,
    output: [
      { type: 'reasoning', id: 'rs_1', summary: [] },
      {
        type: 'message',
        id: 'msg_1',
        role: 'assistant',
        status: 'completed',
        content: [{ type: 'output_text', text: texto, annotations: [] }],
      },
    ],
    output_text: texto,
    ...mudar,
  } as unknown as RespostaOpenai;
}

/** O corpo de erro como a API manda; a mensagem traz a chave pra provar que ela não vaza. */
function erroApi(status: number, corpo: { type?: string; code?: string } = {}): APIError {
  return APIError.generate(
    status,
    { error: { message: `Incorrect API key provided: ${CHAVE}`, ...corpo } },
    `chave ${CHAVE}`,
    new Headers(),
  );
}

interface Chamada {
  chave: string;
  tipo: 'resposta' | 'modelo';
  params?: ResponseCreateParamsNonStreaming;
  modelo?: string;
  signal: AbortSignal;
}

/** Cliente falso: guarda cada chamada e responde com `responder` (que pode lançar ou esperar). */
function clienteFalso(responder: (c: Chamada) => Promise<unknown> | unknown) {
  const chamadas: Chamada[] = [];
  const fabrica: FabricaClienteOpenai = (chave) => {
    const cliente: ClienteOpenai = {
      criarResposta: async (params, { signal }) => {
        const c: Chamada = { chave, tipo: 'resposta', params, signal };
        chamadas.push(c);
        return (await responder(c)) as RespostaOpenai;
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

async function canaisProntos(responder: (c: Chamada) => Promise<unknown> | unknown) {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'bmx-ia-openai-'));
  pastas.push(pasta);
  const log: string[] = [];
  const { fabrica, chamadas } = clienteFalso(responder);
  const canais = criarCanaisIa({
    pasta,
    cofre: cofreFalso(),
    criarClienteOpenai: fabrica,
    criarCliente: () => {
      throw new Error('a Anthropic não devia ser chamada');
    },
    registrar: (evento, erro) => log.push(`${evento}${erro === undefined ? '' : ` | ${String(erro)}`}`),
  });
  expect(await canais.salvarChave('openai', CHAVE)).toMatchObject({ ok: true });
  return { canais, chamadas, log };
}

function esperarCancelar(c: Chamada): Promise<never> {
  return new Promise((_ok, falha) => c.signal.addEventListener('abort', () => falha(new APIUserAbortError())));
}

describe('OpenAI: o pedido', () => {
  it('Responses API: sistema nas instructions, contexto como mensagem, schema estrito, raciocínio médio e store false', () => {
    const ctx = contextoIa();
    const p = pedidoOpenai(ctx);
    expect(p.model).toBe('gpt-6.3-astra');
    expect(MODELO_OPENAI).toBe('gpt-6.3-astra');
    expect(p.instructions).toBe(SISTEMA_DICAS);
    expect(p.input).toEqual([{ role: 'user', content: mensagemDoContexto(ctx) }]);
    expect(p.reasoning).toEqual({ effort: 'medium' });
    expect(p.max_output_tokens).toBe(MAX_TOKENS_DICAS);
    expect(p.text).toEqual({ format: { type: 'json_schema', name: 'dicas', strict: true, schema: esquemaDoProvedor('openai') } });
    expect(p.store).toBe(false);
    expect(p.stream).toBeUndefined();
    // Nada que o modelo de raciocínio não aceita.
    expect(p.temperature).toBeUndefined();
    expect(p.top_p).toBeUndefined();
    expect(p.service_tier).toBeUndefined();
    expect(URL_API_OPENAI).toBe('https://api.openai.com/v1');
  });

  it('o schema segue as regras do modo estrito: todo objeto fechado e com todos os campos em required', () => {
    const esquema = pedidoOpenai(contextoIa()).text?.format as { schema: Record<string, unknown> };
    const objetos: Record<string, unknown>[] = [];
    const visitar = (v: unknown) => {
      if (Array.isArray(v)) v.forEach(visitar);
      else if (v && typeof v === 'object') {
        const o = v as Record<string, unknown>;
        if (o.type === 'object') objetos.push(o);
        Object.values(o).forEach(visitar);
      }
    };
    visitar(esquema.schema);
    expect(objetos.length).toBeGreaterThanOrEqual(4);
    for (const o of objetos) {
      expect(o.additionalProperties).toBe(false);
      expect([...(o.required as string[])].sort()).toEqual(Object.keys(o.properties as object).sort());
    }
    expect((esquema.schema.properties as { itens: { maxItems: number } }).itens.maxItems).toBe(LIMITES_IA.itens);
  });
});

describe('OpenAI: falhaOpenai (erros tipados do SDK)', () => {
  it('cada classe na sua frase, com o nome da OpenAI', () => {
    expect(falhaOpenai(erroApi(401))).toEqual({ tipo: '401', frase: ERROS.chaveInvalida });
    expect(ERROS.chaveInvalida).toContain('OpenAI');
    expect(falhaOpenai(erroApi(429, { type: 'requests' }))).toEqual({ tipo: '429', frase: ERROS.semCredito });
    expect(falhaOpenai(erroApi(429, { code: 'credit_balance_exhausted' }))).toEqual({ tipo: '429-credito', frase: ERROS.semCredito });
    expect(falhaOpenai(erroApi(429, { type: 'insufficient_quota' }))).toEqual({ tipo: '429-credito', frase: ERROS.semCredito });
    expect(falhaOpenai(erroApi(403))).toEqual({ tipo: '403', frase: ERROS.semPermissao });
    expect(falhaOpenai(erroApi(404))).toEqual({ tipo: '404', frase: ERROS.semPermissao });
    expect(falhaOpenai(erroApi(400))).toEqual({ tipo: '400', frase: ERROS.pedidoInvalido });
    expect(falhaOpenai(erroApi(503, { code: 'server_is_overloaded' }))).toEqual({ tipo: '503', frase: ERROS.instavel });
    expect(falhaOpenai(erroApi(409))).toEqual({ tipo: 'api-409', frase: ERROS.desconhecido });
    expect(falhaOpenai(new APIConnectionError({ message: 'x' }))).toEqual({ tipo: 'conexao', frase: ERROS.semInternet });
    expect(falhaOpenai(new APIConnectionTimeoutError())).toEqual({ tipo: 'tempo', frase: ERROS.demorou });
    expect(falhaOpenai(new APIUserAbortError())).toEqual({ tipo: 'cancelado', frase: ERROS.cancelado });
    expect(falhaOpenai(new TypeError('x'))).toEqual({ tipo: 'outro', frase: ERROS.desconhecido });
  });
});

describe('OpenAI: fimOpenai (a resposta vira o fim conferido)', () => {
  const { candidatos } = contextoIa();

  it('sucesso: o texto das mensagens, conferido, e o modelo que respondeu', () => {
    expect(fimOpenai(resposta(), candidatos)).toEqual({
      fim: { ok: true, provedor: 'openai', modelo: 'gpt-6.3-astra-2026-11-20', resposta: { ...RESPOSTA, upgrade: null } },
      tipo: 'ok',
    });
  });

  it('recusa (parte refusal), filtro de conteúdo e política: recusa', () => {
    const recusa = resposta({
      output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'refusal', refusal: 'Não posso.' }] }],
      output_text: '',
    });
    expect(fimOpenai(recusa, candidatos)).toEqual({ fim: { ok: false, erro: ERROS.recusa }, tipo: 'recusa' });
    const filtro = resposta({ status: 'incomplete', incomplete_details: { reason: 'content_filter' } });
    expect(fimOpenai(filtro, candidatos).tipo).toBe('recusa');
    const politica = resposta({ status: 'failed', error: { code: 'bio_policy', message: 'x' } });
    expect(fimOpenai(politica, candidatos).fim).toEqual({ ok: false, erro: ERROS.recusa });
  });

  it('cortada no teto de tokens: fora do formato; prazo do raciocínio: demorou', () => {
    const cortada = resposta({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } }, '{"itens":[');
    expect(fimOpenai(cortada, candidatos)).toEqual({ fim: { ok: false, erro: ERRO_FORMATO_IA }, tipo: 'cortada' });
    const prazo = resposta({ status: 'incomplete', incomplete_details: { reason: 'reasoning_deadline_exceeded' } });
    expect(fimOpenai(prazo, candidatos).fim).toEqual({ ok: false, erro: ERROS.demorou });
  });

  it('falhou no servidor: pela frase do código', () => {
    expect(fimOpenai(resposta({ status: 'failed', error: { code: 'server_error', message: 'x' } }), candidatos).fim).toEqual({
      ok: false,
      erro: ERROS.instavel,
    });
    expect(fimOpenai(resposta({ status: 'failed', error: { code: 'rate_limit_exceeded', message: 'x' } }), candidatos).fim).toEqual({
      ok: false,
      erro: ERROS.semCredito,
    });
    expect(fimOpenai(resposta({ status: 'cancelled' }), candidatos).fim).toEqual({ ok: false, erro: ERROS.desconhecido });
  });

  it('JSON quebrado, vazio ou upgrade fora da lista: fora do formato; modelo estranho vira o pedido', () => {
    expect(fimOpenai(resposta({}, '{"itens": ['), candidatos).fim).toEqual({ ok: false, erro: ERRO_FORMATO_IA });
    expect(fimOpenai(resposta({ output: [], output_text: '' }), candidatos).fim).toEqual({ ok: false, erro: ERRO_FORMATO_IA });
    const fora = JSON.stringify({ ...RESPOSTA, upgrade: { id: 'nao-existe', motivo: 'x' } });
    expect(fimOpenai(resposta({}, fora), candidatos).fim).toEqual({ ok: false, erro: ERRO_FORMATO_IA });
    expect(fimOpenai(resposta({ model: 'x'.repeat(500) }), candidatos).fim).toMatchObject({ ok: true, modelo: MODELO_OPENAI });
  });
});

describe('OpenAI: os canais com o cliente falso', () => {
  it('sucesso: a chave só no cliente, o pedido da OpenAI, a resposta conferida e o provedor no fim', async () => {
    const { canais, chamadas, log } = await canaisProntos(() => resposta());
    const ctx = contextoIa();
    const fim = await canais.pedirDicas('openai', ctx);
    expect(fim).toEqual({ ok: true, provedor: 'openai', modelo: 'gpt-6.3-astra-2026-11-20', resposta: { ...RESPOSTA, upgrade: null } });
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0].chave).toBe(CHAVE);
    expect(chamadas[0].params).toEqual(pedidoOpenai(ctx));
    expect(JSON.stringify(chamadas[0].params)).not.toContain('SEGREDO');
    expect(log.some((l) => l.includes('dicas (openai) terminou (ok)'))).toBe(true);
    expect(log.join('\n')).not.toContain('SEGREDO');
  });

  it('chave inválida, limite, sem crédito e sem internet: frases curtas; no log só o rótulo', async () => {
    for (const [erro, frase] of [
      [erroApi(401), ERROS.chaveInvalida],
      [erroApi(429), ERROS.semCredito],
      [erroApi(429, { code: 'credit_balance_exhausted' }), ERROS.semCredito],
      [new APIConnectionError({ message: `falhou com ${CHAVE}` }), ERROS.semInternet],
      [new APIConnectionTimeoutError(), ERROS.demorou],
    ] as const) {
      const { canais, log } = await canaisProntos(() => {
        throw erro;
      });
      expect(await canais.pedirDicas('openai', contextoIa())).toEqual({ ok: false, erro: frase });
      expect(await canais.testarChave('openai')).toEqual({ ok: false, erro: frase });
      expect(log.join('\n')).not.toContain('SEGREDO');
      expect(log.some((l) => l.includes('(openai) falhou ('))).toBe(true);
    }
  });

  it('recusa, JSON quebrado e cortada pelos canais', async () => {
    const recusa = resposta({
      output: [{ type: 'message', id: 'm', role: 'assistant', status: 'completed', content: [{ type: 'refusal', refusal: 'Não.' }] }],
    });
    expect(await (await canaisProntos(() => recusa)).canais.pedirDicas('openai', contextoIa())).toEqual({ ok: false, erro: ERROS.recusa });
    expect(await (await canaisProntos(() => resposta({}, '{"itens"'))).canais.pedirDicas('openai', contextoIa())).toEqual({
      ok: false,
      erro: ERRO_FORMATO_IA,
    });
    const cortada = resposta({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' } }, '');
    expect(await (await canaisProntos(() => cortada)).canais.pedirDicas('openai', contextoIa())).toEqual({ ok: false, erro: ERRO_FORMATO_IA });
  });

  it('cancelar: sai como cancelado, com o sinal abortado no cliente, e libera a vez', async () => {
    let vez = 0;
    const { canais, chamadas } = await canaisProntos((c) => (vez++ === 0 ? esperarCancelar(c) : resposta()));
    const pedido = canais.pedirDicas('openai', contextoIa());
    // v1.0.0: a chave é lida de forma assíncrona antes do cliente; espera o pedido chegar nele.
    await vi.waitFor(() => expect(chamadas).toHaveLength(1));
    canais.cancelar();
    expect(await pedido).toEqual({ ok: false, erro: ERROS.cancelado, cancelado: true });
    expect(chamadas[0].signal.aborted).toBe(true);
    expect(await canais.pedirDicas('openai', contextoIa())).toMatchObject({ ok: true });
  });

  it('testar a chave: lê o modelo das dicas (não gera texto)', async () => {
    const { canais, chamadas } = await canaisProntos(() => ({ id: MODELO_OPENAI, object: 'model', created: 0, owned_by: 'openai' }));
    expect(await canais.testarChave('openai')).toEqual({ ok: true });
    expect(chamadas).toEqual([expect.objectContaining({ tipo: 'modelo', modelo: 'gpt-6.3-astra', chave: CHAVE })]);
    const { canais: sem } = await canaisProntos(() => {
      throw erroApi(404);
    });
    expect(await sem.testarChave('openai')).toEqual({ ok: false, erro: ERROS.semPermissao });
  });
});
