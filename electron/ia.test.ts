import {
  APIConnectionError,
  APIConnectionTimeoutError,
  APIError,
  APIUserAbortError,
} from '@anthropic-ai/sdk';
import type { BetaMessage, MessageCreateParamsNonStreaming } from '@anthropic-ai/sdk/resources/beta/messages/messages';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import {
  ERRO_FORMATO_IA,
  ESQUEMA_DICAS,
  LIMITE_CONTEXTO_IA_BYTES,
  mensagemDoContexto,
  MODELO_DICAS,
  SISTEMA_DICAS,
  type ContextoIa,
} from '../src/domain/ia';
import { CANAIS } from './canais';
import {
  ARQUIVO_CHAVE,
  BETA_FALLBACK,
  criarCanaisIa,
  ERROS_IA,
  falhaDaIa,
  fimDasDicas,
  MAX_TOKENS_DICAS,
  MAX_TOKENS_TESTE,
  pedidoDasDicas,
  pedidoDoTeste,
  registrarCanaisIa,
  TEMPO_LIMITE_IA_MS,
  TENTATIVAS_IA,
  tentativasDoPedido,
  type CofreChave,
  type EnviarPedidoIa,
  type FabricaClienteIa,
} from './ia';

/* v0.14.0: os canais da IA com cofre, cliente e IPC falsos. Nenhum teste fala com a API. */

const CHAVE = 'sk-ant-api03-SEGREDOsegredoSEGREDO-wxyz';

const pastas: string[] = [];
function pastaNova(): string {
  const p = fs.mkdtempSync(path.join(os.tmpdir(), 'bmx-ia-'));
  pastas.push(p);
  return p;
}
afterAll(() => {
  for (const p of pastas) fs.rmSync(p, { recursive: true, force: true });
});

/** Cofre falso: "cifra" invertendo o texto (a chave nunca fica legível no arquivo). */
function cofreFalso(disponivel = true): CofreChave {
  return {
    isEncryptionAvailable: () => disponivel,
    encryptString: (t) => Buffer.from(`cifra:${[...t].reverse().join('')}`, 'utf8'),
    decryptString: (b) => {
      const t = b.toString('utf8');
      if (!t.startsWith('cifra:')) throw new Error('não decifra');
      return [...t.slice('cifra:'.length)].reverse().join('');
    },
  };
}

function contextoIa(): ContextoIa {
  const condicoes = {
    gabineteFechado: true,
    programasFechados: true,
    planoEnergia: 'Alto desempenho',
    versaoDriverGpu: '25.11.1',
    perfilBios: 'padrão',
    ambienteC: null,
    windows: 'Windows 11 Pro (10.0.26300)',
  };
  return {
    versao: 1,
    rodada: {
      data: '2026-11-16',
      bateria: 'classica',
      completa: true,
      condicoes,
      resultados: [{ teste: 'cpuz', origem: 'digitado', valores: { multi: 6040, single: 641 } }],
      jogos: [],
    },
    anterior: null,
    diferencas: [],
    mudancas: { tipo: 'linhaDeBase', itens: [] },
    pecas: {
      processador: 'Ryzen 7 5700X',
      placaDeVideo: 'Radeon RX 9060 XT 16 GB',
      placaMae: null,
      chipset: null,
      ram: { gb: 32, mts: 3200, pentes: 2, tipo: 'DDR4' },
      fonte: null,
      discos: [],
    },
    notas: { geral: 7.1, pecas: [] },
    avisos: [
      {
        id: 'gpu-hotspot-diferenca',
        classe: 'B',
        gravidade: 'grave',
        peca: 'gpu',
        valor: 38,
        titulo: 'Hotspot da placa de vídeo bem acima da média',
        viu: 'GPU a 54 °C e hotspot a 92 °C: 38 °C de diferença.',
      },
    ],
    dispensados: [],
    ressalvas: [],
    candidatos: [{ id: 'amd-ryzen-7-5800x3d', tipo: 'cpu', nome: 'Ryzen 7 5800X3D', motivo: 'Mesmo soquete (AM4).' }],
  };
}

const RESPOSTA = {
  itens: [
    {
      titulo: 'Hotspot alto na placa de vídeo',
      viu: 'GPU a 54 °C e hotspot a 92 °C (38 °C de diferença).',
      porque: 'Diferença grande costuma ser pasta térmica ou contato ruim.',
      fazer: 'Limpe a poeira e confira os fans; se estiver na garantia, fale com a loja antes de abrir.',
      confianca: 'media',
    },
  ],
  gargalo: { peca: 'refrigeracao', explicacao: 'A temperatura limita o clock da placa.' },
  upgrade: null,
};

/** Uma mensagem da API como o SDK devolve (só os campos que o app lê importam). */
function mensagem(mudar: Omit<Partial<BetaMessage>, 'content'> & { content?: unknown[] } = {}): BetaMessage {
  return {
    id: 'msg_teste',
    type: 'message',
    role: 'assistant',
    model: MODELO_DICAS,
    content: [{ type: 'text', text: JSON.stringify(RESPOSTA), citations: null }],
    stop_reason: 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 10 },
    ...mudar,
  } as unknown as BetaMessage;
}

/** O corpo de erro da API, como vem do servidor. */
function erroApi(status: number, tipo: string): APIError {
  return APIError.generate(
    status,
    { type: 'error', error: { type: tipo, message: `x-api-key ${CHAVE} recusada` } },
    `x-api-key ${CHAVE} recusada`,
    new Headers(),
  );
}

interface Chamada {
  chave: string;
  params: MessageCreateParamsNonStreaming;
  signal: AbortSignal;
}

/** Cliente falso: guarda cada chamada e responde com `responder` (que pode lançar ou esperar). */
function clienteFalso(responder: (c: Chamada) => Promise<BetaMessage> | BetaMessage): {
  fabrica: FabricaClienteIa;
  chamadas: Chamada[];
} {
  const chamadas: Chamada[] = [];
  const fabrica: FabricaClienteIa = (chave) => {
    const enviar: EnviarPedidoIa = async (params, { signal }) => {
      const c = { chave, params, signal };
      chamadas.push(c);
      return responder(c);
    };
    return enviar;
  };
  return { fabrica, chamadas };
}

/** Canais com a chave já salva, cliente falso e o log guardado. */
function canaisProntos(responder: (c: Chamada) => Promise<BetaMessage> | BetaMessage, salvar = true) {
  const pasta = pastaNova();
  const log: string[] = [];
  const { fabrica, chamadas } = clienteFalso(responder);
  const canais = criarCanaisIa({
    pasta,
    cofre: cofreFalso(),
    criarCliente: fabrica,
    registrar: (evento, erro) => log.push(`${evento}${erro === undefined ? '' : ` | ${String(erro)}`}`),
  });
  if (salvar) expect(canais.salvarChave(CHAVE)).toMatchObject({ ok: true });
  return { canais, chamadas, log, pasta };
}

/** Espera o sinal ser abortado e rejeita como o SDK (APIUserAbortError). */
function esperarCancelar(c: Chamada): Promise<BetaMessage> {
  return new Promise((_ok, falha) => {
    c.signal.addEventListener('abort', () => falha(new APIUserAbortError()));
  });
}

describe('chave da IA (safeStorage)', () => {
  it('sem chave: status vazio', () => {
    const { canais } = canaisProntos(() => mensagem(), false);
    expect(canais.status()).toEqual({ chaveSalva: false, final: null });
  });

  it('salva cifrada (nunca em texto no arquivo) e o status traz só os 4 últimos caracteres', () => {
    const { canais, pasta, log } = canaisProntos(() => mensagem(), false);
    expect(canais.salvarChave(`  ${CHAVE}\n`)).toEqual({ ok: true, status: { chaveSalva: true, final: 'wxyz' } });
    const bruto = fs.readFileSync(path.join(pasta, ARQUIVO_CHAVE), 'utf8');
    expect(bruto).not.toContain('SEGREDO');
    expect(bruto).not.toContain(CHAVE);
    expect(fs.existsSync(path.join(pasta, `${ARQUIVO_CHAVE}.tmp`))).toBe(false);
    expect(canais.status()).toEqual({ chaveSalva: true, final: 'wxyz' });
    expect(JSON.stringify(canais.status())).not.toContain('SEGREDO');
    expect(log.join('\n')).not.toContain('SEGREDO');
  });

  it('recusa o que não parece chave', () => {
    const { canais, pasta } = canaisProntos(() => mensagem(), false);
    for (const ruim of ['', '   ', 'curta', 'sk-ant-api03 com espaço no meio', 'x'.repeat(301), 42, null, { chave: CHAVE }]) {
      expect(canais.salvarChave(ruim)).toEqual({ ok: false, erro: ERROS_IA.chaveMalFormada });
    }
    expect(fs.existsSync(path.join(pasta, ARQUIVO_CHAVE))).toBe(false);
  });

  it('sem safeStorage disponível: recusa com a frase e não grava nada', () => {
    const pasta = pastaNova();
    const canais = criarCanaisIa({ pasta, cofre: cofreFalso(false), criarCliente: clienteFalso(() => mensagem()).fabrica });
    expect(canais.salvarChave(CHAVE)).toEqual({ ok: false, erro: ERROS_IA.semCifra });
    expect(fs.readdirSync(pasta)).toEqual([]);
    expect(canais.status()).toEqual({ chaveSalva: false, final: null });
  });

  it('remover apaga o arquivo; remover sem chave não falha', () => {
    const { canais, pasta } = canaisProntos(() => mensagem());
    canais.removerChave();
    expect(fs.existsSync(path.join(pasta, ARQUIVO_CHAVE))).toBe(false);
    expect(canais.status()).toEqual({ chaveSalva: false, final: null });
    expect(() => canais.removerChave()).not.toThrow();
  });

  it('arquivo que não decifra (outro usuário, estragado): como sem chave', () => {
    const { canais, pasta, log } = canaisProntos(() => mensagem(), false);
    fs.writeFileSync(path.join(pasta, ARQUIVO_CHAVE), 'lixo');
    expect(canais.status()).toEqual({ chaveSalva: false, final: null });
    expect(log.some((l) => l.includes('não abriu'))).toBe(true);
  });
});

describe('pedido das dicas (forma do pedido pra API)', () => {
  it('modelo, pensamento adaptativo, esforço médio, schema, sistema cacheável e fallback do servidor', () => {
    const ctx = contextoIa();
    const p = pedidoDasDicas(ctx);
    expect(p.model).toBe('claude-opus-5-5');
    expect(p.thinking).toEqual({ type: 'adaptive' });
    expect(p.output_config).toEqual({ effort: 'medium', format: { type: 'json_schema', schema: ESQUEMA_DICAS } });
    expect(p.system).toEqual([{ type: 'text', text: SISTEMA_DICAS, cache_control: { type: 'ephemeral' } }]);
    expect(p.messages).toEqual([{ role: 'user', content: mensagemDoContexto(ctx) }]);
    expect(p.betas).toEqual([BETA_FALLBACK]);
    expect(BETA_FALLBACK).toBe('server-side-fallback-2026-07-01');
    expect(p.fallbacks).toBe('default');
    expect(p.stream).toBeUndefined();
  });

  it('o teste da chave é o pedido mínimo', () => {
    const p = pedidoDoTeste();
    expect(p.model).toBe(MODELO_DICAS);
    expect(p.max_tokens).toBe(MAX_TOKENS_TESTE);
    expect(p.max_tokens).toBeLessThanOrEqual(16);
    expect(p.output_config).toEqual({ effort: 'low' });
    expect(p.system).toBeUndefined();
  });
  it('tempo limite e tentativas: o das dicas nunca repete (pagaria de novo); o teste repete uma vez', () => {
    expect(TEMPO_LIMITE_IA_MS).toBe(600_000);
    expect(TENTATIVAS_IA).toBe(1);
    expect(tentativasDoPedido(pedidoDoTeste())).toBe(1);
    expect(tentativasDoPedido({ max_tokens: MAX_TOKENS_DICAS })).toBe(0);
    expect(tentativasDoPedido(pedidoDasDicas(contextoIa()))).toBe(0);
  });
});

describe('falhaDaIa: erros tipados do SDK viram frases curtas', () => {
  it('cada classe na sua frase', () => {
    expect(falhaDaIa(erroApi(401, 'authentication_error'))).toEqual({ tipo: '401', frase: ERROS_IA.chaveInvalida });
    expect(falhaDaIa(erroApi(429, 'rate_limit_error'))).toEqual({ tipo: '429', frase: ERROS_IA.semCredito });
    expect(falhaDaIa(erroApi(402, 'billing_error'))).toEqual({ tipo: '402', frase: ERROS_IA.semCredito });
    // Saldo baixo que volta como 400 com o tipo `billing_error`: falta de crédito, não pedido inválido.
    expect(falhaDaIa(erroApi(400, 'billing_error'))).toEqual({ tipo: 'credito-400', frase: ERROS_IA.semCredito });
    expect(falhaDaIa(erroApi(400, 'invalid_request_error'))).toEqual({ tipo: '400', frase: ERROS_IA.pedidoInvalido });
    expect(falhaDaIa(erroApi(403, 'permission_error'))).toEqual({ tipo: '403', frase: ERROS_IA.semPermissao });
    expect(falhaDaIa(erroApi(529, 'overloaded_error'))).toEqual({ tipo: '529', frase: ERROS_IA.instavel });
    expect(falhaDaIa(erroApi(500, 'api_error'))).toEqual({ tipo: '500', frase: ERROS_IA.instavel });
    expect(falhaDaIa(erroApi(404, 'not_found_error'))).toEqual({ tipo: 'api-404', frase: ERROS_IA.desconhecido });
    expect(falhaDaIa(new APIConnectionError({ message: 'Connection error.' }))).toEqual({ tipo: 'conexao', frase: ERROS_IA.semInternet });
    expect(falhaDaIa(new APIConnectionTimeoutError())).toEqual({ tipo: 'tempo', frase: ERROS_IA.demorou });
    expect(falhaDaIa(new APIUserAbortError())).toEqual({ tipo: 'cancelado', frase: ERROS_IA.cancelado });
    expect(falhaDaIa(new TypeError('x'))).toEqual({ tipo: 'outro', frase: ERROS_IA.desconhecido });
    expect(falhaDaIa('texto')).toEqual({ tipo: 'outro', frase: ERROS_IA.desconhecido });
  });
});

describe('fimDasDicas: a mensagem da API vira o fim conferido', () => {
  const { candidatos } = contextoIa();

  it('a recusa vem antes de ler o conteúdo', () => {
    expect(fimDasDicas(mensagem({ stop_reason: 'refusal', content: [] }), candidatos).fim).toEqual({
      ok: false,
      erro: ERROS_IA.recusa,
    });
  });

  it('cortada no max_tokens: fora do formato', () => {
    const m = mensagem({ stop_reason: 'max_tokens', content: [{ type: 'text', text: '{"itens":[', citations: null }] });
    expect(fimDasDicas(m, candidatos)).toEqual({ fim: { ok: false, erro: ERRO_FORMATO_IA }, tipo: 'cortada' });
  });

  it('com pensamento e bloco de fallback: só o texto conta, e o modelo é o que respondeu', () => {
    const m = mensagem({
      model: 'claude-opus-4-8',
      content: [
        { type: 'fallback', from: { model: MODELO_DICAS }, to: { model: 'claude-opus-4-8' } },
        { type: 'thinking', thinking: '', signature: 'sig' },
        { type: 'text', text: JSON.stringify(RESPOSTA), citations: null },
      ],
    });
    expect(fimDasDicas(m, candidatos).fim).toMatchObject({ ok: true, modelo: 'claude-opus-4-8', resposta: { gargalo: { peca: 'refrigeracao' } } });
  });
});

describe('canais da IA com o cliente falso', () => {
  it('sucesso: a chave vai só pro cliente, o pedido leva o contexto e a resposta volta conferida', async () => {
    const { canais, chamadas, log } = canaisProntos(() => mensagem());
    const ctx = contextoIa();
    const fim = await canais.pedirDicas(ctx);
    expect(fim).toEqual({
      ok: true,
      modelo: MODELO_DICAS,
      resposta: { itens: RESPOSTA.itens, gargalo: RESPOSTA.gargalo, upgrade: null },
    });
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0].chave).toBe(CHAVE);
    expect(chamadas[0].params).toEqual(pedidoDasDicas(ctx));
    expect(JSON.stringify(chamadas[0].params)).not.toContain('SEGREDO');
    expect(JSON.stringify(fim)).not.toContain('SEGREDO');
    expect(log.join('\n')).not.toContain('SEGREDO');
    expect(log.some((l) => l.includes('dicas terminou (ok)'))).toBe(true);
  });

  it('upgrade com id fora dos candidatos enviados: fora do formato', async () => {
    const resposta = { ...RESPOSTA, upgrade: { id: 'intel-core-i9-14900k', motivo: 'Mais rápido.' } };
    const { canais } = canaisProntos(() => mensagem({ content: [{ type: 'text', text: JSON.stringify(resposta), citations: null }] }));
    expect(await canais.pedirDicas(contextoIa())).toEqual({ ok: false, erro: ERRO_FORMATO_IA });
  });

  it('JSON quebrado: fora do formato', async () => {
    const { canais } = canaisProntos(() => mensagem({ content: [{ type: 'text', text: '{"itens": [', citations: null }] }));
    expect(await canais.pedirDicas(contextoIa())).toEqual({ ok: false, erro: ERRO_FORMATO_IA });
  });

  it('recusa do modelo (stop_reason refusal)', async () => {
    const { canais, log } = canaisProntos(() => mensagem({ stop_reason: 'refusal', content: [] }));
    expect(await canais.pedirDicas(contextoIa())).toEqual({ ok: false, erro: ERROS_IA.recusa });
    expect(log.some((l) => l.includes('(recusa)'))).toBe(true);
  });

  it('401, 429, sem internet: frases curtas; no log só o rótulo, nunca a mensagem (nem a chave)', async () => {
    for (const [erro, frase] of [
      [erroApi(401, 'authentication_error'), ERROS_IA.chaveInvalida],
      [erroApi(429, 'rate_limit_error'), ERROS_IA.semCredito],
      [new APIConnectionError({ message: `falhou com ${CHAVE}` }), ERROS_IA.semInternet],
    ] as const) {
      const { canais, log } = canaisProntos(() => {
        throw erro;
      });
      expect(await canais.pedirDicas(contextoIa())).toEqual({ ok: false, erro: frase });
      expect(await canais.testarChave()).toEqual({ ok: false, erro: frase });
      expect(log.join('\n')).not.toContain('SEGREDO');
      expect(log.some((l) => l.includes('falhou ('))).toBe(true);
    }
  });

  it('sem chave salva: nem cria o cliente', async () => {
    const { canais, chamadas } = canaisProntos(() => mensagem(), false);
    expect(await canais.pedirDicas(contextoIa())).toEqual({ ok: false, erro: ERROS_IA.semChave });
    expect(await canais.testarChave()).toEqual({ ok: false, erro: ERROS_IA.semChave });
    expect(chamadas).toHaveLength(0);
  });

  it('contexto que não passa na conferência (forma ou tamanho): recusado sem chamar a API', async () => {
    const { canais, chamadas } = canaisProntos(() => mensagem());
    const grande = contextoIa();
    grande.avisos = Array.from({ length: 400 }, (_, i) => ({ ...contextoIa().avisos[0], id: `a-${i}`, viu: 'x'.repeat(200) }));
    expect(JSON.stringify(grande).length).toBeGreaterThan(LIMITE_CONTEXTO_IA_BYTES);
    for (const ruim of [null, 'texto', { versao: 2 }, { ...contextoIa(), candidatos: 'x' }, grande]) {
      expect(await canais.pedirDicas(ruim)).toEqual({ ok: false, erro: ERROS_IA.contexto });
    }
    expect(chamadas).toHaveLength(0);
  });

  it('testar a chave: o pedido mínimo e ok com qualquer resposta', async () => {
    const { canais, chamadas } = canaisProntos(() => mensagem({ stop_reason: 'max_tokens', content: [] }));
    expect(await canais.testarChave()).toEqual({ ok: true });
    expect(chamadas[0].params).toEqual(pedidoDoTeste());
    expect(chamadas[0].chave).toBe(CHAVE);
  });

  it('cancelar: o pedido em andamento sai como cancelado e libera a vez', async () => {
    let vez = 0;
    const { canais } = canaisProntos((c) => (vez++ === 0 ? esperarCancelar(c) : mensagem()));
    const pedido = canais.pedirDicas(contextoIa());
    await Promise.resolve();
    canais.cancelar();
    expect(await pedido).toEqual({ ok: false, erro: ERROS_IA.cancelado, cancelado: true });
    // A vez ficou livre: o próximo pedido vai.
    expect(await canais.pedirDicas(contextoIa())).toMatchObject({ ok: true });
  });

  it('cancelado mesmo que o cliente devolva outra coisa depois do abort', async () => {
    let soltar: (m: BetaMessage) => void = () => {};
    const { canais } = canaisProntos(() => new Promise<BetaMessage>((ok) => (soltar = ok)));
    const pedido = canais.pedirDicas(contextoIa());
    await Promise.resolve();
    canais.encerrar();
    soltar(mensagem());
    expect(await pedido).toEqual({ ok: false, erro: ERROS_IA.cancelado, cancelado: true });
  });

  it('um pedido por vez: o segundo, no meio do primeiro, é recusado', async () => {
    const { canais, chamadas } = canaisProntos((c) => esperarCancelar(c));
    const primeiro = canais.pedirDicas(contextoIa());
    await Promise.resolve();
    expect(await canais.pedirDicas(contextoIa())).toEqual({ ok: false, erro: ERROS_IA.ocupado });
    expect(await canais.testarChave()).toEqual({ ok: false, erro: ERROS_IA.ocupado });
    expect(chamadas).toHaveLength(1);
    canais.cancelar();
    await primeiro;
  });

  it('cancelar sem pedido não faz nada', () => {
    const { canais } = canaisProntos(() => mensagem());
    expect(() => canais.cancelar()).not.toThrow();
    expect(() => canais.encerrar()).not.toThrow();
  });
});

describe('registrarCanaisIa: cada canal confere o remetente antes', () => {
  type Ouvinte = (evento: { ok: boolean }, ...args: unknown[]) => unknown;

  function ipcFalso() {
    const ouvintes = new Map<string, Ouvinte>();
    return { ipc: { handle: (canal: string, ouvinte: Ouvinte) => void ouvintes.set(canal, ouvinte) }, ouvintes };
  }

  it('registra os 6 canais, todos com o nome conferido, e recusa remetente sem permissão', async () => {
    const { canais, chamadas } = canaisProntos(() => mensagem());
    const { ipc, ouvintes } = ipcFalso();
    const conferidos: string[] = [];
    registrarCanaisIa(ipc, (evento: { ok: boolean }, canal) => {
      conferidos.push(canal);
      if (!evento.ok) throw new Error('Pedido recusado.');
    }, canais);
    const nomes = [CANAIS.iaStatus, CANAIS.iaSalvarChave, CANAIS.iaRemoverChave, CANAIS.iaTestarChave, CANAIS.iaPedirDicas, CANAIS.iaCancelar];
    expect([...ouvintes.keys()].sort()).toEqual([...nomes].sort());
    for (const n of nomes) expect(n.startsWith('benchmaxxing:ia:')).toBe(true);

    // Remetente recusado: nada roda (nem a API, nem o salvar).
    for (const n of nomes) expect(() => ouvintes.get(n)?.({ ok: false }, CHAVE)).toThrow('Pedido recusado.');
    expect(chamadas).toHaveLength(0);
    expect(conferidos).toEqual(['ia:status', 'ia:salvarChave', 'ia:removerChave', 'ia:testarChave', 'ia:pedirDicas', 'ia:cancelar']);

    // Remetente aceito.
    const status = ouvintes.get(CANAIS.iaStatus)?.({ ok: true });
    expect(status).toEqual({ chaveSalva: true, final: 'wxyz' });
    expect(await ouvintes.get(CANAIS.iaPedirDicas)?.({ ok: true }, contextoIa())).toMatchObject({ ok: true });
    expect(ouvintes.get(CANAIS.iaSalvarChave)?.({ ok: true }, 123)).toEqual({ ok: false, erro: ERROS_IA.chaveMalFormada });
    ouvintes.get(CANAIS.iaRemoverChave)?.({ ok: true });
    expect(ouvintes.get(CANAIS.iaStatus)?.({ ok: true })).toEqual({ chaveSalva: false, final: null });
  });
});
