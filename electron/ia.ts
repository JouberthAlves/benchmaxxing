/**
 * v0.14.0: as dicas com IA no processo principal (só no app de desktop, com a chave da pessoa). A chave
 * fica cifrada pelo `safeStorage` do Electron num arquivo da pasta do app e nunca volta pra tela (o status
 * diz só se há chave e os 4 últimos caracteres) nem vai pro log. Cada pedido cria um cliente novo do SDK
 * oficial com a chave lida na hora; um pedido por vez, cancelável. O contexto que vem da tela é conferido
 * de novo aqui (`conferirContextoIa`: forma e teto de tamanho) e a resposta passa pelo `validarRespostaIa`.
 * Sem `import` de 'electron': o main passa o `safeStorage` e o `ipcMain`; os testes, falsos (cofre, cliente
 * e IPC), sem rede.
 *
 * v0.15.0: três provedores (Anthropic, OpenAI e Google Gemini), cada um com a sua chave num arquivo
 * cifrado (`chave-<provedor>.bin`; o `chave.bin` da 0.14.0 vira o da Anthropic) e o seu adaptador
 * (iaAnthropic.ts, iaOpenai.ts, iaGoogle.ts). O resto é um só: a conferência do contexto, um pedido por
 * vez entre todos, o cancelamento, o log só com rótulos e as frases.
 *
 * v1.0.0: a chave passa pelas chamadas assíncronas do `safeStorage` (`isAsyncEncryptionAvailable`,
 * `encryptStringAsync`, `decryptStringAsync`); as síncronas estão obsoletas no Electron. O que a 0.14/0.15
 * cifrou com o `encryptString` abre no `decryptStringAsync` (a documentação do Electron garante), então
 * não há caminho de leitura antigo; quando a decifragem diz `shouldReEncrypt`, a chave é cifrada de novo
 * e regravada (`recifrarSePreciso`).
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  chaveComPrefixoDoProvedor,
  conferirContextoIa,
  ehProvedorIa,
  IDS_PROVEDORES_IA,
  PROVEDORES_IA,
  type ProvedorIa,
} from '../src/domain/ia';
import type { FimDicasIa, FimTesteChaveIa, StatusIa, StatusIaPorProvedor } from '../src/platform/plataforma';
import { CANAIS } from './canais';
import { adaptadorAnthropic, type FabricaClienteIa } from './iaAnthropic';
import { ERROS_POR_PROVEDOR, type AdaptadorIa } from './iaComum';
import { adaptadorGoogle, type FabricaClienteGoogle } from './iaGoogle';
import { adaptadorOpenai, type FabricaClienteOpenai } from './iaOpenai';
import type { Registrar } from './log';

// v0.14.0: o pedido da Anthropic ficou em iaAnthropic.ts; segue exportado daqui pra quem já importava.
export {
  BETA_FALLBACK,
  clienteAnthropic,
  falhaDaIa,
  fimDasDicas,
  MAX_TOKENS_TESTE,
  pedidoDasDicas,
  pedidoDoTeste,
  tentativasDoPedido,
  URL_API,
  type EnviarPedidoIa,
  type FabricaClienteIa,
} from './iaAnthropic';
export { MAX_TOKENS_DICAS, TEMPO_LIMITE_IA_MS, TENTATIVAS_IA, type FalhaIa } from './iaComum';

/**
 * v1.0.0: a pasta das chaves da IA, dentro do `userData`. Congelada (formatos.test.ts): trocar o nome
 * perde as chaves salvas na 1.0.
 */
export const PASTA_IA = 'ia';

/** v0.14.0: o nome do arquivo da chave cifrada da 0.14.0 (só da Anthropic). v0.15.0: migra pro `arquivoDaChave`. */
export const ARQUIVO_CHAVE = 'chave.bin';

/** v0.15.0: o nome do arquivo da chave cifrada de cada provedor, dentro da pasta `ia` do userData. */
export function arquivoDaChave(provedor: ProvedorIa): string {
  return `chave-${provedor}.bin`;
}

/** Chave da API: só caracteres visíveis, sem espaço (o prefixo de cada provedor é conferido à parte). */
const FORMA_CHAVE = /^[\x21-\x7E]{20,300}$/;

/**
 * v0.14.0: as frases de cada fim que não deu certo (a tela mostra como texto). v0.15.0: as da Anthropic,
 * iguais às da 0.14.0; as de cada provedor ficam em `ERROS_POR_PROVEDOR`.
 */
export const ERROS_IA = ERROS_POR_PROVEDOR.anthropic;
export { ERROS_POR_PROVEDOR } from './iaComum';

/**
 * v0.14.0: o pedaço do `safeStorage` do Electron que a chave usa (o main passa o de verdade). v1.0.0: só
 * as chamadas assíncronas (as síncronas estão obsoletas); o `decryptStringAsync` abre também o que o
 * `encryptString` síncrono cifrou.
 */
export interface CofreChave {
  isAsyncEncryptionAvailable(): Promise<boolean>;
  encryptStringAsync(texto: string): Promise<Buffer>;
  /** `shouldReEncrypt`: a chave do sistema mudou (ou há uma melhor) e o dado deve ser cifrado de novo. */
  decryptStringAsync(cifrado: Buffer): Promise<{ shouldReEncrypt: boolean; result: string }>;
}

/** v0.14.0: o fim do `ia:salvarChave` que vai pra tela (a plataforma lança a frase quando não deu). */
export type FimSalvarChaveIa = { ok: true; status: StatusIaPorProvedor } | { ok: false; erro: string };

export interface OpcoesCanaisIa {
  /** A pasta das chaves (`userData/ia`). */
  pasta: string;
  cofre: CofreChave;
  /** O cliente da API da Anthropic; padrão, o de verdade (`clienteAnthropic`). */
  criarCliente?: FabricaClienteIa;
  /** v0.15.0: o cliente da OpenAI; padrão, o de verdade (`clienteOpenai`). */
  criarClienteOpenai?: FabricaClienteOpenai;
  /** v0.15.0: o cliente do Gemini; padrão, o de verdade (`clienteGoogle`). */
  criarClienteGoogle?: FabricaClienteGoogle;
  /** v0.15.0: troca um adaptador inteiro (os testes do Gemini encurtam o tempo limite). */
  adaptadores?: Partial<Record<ProvedorIa, AdaptadorIa>>;
  registrar?: Registrar;
}

/** v0.14.0: o que os canais da IA fazem (o main registra; os testes chamam direto). v0.15.0: por provedor. */
export interface CanaisIa {
  /** A chave de cada provedor (sem a chave: só se há e os 4 últimos caracteres). */
  status(): Promise<StatusIaPorProvedor>;
  salvarChave(provedor: ProvedorIa, dado: unknown): Promise<FimSalvarChaveIa>;
  removerChave(provedor: ProvedorIa): void;
  testarChave(provedor: ProvedorIa): Promise<FimTesteChaveIa>;
  pedirDicas(provedor: ProvedorIa, dado: unknown): Promise<FimDicasIa>;
  /** Cancela o pedido em andamento, de qualquer provedor (o fim dele sai como cancelado). */
  cancelar(): void;
  /** O app fechando: cancela o pedido em andamento. */
  encerrar(): void;
}

function ehErroDeArquivoInexistente(erro: unknown): boolean {
  return (erro as { code?: unknown } | null)?.code === 'ENOENT';
}

/** v1.0.0: erro do fs (tem `code` em texto, como ENOENT ou EPERM): esse pode ir pro log; o da cifra, não. */
function ehErroDoDisco(erro: unknown): boolean {
  return typeof (erro as { code?: unknown } | null)?.code === 'string';
}

/** v1.0.0: a cifra do sistema está disponível? Erro na pergunta conta como não. */
async function cifraDisponivel(cofre: CofreChave): Promise<boolean> {
  try {
    return await cofre.isAsyncEncryptionAvailable();
  } catch {
    return false;
  }
}

/** v1.0.0: grava o cifrado pelo temporário (o arquivo da chave nunca fica pela metade). Síncrono de propósito. */
function gravarCifrado(pasta: string, arquivo: string, cifrado: Buffer): void {
  const temporario = `${arquivo}.tmp`;
  try {
    fs.mkdirSync(pasta, { recursive: true });
    fs.writeFileSync(temporario, cifrado, { mode: 0o600 });
    fs.renameSync(temporario, arquivo);
  } catch (erro) {
    try {
      fs.rmSync(temporario, { force: true });
    } catch {
      // Não havia temporário.
    }
    throw erro;
  }
}

/** v0.15.0: o status de uma chave que não está salva. */
const SEM_CHAVE: StatusIa = { chaveSalva: false, final: null };

/**
 * v0.15.0: leva a chave da 0.14.0 (`chave.bin`, que era só da Anthropic) pro arquivo da Anthropic,
 * quando ele ainda não existe. Se não der (arquivo preso), a leitura da Anthropic usa o antigo.
 */
function migrarChaveAntiga(pasta: string, registrar: Registrar): void {
  const antigo = path.join(pasta, ARQUIVO_CHAVE);
  const novo = path.join(pasta, arquivoDaChave('anthropic'));
  try {
    if (!fs.existsSync(antigo)) return;
    if (fs.existsSync(novo)) {
      // Já há chave nova da Anthropic: a antiga sobrou de uma migração que não apagou; sai.
      fs.rmSync(antigo, { force: true });
      registrar('ia: chave antiga descartada (já havia a da Anthropic)');
      return;
    }
    fs.renameSync(antigo, novo);
    registrar('ia: chave da 0.14.0 migrada pra Anthropic');
  } catch (erro) {
    registrar('ia: não deu pra migrar a chave da 0.14.0', erro);
  }
}

/** v0.14.0: cria os canais da IA. A chave só é lida (decifrada) na hora de cada pedido e do status. */
export function criarCanaisIa(opcoes: OpcoesCanaisIa): CanaisIa {
  const { pasta, cofre } = opcoes;
  const registrar: Registrar = opcoes.registrar ?? (() => {});
  const adaptadores: Record<ProvedorIa, AdaptadorIa> = {
    anthropic: opcoes.adaptadores?.anthropic ?? adaptadorAnthropic(opcoes.criarCliente),
    openai: opcoes.adaptadores?.openai ?? adaptadorOpenai(opcoes.criarClienteOpenai),
    google: opcoes.adaptadores?.google ?? adaptadorGoogle(opcoes.criarClienteGoogle),
  };
  /** O pedido em andamento (um por vez entre todos os provedores, teste ou dicas). */
  let emAndamento: AbortController | null = null;

  migrarChaveAntiga(pasta, registrar);

  /** Os arquivos onde a chave do provedor pode estar, na ordem (o antigo só pra Anthropic, se a migração falhou). */
  function arquivosDe(provedor: ProvedorIa): string[] {
    const novo = path.join(pasta, arquivoDaChave(provedor));
    return provedor === 'anthropic' ? [novo, path.join(pasta, ARQUIVO_CHAVE)] : [novo];
  }

  /**
   * v1.0.0: o `decryptStringAsync` pediu pra cifrar de novo (a chave do sistema mudou): cifra com o
   * `encryptStringAsync` e regrava no mesmo arquivo. Só grava se o arquivo ainda é o que foi lido: um
   * salvar ou remover que aconteceu no meio (durante o `await`) vale, e a chave velha não volta. Se não
   * der, a chave segue valendo como estava (abre do mesmo jeito) e fica só o rótulo no log.
   */
  async function recifrarSePreciso(provedor: ProvedorIa, arquivo: string, lido: Buffer, chave: string): Promise<void> {
    try {
      const cifrado = await cofre.encryptStringAsync(chave);
      // Daqui até o rename tudo é síncrono: nada de outro canal entra entre a conferência e a gravação.
      let atual: Buffer;
      try {
        atual = fs.readFileSync(arquivo);
      } catch {
        return;
      }
      if (!atual.equals(lido)) return;
      gravarCifrado(pasta, arquivo, cifrado);
      registrar(`ia: chave cifrada de novo (${provedor})`);
    } catch (erro) {
      // O erro do fs (caminho com ~) não traz a chave; o da cifra não ajuda e fica de fora.
      registrar(`ia: não deu pra cifrar a chave de novo (${provedor})`, ehErroDoDisco(erro) ? erro : undefined);
    }
  }

  /** A chave salva do provedor, decifrada; null sem chave ou quando o arquivo não abre (de outro usuário, estragado). */
  async function lerChave(provedor: ProvedorIa): Promise<string | null> {
    let lido: { arquivo: string; cifrado: Buffer } | null = null;
    for (const arquivo of arquivosDe(provedor)) {
      try {
        lido = { arquivo, cifrado: fs.readFileSync(arquivo) };
        break;
      } catch (erro) {
        if (!ehErroDeArquivoInexistente(erro)) {
          registrar(`ia: não deu pra ler o arquivo da chave (${provedor})`, erro);
          return null;
        }
      }
    }
    if (!lido) return null;
    if (!(await cifraDisponivel(cofre))) {
      registrar(`ia: a chave (${provedor}) está salva, mas a cifra do sistema não está disponível`);
      return null;
    }
    let aberto: { shouldReEncrypt: boolean; result: string };
    try {
      aberto = await cofre.decryptStringAsync(lido.cifrado);
    } catch {
      // Sem o erro no log: o da decifragem não ajuda e não precisa ir pra lá.
      registrar(`ia: a chave salva (${provedor}) não abriu (cifrada por outro usuário do Windows ou arquivo estragado)`);
      return null;
    }
    const chave = typeof aberto?.result === 'string' ? aberto.result : '';
    if (!FORMA_CHAVE.test(chave)) {
      registrar(`ia: a chave salva (${provedor}) não tem a forma de uma chave`);
      return null;
    }
    if (aberto.shouldReEncrypt === true) await recifrarSePreciso(provedor, lido.arquivo, lido.cifrado, chave);
    return chave;
  }

  async function statusDe(provedor: ProvedorIa): Promise<StatusIa> {
    const chave = await lerChave(provedor);
    return chave ? { chaveSalva: true, final: chave.slice(-4) } : SEM_CHAVE;
  }

  async function status(): Promise<StatusIaPorProvedor> {
    const lista = await Promise.all(IDS_PROVEDORES_IA.map(async (p) => [p, await statusDe(p)] as const));
    return Object.fromEntries(lista) as StatusIaPorProvedor;
  }

  /**
   * Um pedido por vez (entre todos os provedores): lê a chave do provedor e espera o adaptador. Cancelado
   * (pelo `cancelar` ou pelo app fechando) sai como cancelado, mesmo que o SDK devolva outro erro no meio.
   */
  async function comPedido<T>(
    provedor: ProvedorIa,
    rotulo: string,
    executar: (adaptador: AdaptadorIa, chave: string, signal: AbortSignal) => Promise<{ fim: T; tipo: string }>,
    falhou: (frase: string, cancelado: boolean) => T,
  ): Promise<T> {
    const erros = ERROS_POR_PROVEDOR[provedor];
    if (emAndamento) return falhou(erros.ocupado, false);
    // v1.0.0: a vez é tomada antes de ler a chave (agora assíncrono): outro pedido no meio já sai ocupado.
    const controle = new AbortController();
    emAndamento = controle;
    const adaptador = adaptadores[provedor];
    try {
      const chave = await lerChave(provedor);
      if (!chave) return falhou(erros.semChave, false);
      if (controle.signal.aborted) {
        registrar(`ia: ${rotulo} (${provedor}) cancelado`);
        return falhou(erros.cancelado, true);
      }
      const { fim, tipo } = await executar(adaptador, chave, controle.signal);
      if (controle.signal.aborted) {
        registrar(`ia: ${rotulo} (${provedor}) cancelado`);
        return falhou(erros.cancelado, true);
      }
      registrar(`ia: ${rotulo} (${provedor}) terminou (${tipo})`);
      return fim;
    } catch (erro) {
      if (controle.signal.aborted) {
        registrar(`ia: ${rotulo} (${provedor}) cancelado`);
        return falhou(erros.cancelado, true);
      }
      // Só o rótulo da falha vai pro log, nunca a mensagem do erro (ela pode trazer trechos do pedido).
      const falha = adaptador.falha(erro);
      registrar(`ia: ${rotulo} (${provedor}) falhou (${falha.tipo})`);
      return falhou(falha.frase, falha.tipo === 'cancelado');
    } finally {
      if (emAndamento === controle) emAndamento = null;
    }
  }

  return {
    status,

    async salvarChave(provedor, dado) {
      if (!ehProvedorIa(provedor)) return { ok: false, erro: ERROS_IA.provedor };
      const erros = ERROS_POR_PROVEDOR[provedor];
      const chave = typeof dado === 'string' ? dado.trim() : '';
      if (!FORMA_CHAVE.test(chave)) return { ok: false, erro: erros.chaveMalFormada };
      if (!chaveComPrefixoDoProvedor(provedor, chave)) {
        const deOutro = PROVEDORES_IA[provedor].prefixosDeOutro.some((p) => chave.startsWith(p));
        return { ok: false, erro: deOutro ? erros.chaveDeOutro : erros.chaveMalFormada };
      }
      if (!(await cifraDisponivel(cofre))) {
        registrar(`ia: chave não salva (${provedor}, safeStorage indisponível)`);
        return { ok: false, erro: erros.semCifra };
      }
      const arquivo = path.join(pasta, arquivoDaChave(provedor));
      let cifrado: Buffer;
      try {
        cifrado = await cofre.encryptStringAsync(chave);
      } catch {
        // Sem o erro da cifra no log: não ajuda e não precisa ir pra lá.
        registrar(`ia: chave não salva (${provedor}, a cifra falhou)`);
        return { ok: false, erro: erros.naoSalvou };
      }
      try {
        gravarCifrado(pasta, arquivo, cifrado);
      } catch (erro) {
        // O erro do fs (com o caminho, que o log troca por ~) não traz a chave: ela só existe cifrada no disco.
        registrar(`ia: chave não salva (${provedor})`, erro);
        return { ok: false, erro: erros.naoSalvou };
      }
      if (provedor === 'anthropic') {
        // A da 0.14.0, se a migração não levou: a nova vale, a antiga sai.
        try {
          fs.rmSync(path.join(pasta, ARQUIVO_CHAVE), { force: true });
        } catch (erro) {
          registrar('ia: a chave antiga não saiu', erro);
        }
      }
      registrar(`ia: chave salva (${provedor})`);
      return { ok: true, status: { ...(await status()), [provedor]: { chaveSalva: true, final: chave.slice(-4) } } };
    },

    removerChave(provedor) {
      if (!ehProvedorIa(provedor)) throw new Error(ERROS_IA.provedor);
      try {
        for (const arquivo of arquivosDe(provedor)) fs.rmSync(arquivo, { force: true });
      } catch (erro) {
        registrar(`ia: chave não removida (${provedor})`, erro);
        // Sem `cause` de propósito: o erro cru (com caminho do disco) não atravessa o IPC; ele fica no log.
        // eslint-disable-next-line preserve-caught-error
        throw new Error(ERROS_POR_PROVEDOR[provedor].naoRemoveu);
      }
      registrar(`ia: chave removida (${provedor})`);
    },

    testarChave(provedor) {
      if (!ehProvedorIa(provedor)) return Promise.resolve({ ok: false, erro: ERROS_IA.provedor });
      return comPedido<FimTesteChaveIa>(
        provedor,
        'teste da chave',
        async (adaptador, chave, signal) => {
          await adaptador.testarChave(chave, signal);
          return { fim: { ok: true }, tipo: 'ok' };
        },
        (frase) => ({ ok: false, erro: frase }),
      );
    },

    async pedirDicas(provedor, dado) {
      if (!ehProvedorIa(provedor)) return { ok: false, erro: ERROS_IA.provedor };
      const contexto = conferirContextoIa(dado);
      if (!contexto) {
        registrar(`ia: dicas recusadas (${provedor}, contexto inválido ou grande demais)`);
        return { ok: false, erro: ERROS_POR_PROVEDOR[provedor].contexto };
      }
      return comPedido<FimDicasIa>(
        provedor,
        'dicas',
        (adaptador, chave, signal) => adaptador.pedirDicas(chave, contexto, signal),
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
 * pra tela o status (sem a chave), os fins conferidos e as frases; nunca a chave. v0.15.0: o provedor
 * vem sempre como o primeiro argumento (`ia:salvarChave` (provedor, chave), `ia:removerChave`
 * (provedor), `ia:testarChave` (provedor), `ia:pedirDicas` (provedor, contexto)) e é conferido aqui
 * (`ehProvedorIa`) antes de qualquer coisa; o status e o salvar devolvem o status de todos.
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
  ipc.handle(CANAIS.iaSalvarChave, (evento, provedor, chave) => {
    conferirRemetente(evento, 'ia:salvarChave');
    if (!ehProvedorIa(provedor)) return Promise.resolve({ ok: false, erro: ERROS_IA.provedor });
    return canais.salvarChave(provedor, chave);
  });
  ipc.handle(CANAIS.iaRemoverChave, (evento, provedor) => {
    conferirRemetente(evento, 'ia:removerChave');
    if (!ehProvedorIa(provedor)) throw new Error(ERROS_IA.provedor);
    canais.removerChave(provedor);
  });
  ipc.handle(CANAIS.iaTestarChave, (evento, provedor) => {
    conferirRemetente(evento, 'ia:testarChave');
    if (!ehProvedorIa(provedor)) return Promise.resolve({ ok: false, erro: ERROS_IA.provedor });
    return canais.testarChave(provedor);
  });
  ipc.handle(CANAIS.iaPedirDicas, (evento, provedor, contexto) => {
    conferirRemetente(evento, 'ia:pedirDicas');
    if (!ehProvedorIa(provedor)) return Promise.resolve({ ok: false, erro: ERROS_IA.provedor });
    return canais.pedirDicas(provedor, contexto);
  });
  ipc.handle(CANAIS.iaCancelar, (evento) => {
    conferirRemetente(evento, 'ia:cancelar');
    canais.cancelar();
  });
}
