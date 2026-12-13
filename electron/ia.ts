/**
 * v0.14.0: as dicas com IA no processo principal (só no app de desktop, com a chave da pessoa). A chave
 * fica cifrada pelo `safeStorage` do Electron num arquivo da pasta do app e nunca volta pra tela (o status
 * diz só se há chave e os 4 últimos caracteres) nem vai pro log. Cada pedido cria um cliente novo do SDK
 * oficial com a chave lida na hora; um pedido por vez, cancelável. O contexto que vem da tela é conferido
 * de novo aqui (`conferirContextoIa`: forma e teto de tamanho) e a resposta passa pelo `validarRespostaIa`.
 * Sem `import` de 'electron': o main passa o `safeStorage` e o `ipcMain`; os testes, falsos (cofre, cliente
 * e IPC), sem rede.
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
import fs from 'node:fs';
import path from 'node:path';
import {
  conferirContextoIa,
  ERRO_FORMATO_IA,
  ESQUEMA_DICAS,
  LIMITES_IA,
  mensagemDoContexto,
  MODELO_DICAS,
  SISTEMA_DICAS,
  validarRespostaIa,
  type CandidatoUpgrade,
  type ContextoIa,
} from '../src/domain/ia';
import type { FimDicasIa, FimTesteChaveIa, StatusIa } from '../src/platform/plataforma';
import { CANAIS } from './canais';
import type { Registrar } from './log';

/** v0.14.0: o nome do arquivo da chave cifrada, dentro da pasta `ia` do userData. */
export const ARQUIVO_CHAVE = 'chave.bin';

/** v0.14.0: o endereço fixo da API (o `ANTHROPIC_BASE_URL` do ambiente não muda pra onde a chave vai). */
export const URL_API = 'https://api.anthropic.com';

/**
 * v0.14.0: o beta do fallback do servidor. O `fallbacks: 'default'` (a forma escalar) só vale com este
 * header; o SDK 1.20.0 tipa os dois no `client.beta.messages.create` (`BetaFallbacksParam`).
 */
export const BETA_FALLBACK = 'server-side-fallback-2026-07-01';

/**
 * v0.14.0: o teto de saída das dicas. O pensamento (sempre ligado no claude-opus-5-5) conta aqui também;
 * a resposta em si fica em ~2 mil tokens. Abaixo de ~21 mil, o SDK aceita o pedido sem streaming.
 */
export const MAX_TOKENS_DICAS = 16000;

/** v0.14.0: o pedido do "Testar chave": o menor que a API aceita e cobra quase nada. */
export const MAX_TOKENS_TESTE = 16;

/**
 * v0.14.0: quanto o pedido espera a resposta: o padrão do próprio SDK pra pedido sem streaming (10 min).
 * Com 16 mil tokens de saída e o pensamento adaptativo, uma resposta longa pode passar de 4 min.
 */
export const TEMPO_LIMITE_IA_MS = 600_000;

/**
 * v0.14.0: uma nova tentativa no máximo, só no "Testar chave" (o SDK repete 429, 5xx, queda de conexão
 * e também o tempo limite). O pedido das dicas nunca repete: repetir depois do tempo limite cobraria de
 * novo e faria a pessoa esperar o dobro (`tentativasDoPedido`).
 */
export const TENTATIVAS_IA = 1;

/** v0.14.0: quantas novas tentativas o SDK faz neste pedido: o teste (barato) repete uma vez; as dicas, nenhuma. */
export function tentativasDoPedido(params: Pick<MessageCreateParamsNonStreaming, 'max_tokens'>): number {
  return params.max_tokens > MAX_TOKENS_TESTE ? 0 : TENTATIVAS_IA;
}

/** Chave da API: só caracteres visíveis, sem espaço (as da Anthropic começam com `sk-ant-`). */
const FORMA_CHAVE = /^[\x21-\x7E]{20,300}$/;

/** v0.14.0: as frases de cada fim que não deu certo (a tela mostra como texto). */
export const ERROS_IA = {
  semCifra:
    'Este PC não ofereceu um jeito de guardar a chave cifrada (safeStorage do sistema), então o app não salva a chave.',
  chaveMalFormada: 'Isso não parece uma chave da API da Anthropic. Cole a chave inteira (ela começa com sk-ant-).',
  naoSalvou: 'Não deu pra salvar a chave. Tente de novo.',
  naoRemoveu: 'Não deu pra remover a chave. Tente de novo.',
  semChave: 'Nenhuma chave salva. Cole a chave da API da Anthropic nas Configurações.',
  ocupado: 'Já tem um pedido pra IA em andamento. Espere ele terminar.',
  contexto: 'Os dados desta rodada não passaram na conferência do app. Tente de novo.',
  chaveInvalida: 'A Anthropic recusou a chave (inválida ou revogada). Confira a chave e salve de novo.',
  semPermissao: 'Esta chave não tem permissão pra usar o modelo. Confira a chave no console da Anthropic.',
  semCredito:
    'A conta da Anthropic está sem crédito ou chegou no limite de uso. Confira o saldo no console da Anthropic ou tente daqui a pouco.',
  semInternet: 'Sem conexão com a Anthropic. Confira a internet e tente de novo.',
  demorou: 'A IA demorou demais pra responder. Tente de novo.',
  pedidoInvalido: 'A Anthropic recusou o pedido (formato inválido). Se repetir, atualize o app.',
  instavel: 'O serviço da Anthropic está instável agora. Tente daqui a pouco.',
  recusa: 'A IA se recusou a responder a este pedido. Tente pedir de novo; os avisos do app continuam valendo.',
  formato: ERRO_FORMATO_IA,
  cancelado: 'Pedido cancelado.',
  desconhecido: 'Não deu pra falar com a IA agora. Tente de novo.',
} as const;

/** v0.14.0: o pedaço do `safeStorage` do Electron que a chave usa (o main passa o de verdade). */
export interface CofreChave {
  isEncryptionAvailable(): boolean;
  encryptString(texto: string): Buffer;
  decryptString(cifrado: Buffer): string;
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

/** v0.14.0: o que deu errado num pedido: um rótulo curto pro log (nunca a mensagem crua) e a frase da tela. */
export interface FalhaIa {
  tipo: string;
  frase: string;
}

/**
 * v0.14.0: traduz o erro do SDK pela classe tipada (nunca pelo texto da mensagem). Do mais específico pro
 * menos: o cancelado e o tempo esgotado são subclasses de erro de API e de conexão; `billing_error` (o
 * `type` tipado do corpo) é falta de crédito, qualquer que seja o status.
 */
export function falhaDaIa(erro: unknown): FalhaIa {
  if (erro instanceof APIUserAbortError) return { tipo: 'cancelado', frase: ERROS_IA.cancelado };
  if (erro instanceof APIConnectionTimeoutError) return { tipo: 'tempo', frase: ERROS_IA.demorou };
  if (erro instanceof APIConnectionError) return { tipo: 'conexao', frase: ERROS_IA.semInternet };
  if (erro instanceof AuthenticationError) return { tipo: '401', frase: ERROS_IA.chaveInvalida };
  if (erro instanceof PaymentRequiredError) return { tipo: '402', frase: ERROS_IA.semCredito };
  if (erro instanceof RateLimitError) return { tipo: '429', frase: ERROS_IA.semCredito };
  if (erro instanceof APIError && erro.type === 'billing_error') return { tipo: `credito-${erro.status ?? '?'}`, frase: ERROS_IA.semCredito };
  if (erro instanceof PermissionDeniedError) return { tipo: '403', frase: ERROS_IA.semPermissao };
  if (erro instanceof BadRequestError) return { tipo: '400', frase: ERROS_IA.pedidoInvalido };
  if (erro instanceof InternalServerError) return { tipo: `${erro.status}`, frase: ERROS_IA.instavel };
  if (erro instanceof APIError) return { tipo: `api-${erro.status ?? '?'}`, frase: ERROS_IA.desconhecido };
  return { tipo: 'outro', frase: ERROS_IA.desconhecido };
}

/** O nome do modelo que respondeu (o de reserva, se o fallback rodou); o das dicas se vier estranho. */
function modeloDaMensagem(m: BetaMessage): string {
  const modelo: unknown = m.model;
  return typeof modelo === 'string' && modelo.trim() !== '' && modelo.length <= LIMITES_IA.modelo ? modelo.trim() : MODELO_DICAS;
}

/**
 * v0.14.0: o fim das dicas a partir da mensagem da API. A recusa (`stop_reason: 'refusal'`, de toda a
 * cadeia de fallback) vem antes de ler o conteúdo; resposta cortada (`max_tokens`) é fora do formato; o
 * texto é o dos blocos `text` (o pensamento e o bloco `fallback` ficam de fora), conferido pelo
 * `validarRespostaIa` com os candidatos enviados.
 */
export function fimDasDicas(m: BetaMessage, candidatos: readonly CandidatoUpgrade[]): { fim: FimDicasIa; tipo: string } {
  if (m.stop_reason === 'refusal') return { fim: { ok: false, erro: ERROS_IA.recusa }, tipo: 'recusa' };
  if (m.stop_reason === 'max_tokens') return { fim: { ok: false, erro: ERROS_IA.formato }, tipo: 'cortada' };
  const conteudo: unknown = m.content;
  const blocos = Array.isArray(conteudo) ? (conteudo as BetaMessage['content']) : [];
  const texto = blocos.map((b) => (b.type === 'text' ? b.text : '')).join('');
  const validada = validarRespostaIa(texto, candidatos);
  if (!validada.ok) return { fim: { ok: false, erro: validada.erro }, tipo: 'formato' };
  return { fim: { ok: true, resposta: validada.resposta, modelo: modeloDaMensagem(m) }, tipo: 'ok' };
}

/** v0.14.0: o fim do `ia:salvarChave` que vai pra tela (a plataforma lança a frase quando não deu). */
export type FimSalvarChaveIa = { ok: true; status: StatusIa } | { ok: false; erro: string };

export interface OpcoesCanaisIa {
  /** A pasta da chave (`userData/ia`). */
  pasta: string;
  cofre: CofreChave;
  /** O cliente da API; padrão, o de verdade (`clienteAnthropic`). */
  criarCliente?: FabricaClienteIa;
  registrar?: Registrar;
}

/** v0.14.0: o que os canais da IA fazem (o main registra; os testes chamam direto). */
export interface CanaisIa {
  status(): StatusIa;
  salvarChave(dado: unknown): FimSalvarChaveIa;
  removerChave(): void;
  testarChave(): Promise<FimTesteChaveIa>;
  pedirDicas(dado: unknown): Promise<FimDicasIa>;
  /** Cancela o pedido em andamento (o fim dele sai como cancelado). */
  cancelar(): void;
  /** O app fechando: cancela o pedido em andamento. */
  encerrar(): void;
}

function ehErroDeArquivoInexistente(erro: unknown): boolean {
  return (erro as { code?: unknown } | null)?.code === 'ENOENT';
}

/** v0.14.0: cria os canais da IA. A chave só é lida (decifrada) na hora de cada pedido e do status. */
export function criarCanaisIa(opcoes: OpcoesCanaisIa): CanaisIa {
  const { pasta, cofre } = opcoes;
  const criarCliente = opcoes.criarCliente ?? clienteAnthropic;
  const registrar: Registrar = opcoes.registrar ?? (() => {});
  const arquivo = path.join(pasta, ARQUIVO_CHAVE);
  /** O pedido em andamento (um por vez, teste ou dicas). */
  let emAndamento: AbortController | null = null;

  /** A chave salva, decifrada; null sem chave ou quando o arquivo não abre (de outro usuário, estragado). */
  function lerChave(): string | null {
    let cifrado: Buffer;
    try {
      cifrado = fs.readFileSync(arquivo);
    } catch (erro) {
      if (!ehErroDeArquivoInexistente(erro)) registrar('ia: não deu pra ler o arquivo da chave', erro);
      return null;
    }
    try {
      if (!cofre.isEncryptionAvailable()) {
        registrar('ia: a chave está salva, mas a cifra do sistema não está disponível');
        return null;
      }
      const chave = cofre.decryptString(cifrado);
      if (FORMA_CHAVE.test(chave)) return chave;
      registrar('ia: a chave salva não tem a forma de uma chave');
    } catch {
      // Sem o erro no log: o da decifragem não ajuda e não precisa ir pra lá.
      registrar('ia: a chave salva não abriu (cifrada por outro usuário do Windows ou arquivo estragado)');
    }
    return null;
  }

  function status(): StatusIa {
    const chave = lerChave();
    return chave ? { chaveSalva: true, final: chave.slice(-4) } : { chaveSalva: false, final: null };
  }

  /**
   * Um pedido por vez: lê a chave, cria o cliente e espera. Cancelado (pelo `cancelar` ou pelo app
   * fechando) sai como cancelado, mesmo que o SDK devolva outro erro no meio.
   */
  async function comPedido<T>(
    rotulo: string,
    executar: (enviar: EnviarPedidoIa, signal: AbortSignal) => Promise<{ fim: T; tipo: string }>,
    falhou: (frase: string, cancelado: boolean) => T,
  ): Promise<T> {
    if (emAndamento) return falhou(ERROS_IA.ocupado, false);
    const chave = lerChave();
    if (!chave) return falhou(ERROS_IA.semChave, false);
    const controle = new AbortController();
    emAndamento = controle;
    try {
      const { fim, tipo } = await executar(criarCliente(chave), controle.signal);
      if (controle.signal.aborted) {
        registrar(`ia: ${rotulo} cancelado`);
        return falhou(ERROS_IA.cancelado, true);
      }
      registrar(`ia: ${rotulo} terminou (${tipo})`);
      return fim;
    } catch (erro) {
      if (controle.signal.aborted) {
        registrar(`ia: ${rotulo} cancelado`);
        return falhou(ERROS_IA.cancelado, true);
      }
      // Só o rótulo da falha vai pro log, nunca a mensagem do erro (ela pode trazer trechos do pedido).
      const falha = falhaDaIa(erro);
      registrar(`ia: ${rotulo} falhou (${falha.tipo})`);
      return falhou(falha.frase, falha.tipo === 'cancelado');
    } finally {
      if (emAndamento === controle) emAndamento = null;
    }
  }

  return {
    status,

    salvarChave(dado) {
      const chave = typeof dado === 'string' ? dado.trim() : '';
      if (!FORMA_CHAVE.test(chave)) return { ok: false, erro: ERROS_IA.chaveMalFormada };
      let disponivel: boolean;
      try {
        disponivel = cofre.isEncryptionAvailable();
      } catch {
        disponivel = false;
      }
      if (!disponivel) {
        registrar('ia: chave não salva (safeStorage indisponível)');
        return { ok: false, erro: ERROS_IA.semCifra };
      }
      const temporario = `${arquivo}.tmp`;
      try {
        const cifrado = cofre.encryptString(chave);
        fs.mkdirSync(pasta, { recursive: true });
        fs.writeFileSync(temporario, cifrado, { mode: 0o600 });
        fs.renameSync(temporario, arquivo);
      } catch (erro) {
        // O erro do fs (com o caminho, que o log troca por ~) não traz a chave: ela só existe cifrada no disco.
        registrar('ia: chave não salva', erro);
        try {
          fs.rmSync(temporario, { force: true });
        } catch {
          // Não havia temporário.
        }
        return { ok: false, erro: ERROS_IA.naoSalvou };
      }
      registrar('ia: chave salva');
      return { ok: true, status: { chaveSalva: true, final: chave.slice(-4) } };
    },

    removerChave() {
      try {
        fs.rmSync(arquivo, { force: true });
      } catch (erro) {
        registrar('ia: chave não removida', erro);
        // Sem `cause` de propósito: o erro cru (com caminho do disco) não atravessa o IPC; ele fica no log.
        // eslint-disable-next-line preserve-caught-error
        throw new Error(ERROS_IA.naoRemoveu);
      }
      registrar('ia: chave removida');
    },

    testarChave() {
      return comPedido<FimTesteChaveIa>(
        'teste da chave',
        async (enviar, signal) => {
          await enviar(pedidoDoTeste(), { signal });
          // Qualquer resposta (até a recusa de um "ok") quer dizer que a chave e a conta funcionam.
          return { fim: { ok: true }, tipo: 'ok' };
        },
        (frase) => ({ ok: false, erro: frase }),
      );
    },

    async pedirDicas(dado) {
      const contexto = conferirContextoIa(dado);
      if (!contexto) {
        registrar('ia: dicas recusadas (contexto inválido ou grande demais)');
        return { ok: false, erro: ERROS_IA.contexto };
      }
      return comPedido<FimDicasIa>(
        'dicas',
        async (enviar, signal) => fimDasDicas(await enviar(pedidoDasDicas(contexto), { signal }), contexto.candidatos),
        (frase, cancelado) => (cancelado ? { ok: false, erro: frase, cancelado: true } : { ok: false, erro: frase }),
      );
    },

    cancelar() {
      emAndamento?.abort();
    },

    encerrar() {
      emAndamento?.abort();
    },
  };
}

/** O pedaço do `ipcMain` que os canais usam (o main passa o de verdade; os testes, um falso). */
export interface IpcDosCanaisIa<E> {
  handle(canal: string, ouvinte: (evento: E, ...args: unknown[]) => unknown): void;
}

/**
 * v0.14.0: registra os 6 canais da IA, cada um com a `conferirRemetente` do main antes de tudo. Só vão
 * pra tela o status (sem a chave), os fins conferidos e as frases; nunca a chave.
 */
export function registrarCanaisIa<E>(
  ipc: IpcDosCanaisIa<E>,
  conferirRemetente: (evento: E, canal: string) => void,
  canais: CanaisIa,
): void {
  ipc.handle(CANAIS.iaStatus, (evento) => {
    conferirRemetente(evento, 'ia:status');
    return canais.status();
  });
  ipc.handle(CANAIS.iaSalvarChave, (evento, chave) => {
    conferirRemetente(evento, 'ia:salvarChave');
    return canais.salvarChave(chave);
  });
  ipc.handle(CANAIS.iaRemoverChave, (evento) => {
    conferirRemetente(evento, 'ia:removerChave');
    canais.removerChave();
  });
  ipc.handle(CANAIS.iaTestarChave, (evento) => {
    conferirRemetente(evento, 'ia:testarChave');
    return canais.testarChave();
  });
  ipc.handle(CANAIS.iaPedirDicas, (evento, contexto) => {
    conferirRemetente(evento, 'ia:pedirDicas');
    return canais.pedirDicas(contexto);
  });
  ipc.handle(CANAIS.iaCancelar, (evento) => {
    conferirRemetente(evento, 'ia:cancelar');
    canais.cancelar();
  });
}
