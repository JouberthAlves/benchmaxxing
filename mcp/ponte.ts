/**
 * v1.5.0: o lado do servidor MCP da ponte com o app aberto (Node puro, sem Electron). A cada chamada de
 * ação lê o `ponte.json` que o app grava (`<pasta dos dados>\mcp\ponte.json`), conecta no named pipe e
 * manda uma linha JSON `{ nonce, acao, teste?, auth }`: o token nunca vai pelo pipe, só a autenticação
 * feita com ele (`auth`, HMAC-SHA256 sobre o nonce, a ação e o teste). Volta uma linha de resposta,
 * assinada pelo app com o token e o nonce (`prova`, com outro rótulo). Sem o arquivo, com o arquivo torto
 * ou com o processo do app que já morreu, com o pipe sem responder ou com uma resposta sem a prova certa
 * (um pipe com o mesmo nome que não é do app: ele não tem o token pra assinar): o app está fechado (a
 * frase de abrir o app). Nada de rede: o pipe é local. O stdout é do protocolo MCP: aqui nada escreve nele.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import {
  ARQUIVO_PONTE,
  ehPonte,
  HMAC_VALIDO,
  LIMITE_ARQUIVO_PONTE,
  LIMITE_LINHA_PONTE,
  LIMITE_RESPOSTA_PONTE,
  lerRespostaPonte,
  textoDaProva,
  textoDoPedido,
  type AcaoPonte,
  type Ponte,
  type RespostaPonte,
} from '../src/domain/mcp/bateria';
import { PASTA_MCP } from '../src/domain/mcp/resumo';
import { ehObjeto } from '../src/domain/perfil';

/** (agente) Quanto esperar a resposta do app (o "pedir" só abre a janela e responde na hora). */
export const TEMPO_RESPOSTA_MS = 10_000;

export function caminhoDaPonte(pastaDados: string): string {
  return path.join(pastaDados, PASTA_MCP, ARQUIVO_PONTE);
}

/** O processo com este pid existe? Só o "não existe" (ESRCH) conta como morto; sem permissão pra ver, conta como vivo. */
export function processoVivo(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (erro) {
    return (erro as NodeJS.ErrnoException | null)?.code !== 'ESRCH';
  }
}

/** O que o `lerPonte` usa pra achar um `ponte.json` velho (os testes trocam). */
export interface ConferirPonte {
  processoVivo?: (pid: number) => boolean;
}

/**
 * O `ponte.json` conferido, ou null (sem o arquivo, grande demais, ilegível, sem a forma, ou velho: com o
 * processo do app que não existe mais (o app caiu ou foi morto)). Um arquivo velho que passa (o pid foi
 * reaproveitado, ou o Windows desligou com o app aberto) não engana ninguém: o pipe dele não existe mais,
 * ou quem ficou com o nome não tem o token pra assinar a resposta, e o app conta como fechado do mesmo
 * jeito. Sem conta pela data do arquivo contra a hora em que o Windows ligou: o relógio do Windows sendo
 * acertado faria o arquivo do app aberto parecer velho.
 */
export function lerPonte(pastaDados: string, conferir: ConferirPonte = {}): Ponte | null {
  try {
    const caminho = caminhoDaPonte(pastaDados);
    const info = fs.statSync(caminho);
    if (!info.isFile() || info.size > LIMITE_ARQUIVO_PONTE) return null;
    const dado: unknown = JSON.parse(fs.readFileSync(caminho, 'utf8').replace(/^\uFEFF/, ''));
    if (!ehPonte(dado)) return null;
    return (conferir.processoVivo ?? processoVivo)(dado.pid) ? dado : null;
  } catch {
    return null;
  }
}

/** A autenticação do pedido: HMAC-SHA256 do token sobre o nonce, a ação e o teste (hex). */
export function autenticacaoDoPedido(token: string, nonce: string, acao: string, teste: string): string {
  return createHmac('sha256', token).update(textoDoPedido(nonce, acao, teste), 'utf8').digest('hex');
}

/**
 * A linha que veio do pipe, com a prova conferida: a resposta (sem a prova) ou null (sem a prova, ou com
 * a prova errada: não foi o app que respondeu).
 */
export function respostaAssinada(linha: string, token: string, nonce: string): RespostaPonte | null {
  let dado: unknown;
  try {
    dado = JSON.parse(linha);
  } catch {
    return null;
  }
  if (!ehObjeto(dado)) return null;
  const { prova, ...resposta } = dado;
  if (typeof prova !== 'string' || !HMAC_VALIDO.test(prova)) return null;
  const esperada = createHmac('sha256', token).update(textoDaProva(nonce, JSON.stringify(resposta)), 'utf8').digest();
  if (!timingSafeEqual(Buffer.from(prova, 'hex'), esperada)) return null;
  return lerRespostaPonte(JSON.stringify(resposta));
}

/** O fim de um pedido ao app: a resposta dele, ou `fechado` (sem ponte, ou o pipe não respondeu). */
export type FimPedidoAoApp = { fechado: true } | { fechado: false; resposta: RespostaPonte };

/**
 * Manda uma ação ao app aberto e espera a resposta (uma linha). Nunca lança: sem `ponte.json` (ou velho),
 * pipe que não existe, conexão que cai ou passa do tempo, resposta sem a prova certa, tudo vira `fechado`.
 */
export function pedirAoApp(
  pastaDados: string,
  acao: AcaoPonte,
  extra: Record<string, string> = {},
  tempoMs: number = TEMPO_RESPOSTA_MS,
  conferir: ConferirPonte = {},
): Promise<FimPedidoAoApp> {
  const ponte = lerPonte(pastaDados, conferir);
  if (!ponte) return Promise.resolve({ fechado: true });
  const nonce = randomBytes(16).toString('hex');
  const auth = autenticacaoDoPedido(ponte.token, nonce, acao, extra.teste ?? '');
  // O token fica aqui: pelo pipe vai só a autenticação (quem atende do outro lado pode não ser o app).
  const linha = `${JSON.stringify({ ...extra, nonce, acao, auth })}\n`;
  if (Buffer.byteLength(linha, 'utf8') > LIMITE_LINHA_PONTE) {
    return Promise.resolve({ fechado: false, resposta: { ok: false, erro: 'Pedido grande demais.' } });
  }
  return new Promise((resolver) => {
    let recebido = Buffer.alloc(0);
    let terminou = false;
    const terminar = (fim: FimPedidoAoApp) => {
      if (terminou) return;
      terminou = true;
      clearTimeout(relogio);
      socket.destroy();
      resolver(fim);
    };
    const socket = net.connect(ponte.pipe);
    const relogio = setTimeout(() => terminar({ fechado: true }), tempoMs);
    socket.on('connect', () => socket.write(linha));
    socket.on('data', (pedaco: Buffer) => {
      recebido = Buffer.concat([recebido, pedaco]);
      const fim = recebido.indexOf(0x0a);
      if (fim !== -1) {
        conferirELer(recebido.subarray(0, fim).toString('utf8'));
      } else if (recebido.length > LIMITE_RESPOSTA_PONTE) {
        // Grande demais: não é o app (a resposta dele é pequena).
        terminar({ fechado: true });
      }
    });
    // Sem a prova certa, não foi o app que respondeu: conta como o app fechado.
    const conferirELer = (texto: string) => {
      const resposta = respostaAssinada(texto, ponte.token, nonce);
      terminar(resposta ? { fechado: false, resposta } : { fechado: true });
    };
    socket.on('end', () => {
      // Fechou sem a linha inteira: lê o que veio (o app sempre termina a resposta com `\n`).
      if (recebido.length > 0) conferirELer(recebido.toString('utf8'));
      else terminar({ fechado: true });
    });
    socket.on('error', () => terminar({ fechado: true }));
  });
}
