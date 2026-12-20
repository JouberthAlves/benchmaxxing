/**
 * v1.5.0: o canal entre o servidor MCP e o app aberto. O app cria um named pipe do Windows com nome
 * aleatório (`\\.\pipe\benchmaxxing-mcp-<32 hex>`, sem porta de rede) e grava `userData/mcp/ponte.json`
 * `{ versao, pipe, token, pid, app }` (token de 32 bytes aleatórios em hex). Cada conexão manda uma linha
 * JSON `{ nonce, acao, teste?, auth }` e recebe uma linha de resposta. O token nunca passa pelo pipe: o
 * pedido traz `auth` (HMAC-SHA256 do token sobre o nonce, a ação e o teste) e a resposta traz `prova`
 * (HMAC-SHA256 do token sobre o nonce e a resposta, com outro rótulo: `textoDoPedido` e `textoDaProva`).
 * O app confere o tamanho (16 KB), a autenticação (`crypto.timingSafeEqual`) e a ação (só as da lista);
 * o servidor MCP só confia numa resposta assinada. Nada aqui derruba o app: erro de conexão, pedido torto
 * ou falha de quem atende viram uma resposta de erro (ou só fecham a conexão). O `ponte.json` sai ao
 * fechar. Sem `import` de 'electron', pra rodar no Vitest.
 *
 * O pipe fica com o descritor de segurança padrão do libuv (o Node não deixa trocar): outra conta do PC
 * consegue abrir uma conexão só de leitura (não manda pedido, porque não escreve). Por isso a conexão que
 * não manda nada em `TEMPO_PRIMEIRO_BYTE_MS` é fechada e só os pedidos autenticados contam no teto de
 * `MAX_CONEXOES`: conexões mudas não tomam a vez do servidor MCP. O `cancelar` fica fora do teto (parar o
 * teste nunca é recusado), e um pedido que passa de `TEMPO_ATENDIMENTO_MS` sendo atendido (uma leitura presa
 * no disco) responde o erro e devolve a vez.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import {
  ARQUIVO_PONTE,
  ERRO_INTERNO_PONTE,
  ERRO_PEDIDO_GRANDE,
  ERRO_PONTE_OCUPADA,
  lerPedidoPonte,
  LIMITE_LINHA_PONTE,
  PREFIXO_PIPE,
  textoDaProva,
  VERSAO_PONTE,
  type PedidoPonte,
  type Ponte,
  type RespostaPonte,
} from '../src/domain/mcp/bateria';

/** (agente) Uma conexão que não manda a linha inteira neste tempo é fechada. */
export const TEMPO_CONEXAO_MS = 10_000;
/**
 * (agente) Um pedido sendo atendido há este tempo (uma leitura presa no disco) responde o erro e devolve a
 * vez no teto. Menor que `TEMPO_CONEXAO_MS` (a conexão ainda aberta recebe a resposta) e que os 10 s que o
 * servidor MCP espera.
 */
export const TEMPO_ATENDIMENTO_MS = 8_000;
/**
 * (agente) Uma conexão que não manda nem o primeiro byte neste tempo é fechada (o servidor MCP escreve o
 * pedido assim que conecta; quem só abre pra ler fica de fora logo).
 */
export const TEMPO_PRIMEIRO_BYTE_MS = 1_500;
/**
 * (agente) Pedidos autenticados sendo atendidos ao mesmo tempo (o servidor MCP abre uma conexão por
 * chamada). O `cancelar` não conta.
 */
export const MAX_CONEXOES = 8;

/** A prova da resposta: HMAC-SHA256 do token sobre o nonce do pedido e a linha da resposta (hex). */
export function provaDaResposta(token: string, nonce: string, corpo: string): string {
  return createHmac('sha256', token).update(textoDaProva(nonce, corpo), 'utf8').digest('hex');
}

/**
 * A autenticação do pedido confere? `auth` (64 hex, já conferido pelo `lerPedidoPonte`) contra o
 * HMAC-SHA256 do token sobre `texto` (`textoDoPedido`), em tempo constante (`timingSafeEqual`).
 */
export function pedidoAutentico(token: string, auth: string, texto: string): boolean {
  const esperada = createHmac('sha256', token).update(texto, 'utf8').digest();
  const recebida = Buffer.from(auth, 'hex');
  return recebida.length === esperada.length && timingSafeEqual(recebida, esperada);
}

export interface OpcoesPonte {
  /** A pasta `mcp/` do userData (onde fica o `ponte.json`). */
  pasta: string;
  versaoApp: string;
  /** Atende o pedido já conferido (autenticação e ação). */
  tratar(pedido: PedidoPonte): Promise<RespostaPonte>;
  registrar(mensagem: string): void;
  /** Só nos testes: o nome do pipe e o token (o app sorteia os dois). */
  pipe?: string;
  token?: string;
  pid?: number;
  tempoConexaoMs?: number;
  tempoPrimeiroByteMs?: number;
  tempoAtendimentoMs?: number;
}

export interface PonteAberta {
  pipe: string;
  /** Fecha o pipe e apaga o `ponte.json` (se ainda for o deste app). Síncrono no que importa: serve no `will-quit`. */
  fechar(): void;
}

/** O nome aleatório do pipe. */
export function sortearPipe(): string {
  return `${PREFIXO_PIPE}${randomBytes(16).toString('hex')}`;
}

/** Grava o `ponte.json` de forma atômica (temporário + rename). */
function gravarPonte(pasta: string, ponte: Ponte): string {
  fs.mkdirSync(pasta, { recursive: true });
  const destino = path.join(pasta, ARQUIVO_PONTE);
  const temporario = path.join(pasta, `${ARQUIVO_PONTE}.${process.pid}.tmp`);
  fs.writeFileSync(temporario, `${JSON.stringify(ponte)}\n`, { encoding: 'utf8' });
  try {
    fs.renameSync(temporario, destino);
  } catch (erro) {
    fs.rmSync(temporario, { force: true });
    throw erro;
  }
  return destino;
}

/** Apaga o `ponte.json` só se ele ainda tem o token deste app (outro app pode ter gravado o dele). */
function apagarPonte(destino: string, token: string): void {
  try {
    const texto = fs.readFileSync(destino, 'utf8');
    const lido = JSON.parse(texto) as { token?: unknown };
    if (lido.token === token) fs.rmSync(destino, { force: true });
  } catch {
    // Já não existe, ou ilegível: nada a apagar.
  }
}

/**
 * Responde uma linha e fecha a conexão (nunca lança). Com `assinar` (o pedido autenticado, com o nonce),
 * a linha leva a `prova`: `{ ...resposta, prova }`, com a prova sobre o JSON da resposta sem ela.
 */
function responder(socket: net.Socket, resposta: RespostaPonte, assinar?: { token: string; nonce: string }): void {
  if (socket.destroyed) return;
  try {
    const corpo = JSON.stringify(resposta);
    const linha = assinar
      ? JSON.stringify({ ...resposta, prova: provaDaResposta(assinar.token, assinar.nonce, corpo) })
      : corpo;
    socket.end(`${linha}\n`);
  } catch {
    socket.destroy();
  }
}

/**
 * Abre o pipe e grava o `ponte.json`. Cada conexão: até 16 KB até o `\n`, uma linha só (o resto é
 * ignorado), uma resposta e fim. Falhou ao abrir: lança (quem chama registra e segue sem a ponte).
 */
export async function abrirPonte(o: OpcoesPonte): Promise<PonteAberta> {
  const pipe = o.pipe ?? sortearPipe();
  const token = o.token ?? randomBytes(32).toString('hex');
  const tempo = o.tempoConexaoMs ?? TEMPO_CONEXAO_MS;
  const tempoPrimeiroByte = o.tempoPrimeiroByteMs ?? TEMPO_PRIMEIRO_BYTE_MS;
  const tempoAtendimento = o.tempoAtendimentoMs ?? TEMPO_ATENDIMENTO_MS;
  /** Pedidos autenticados sendo atendidos agora (só eles contam no teto, menos o `cancelar`). */
  let emAtendimento = 0;

  const servidor = net.createServer((socket) => {
    let recebido = Buffer.alloc(0);
    let atendido = false;
    let primeiroByte = false;
    // Até o primeiro byte, o prazo curto; depois, o da linha inteira.
    socket.setTimeout(tempoPrimeiroByte);
    socket.on('timeout', () => socket.destroy());
    socket.on('error', () => {
      // Cliente que caiu no meio: só fecha.
      socket.destroy();
    });
    socket.on('data', (pedaco: Buffer) => {
      if (atendido) return;
      if (!primeiroByte) {
        primeiroByte = true;
        socket.setTimeout(tempo);
      }
      recebido = Buffer.concat([recebido, pedaco]);
      const fim = recebido.indexOf(0x0a);
      if (fim === -1 && recebido.length <= LIMITE_LINHA_PONTE) return;
      atendido = true;
      if (fim === -1 || fim > LIMITE_LINHA_PONTE) {
        o.registrar('mcp: pedido pelo pipe recusado (grande demais)');
        responder(socket, { ok: false, erro: ERRO_PEDIDO_GRANDE });
        return;
      }
      const linha = recebido.subarray(0, fim).toString('utf8').replace(/\r$/, '');
      const lido = lerPedidoPonte(linha, (auth, texto) => pedidoAutentico(token, auth, texto));
      if (!lido.ok) {
        o.registrar(`mcp: pedido pelo pipe recusado (${lido.erro.replace(/\.$/, '').toLowerCase()})`);
        responder(socket, { ok: false, erro: lido.erro });
        return;
      }
      const assinar = { token, nonce: lido.nonce };
      // Parar o teste nunca espera a vez.
      const contaNoTeto = lido.pedido.acao !== 'cancelar';
      if (contaNoTeto && emAtendimento >= MAX_CONEXOES) {
        o.registrar('mcp: pedido pelo pipe recusado (pedidos demais ao mesmo tempo)');
        responder(socket, { ok: false, erro: ERRO_PONTE_OCUPADA }, assinar);
        return;
      }
      if (contaNoTeto) emAtendimento++;
      let terminado = false;
      // Quem atende preso (o disco travado): responde o erro e devolve a vez, sem esperar.
      const prazo = setTimeout(() => {
        o.registrar(`mcp: a ação ${lido.pedido.acao} passou do tempo`);
        terminar({ ok: false, erro: ERRO_INTERNO_PONTE });
      }, tempoAtendimento);
      /** A primeira resposta vale (a de quem atende, ou a do prazo); a vez volta uma vez só. */
      const terminar = (resposta: RespostaPonte) => {
        if (terminado) return;
        terminado = true;
        clearTimeout(prazo);
        if (contaNoTeto) emAtendimento--;
        responder(socket, resposta, assinar);
      };
      void o.tratar(lido.pedido).then(terminar, () => {
        o.registrar(`mcp: a ação ${lido.pedido.acao} falhou`);
        terminar({ ok: false, erro: ERRO_INTERNO_PONTE });
      });
    });
  });
  servidor.on('error', () => o.registrar('mcp: erro no pipe da ponte'));

  await new Promise<void>((pronto, falhou) => {
    const aoErro = (erro: Error) => falhou(erro);
    servidor.once('error', aoErro);
    servidor.listen(pipe, () => {
      servidor.off('error', aoErro);
      pronto();
    });
  });

  let destino: string;
  try {
    destino = gravarPonte(o.pasta, { versao: VERSAO_PONTE, pipe, token, pid: o.pid ?? process.pid, app: o.versaoApp });
  } catch (erro) {
    servidor.close();
    throw erro;
  }

  let fechada = false;
  return {
    pipe,
    fechar() {
      if (fechada) return;
      fechada = true;
      apagarPonte(destino, token);
      servidor.close();
    },
  };
}
