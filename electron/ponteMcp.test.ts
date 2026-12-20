import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ARQUIVO_PONTE,
  ehPonte,
  ERRO_ACAO_DESCONHECIDA,
  ERRO_INTERNO_PONTE,
  ERRO_PEDIDO_GRANDE,
  ERRO_PEDIDO_QUEBRADO,
  ERRO_PONTE_OCUPADA,
  ERRO_TOKEN,
  LIMITE_LINHA_PONTE,
  textoDoPedido,
  type PedidoPonte,
  type RespostaPonte,
} from '../src/domain/mcp/bateria';
import { autenticacaoDoPedido, pedirAoApp, respostaAssinada } from '../mcp/ponte';
import { abrirPonte, MAX_CONEXOES, pedidoAutentico, provaDaResposta, sortearPipe, type PonteAberta } from './ponteMcp';

const abertas: PonteAberta[] = [];
const pastas: string[] = [];
afterEach(() => {
  for (const p of abertas.splice(0)) p.fechar();
  for (const p of pastas.splice(0)) fs.rmSync(p, { recursive: true, force: true });
});

function pastaTemporaria(): string {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmaxxing ponte á-'));
  pastas.push(pasta);
  return path.join(pasta, 'mcp');
}

/** Manda os bytes como estão e devolve o que o app respondeu até fechar a conexão. */
function mandarCru(pipe: string, dados: string | Buffer): Promise<string> {
  return new Promise((pronto, falhou) => {
    const socket = net.connect(pipe);
    let recebido = '';
    socket.on('connect', () => socket.write(dados));
    socket.on('data', (p: Buffer) => (recebido += p.toString('utf8')));
    socket.on('end', () => pronto(recebido));
    socket.on('close', () => pronto(recebido));
    socket.on('error', falhou);
  });
}

/** Manda o objeto como está (sem autenticação) e lê a resposta como veio. */
async function mandar(pipe: string, pedido: unknown): Promise<RespostaPonte> {
  const texto = await mandarCru(pipe, `${JSON.stringify(pedido)}\n`);
  return JSON.parse(texto.trim()) as RespostaPonte;
}

/** O pedido como o servidor MCP manda: `{ ...extra, nonce, acao, auth }` (sem o token). */
function pedidoAutenticado(token: string, acao: string, extra: Record<string, string> = {}, nonce = randomBytes(16).toString('hex')) {
  return { ...extra, nonce, acao, auth: autenticacaoDoPedido(token, nonce, acao, extra.teste ?? '') };
}

/** Manda um pedido autenticado e devolve a resposta com a prova conferida (null: sem a prova certa). */
async function mandarAutenticado(pipe: string, token: string, acao: string, extra: Record<string, string> = {}): Promise<RespostaPonte | null> {
  const pedido = pedidoAutenticado(token, acao, extra);
  const texto = await mandarCru(pipe, `${JSON.stringify(pedido)}\n`);
  return respostaAssinada(texto.trim(), token, pedido.nonce);
}

interface Montada {
  ponte: PonteAberta;
  token: string;
  pasta: string;
  pedidos: PedidoPonte[];
  log: string[];
}

async function montar(tratar?: (p: PedidoPonte) => Promise<RespostaPonte>): Promise<Montada> {
  const pasta = pastaTemporaria();
  const token = randomBytes(32).toString('hex');
  const pedidos: PedidoPonte[] = [];
  const log: string[] = [];
  const ponte = await abrirPonte({
    pasta,
    versaoApp: '1.5.0',
    token,
    tratar:
      tratar ??
      (async (p) => {
        pedidos.push(p);
        return { ok: true, dados: { recebi: p.acao } };
      }),
    registrar: (m) => log.push(m),
  });
  abertas.push(ponte);
  return { ponte, token, pasta, pedidos, log };
}

describe('v1.5.0: pedidoAutentico (tempo constante)', () => {
  it('só a autenticação feita com o mesmo token sobre o mesmo texto', () => {
    const t = 'f'.repeat(64);
    const nonce = 'a1'.repeat(16);
    const pedido = pedidoAutenticado(t, 'estado', {}, nonce);
    const texto = textoDoPedido(nonce, 'estado', '');
    expect(pedidoAutentico(t, pedido.auth, texto)).toBe(true);
    expect(pedidoAutentico('e'.repeat(64), pedido.auth, texto)).toBe(false);
    expect(pedidoAutentico(t, pedido.auth, textoDoPedido(nonce, 'cancelar', ''))).toBe(false);
    expect(pedidoAutentico(t, 'a'.repeat(62), texto)).toBe(false);
  });

  it('o nome do pipe é aleatório, com o prefixo do app', () => {
    const a = sortearPipe();
    expect(a).toMatch(/^\\\\\.\\pipe\\benchmaxxing-mcp-[0-9a-f]{32}$/);
    expect(sortearPipe()).not.toBe(a);
  });
});

describe('v1.5.0: o pipe da ponte', () => {
  it('grava o ponte.json com o pipe, o token, o pid e a versão; apaga ao fechar', async () => {
    const { ponte, token, pasta } = await montar();
    const arquivo = path.join(pasta, ARQUIVO_PONTE);
    const lido: unknown = JSON.parse(fs.readFileSync(arquivo, 'utf8'));
    expect(ehPonte(lido)).toBe(true);
    expect(lido).toEqual({ versao: 1, pipe: ponte.pipe, token, pid: process.pid, app: '1.5.0' });
    ponte.fechar();
    expect(fs.existsSync(arquivo)).toBe(false);
    // Fechar de novo não lança.
    ponte.fechar();
  });

  it('não apaga o ponte.json de outro app (token diferente)', async () => {
    const { ponte, pasta } = await montar();
    const arquivo = path.join(pasta, ARQUIVO_PONTE);
    const outro = { versao: 1, pipe: sortearPipe(), token: 'c'.repeat(64), pid: 99, app: '1.5.0' };
    fs.writeFileSync(arquivo, JSON.stringify(outro));
    ponte.fechar();
    expect(JSON.parse(fs.readFileSync(arquivo, 'utf8'))).toEqual(outro);
  });

  it('uma linha autenticada com uma ação da lista: uma resposta assinada, também uma linha', async () => {
    const { ponte, token, pedidos } = await montar();
    const pedido = pedidoAutenticado(token, 'pedir', { teste: 'furmark' });
    const texto = await mandarCru(ponte.pipe, `${JSON.stringify(pedido)}\n`);
    expect(texto.endsWith('\n')).toBe(true);
    expect(texto.trim().split('\n')).toHaveLength(1);
    expect(respostaAssinada(texto.trim(), token, pedido.nonce)).toEqual({ ok: true, dados: { recebi: 'pedir' } });
    expect(pedidos).toEqual([{ acao: 'pedir', teste: 'furmark' }]);
  });

  it('sem a autenticação certa (até com o token em claro): recusado, sem chegar em quem atende', async () => {
    const { ponte, token, pedidos, log } = await montar();
    expect(await mandar(ponte.pipe, pedidoAutenticado('d'.repeat(64), 'estado'))).toEqual({ ok: false, erro: ERRO_TOKEN });
    expect(await mandar(ponte.pipe, { token, nonce: 'a1'.repeat(16), acao: 'estado' })).toEqual({ ok: false, erro: ERRO_TOKEN });
    expect(await mandar(ponte.pipe, { acao: 'estado' })).toEqual({ ok: false, erro: ERRO_TOKEN });
    expect(pedidos).toHaveLength(0);
    expect(log.some((l) => l.includes('recusado'))).toBe(true);
  });

  it('ação fora da lista: recusada', async () => {
    const { ponte, token, pedidos } = await montar();
    expect(await mandarAutenticado(ponte.pipe, token, 'rodar', { exe: 'C:\\Windows\\System32\\cmd.exe' })).toBeNull();
    expect(await mandar(ponte.pipe, pedidoAutenticado(token, 'rodar'))).toEqual({ ok: false, erro: ERRO_ACAO_DESCONHECIDA });
    expect(pedidos).toHaveLength(0);
  });

  it('JSON quebrado: recusado', async () => {
    const { ponte } = await montar();
    expect(JSON.parse(await mandarCru(ponte.pipe, '{"token": "x", acao\n'))).toEqual({ ok: false, erro: ERRO_PEDIDO_QUEBRADO });
  });

  it('linha maior que 16 KB (com ou sem o \\n): recusada sem ler o resto', async () => {
    const { ponte, token, pedidos } = await montar();
    const grande = JSON.stringify({ ...pedidoAutenticado(token, 'estado'), lixo: 'x'.repeat(LIMITE_LINHA_PONTE) });
    expect(JSON.parse(await mandarCru(ponte.pipe, `${grande}\n`))).toEqual({ ok: false, erro: ERRO_PEDIDO_GRANDE });
    expect(JSON.parse(await mandarCru(ponte.pipe, Buffer.alloc(LIMITE_LINHA_PONTE * 2, 0x61)))).toEqual({
      ok: false,
      erro: ERRO_PEDIDO_GRANDE,
    });
    expect(pedidos).toHaveLength(0);
  });

  it('quem atende falhou: a frase de erro, e o pipe continua atendendo', async () => {
    let vez = 0;
    const { ponte, token } = await montar(async () => {
      vez++;
      if (vez === 1) throw new Error('caminho C:\\Users\\x');
      return { ok: true, dados: 'segue' };
    });
    expect(await mandarAutenticado(ponte.pipe, token, 'estado')).toEqual({ ok: false, erro: ERRO_INTERNO_PONTE });
    expect(await mandarAutenticado(ponte.pipe, token, 'estado')).toEqual({ ok: true, dados: 'segue' });
  });

  it('cliente que conecta e cai no meio não derruba o app', async () => {
    const { ponte, token } = await montar();
    await new Promise<void>((pronto) => {
      const s = net.connect(ponte.pipe, () => {
        s.write('{"nonce":"');
        s.destroy();
        pronto();
      });
    });
    expect(await mandarAutenticado(ponte.pipe, token, 'cancelar')).toEqual({ ok: true, dados: { recebi: 'cancelar' } });
  });

  it('conexão parada sem mandar a linha: fecha pelo tempo', async () => {
    const pasta = pastaTemporaria();
    const ponte = await abrirPonte({
      pasta,
      versaoApp: '1.5.0',
      tratar: async () => ({ ok: true, dados: null }),
      registrar: () => undefined,
      tempoConexaoMs: 50,
    });
    abertas.push(ponte);
    const recebido = await mandarCru(ponte.pipe, '{"nonce":');
    expect(recebido).toBe('');
  });
});

/** Abre uma conexão que nunca escreve (como a só de leitura que outra conta do PC consegue abrir). */
function conectarMudo(pipe: string): Promise<net.Socket> {
  return new Promise((pronto, falhou) => {
    const s = net.connect(pipe, () => pronto(s));
    s.on('error', falhou);
  });
}

describe('v1.5.0: a prova da resposta e as conexões mudas', () => {
  it('a resposta vem assinada com o token e o nonce, e só confere com os mesmos; o token nunca vai pelo pipe', async () => {
    const { ponte, token } = await montar();
    const nonce = 'a1'.repeat(16);
    const pedido = pedidoAutenticado(token, 'estado', {}, nonce);
    const linhaPedido = JSON.stringify(pedido);
    expect(linhaPedido).not.toContain(token);
    const texto = await mandarCru(ponte.pipe, `${linhaPedido}\n`);
    const linha = JSON.parse(texto) as Record<string, unknown>;
    expect(linha.prova).toBe(provaDaResposta(token, nonce, JSON.stringify({ ok: true, dados: { recebi: 'estado' } })));
    // A prova da resposta não é a autenticação do pedido (rótulos diferentes).
    expect(linha.prova).not.toBe(pedido.auth);
    expect(respostaAssinada(texto.trim(), token, nonce)).toEqual({ ok: true, dados: { recebi: 'estado' } });
    expect(respostaAssinada(texto.trim(), token, 'b2'.repeat(16))).toBeNull();
    // Sem a autenticação certa: sem prova (quem não tem o token não ganha uma resposta assinada).
    const recusado = JSON.parse(await mandarCru(ponte.pipe, `${JSON.stringify(pedidoAutenticado('d'.repeat(64), 'estado', {}, nonce))}\n`));
    expect(recusado).toEqual({ ok: false, erro: ERRO_TOKEN });
  });

  it('o servidor MCP (pedirAoApp) não manda o token: só o nonce, a ação, o teste e a autenticação', async () => {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmaxxing ponte espiao-'));
    pastas.push(pasta);
    const pipe = sortearPipe();
    const token = randomBytes(32).toString('hex');
    const recebidos: string[] = [];
    const espiao = net.createServer((socket) => {
      socket.on('data', (d: Buffer) => {
        recebidos.push(d.toString('utf8'));
        socket.end('\n');
      });
    });
    await new Promise<void>((pronto) => espiao.listen(pipe, pronto));
    try {
      fs.mkdirSync(path.join(pasta, 'mcp'), { recursive: true });
      fs.writeFileSync(path.join(pasta, 'mcp', ARQUIVO_PONTE), JSON.stringify({ versao: 1, pipe, token, pid: process.pid, app: '1.5.0' }));
      expect(await pedirAoApp(pasta, 'pedir', { teste: 'furmark' })).toEqual({ fechado: true });
      const enviado = JSON.parse(recebidos.join('')) as Record<string, unknown>;
      expect(Object.keys(enviado).sort()).toEqual(['acao', 'auth', 'nonce', 'teste']);
      expect(recebidos.join('')).not.toContain(token);
    } finally {
      await new Promise<void>((pronto) => espiao.close(() => pronto()));
    }
  });

  it('conexões que não mandam nada não tomam a vez: o pedido com o token passa, e elas fecham pelo prazo do primeiro byte', async () => {
    const pasta = pastaTemporaria();
    const token = randomBytes(32).toString('hex');
    const ponte = await abrirPonte({
      pasta,
      versaoApp: '1.5.0',
      token,
      tratar: async (p) => ({ ok: true, dados: { recebi: p.acao } }),
      registrar: () => undefined,
      tempoPrimeiroByteMs: 150,
    });
    abertas.push(ponte);
    const mudos = await Promise.all(Array.from({ length: MAX_CONEXOES + 4 }, () => conectarMudo(ponte.pipe)));
    const fechados = mudos.map((m) => new Promise<void>((pronto) => m.once('close', () => pronto())));
    expect(await mandarAutenticado(ponte.pipe, token, 'estado')).toEqual({ ok: true, dados: { recebi: 'estado' } });
    await Promise.all(fechados);
  });

  it('pedidos autenticados além do teto, ao mesmo tempo: "ocupado" (assinado), e o pipe segue atendendo', async () => {
    const soltar: (() => void)[] = [];
    const { ponte, token } = await montar(
      () =>
        new Promise<RespostaPonte>((pronto) => {
          soltar.push(() => pronto({ ok: true, dados: 'feito' }));
        }),
    );
    const presos = Array.from({ length: MAX_CONEXOES }, () => mandarAutenticado(ponte.pipe, token, 'estado'));
    await new Promise<void>((pronto) => {
      const ver = () => (soltar.length === MAX_CONEXOES ? pronto() : setTimeout(ver, 5));
      ver();
    });
    // A frase de ocupado vem com a prova (o servidor MCP não confunde o app ocupado com o app fechado).
    expect(await mandarAutenticado(ponte.pipe, token, 'pedir', { teste: 'furmark' })).toEqual({ ok: false, erro: ERRO_PONTE_OCUPADA });
    for (const s of soltar.splice(0)) s();
    expect(await Promise.all(presos)).toEqual(Array.from({ length: MAX_CONEXOES }, () => ({ ok: true, dados: 'feito' })));
    const depois = mandarAutenticado(ponte.pipe, token, 'estado');
    await new Promise<void>((pronto) => {
      const ver = () => (soltar.length === 1 ? pronto() : setTimeout(ver, 5));
      ver();
    });
    soltar[0]?.();
    expect(await depois).toEqual({ ok: true, dados: 'feito' });
  });
});

describe('v1.5.0: o teto com quem atende preso (a segunda revisão)', () => {
  it('8 estado presos: o cancelar passa mesmo assim (parar nunca espera a vez)', async () => {
    const soltar: (() => void)[] = [];
    const { ponte, token } = await montar((p) =>
      p.acao === 'cancelar'
        ? Promise.resolve({ ok: true, dados: 'cancelado' })
        : new Promise<RespostaPonte>((pronto) => {
            soltar.push(() => pronto({ ok: true, dados: 'feito' }));
          }),
    );
    const presos = Array.from({ length: MAX_CONEXOES }, () => mandarAutenticado(ponte.pipe, token, 'estado'));
    await new Promise<void>((pronto) => {
      const ver = () => (soltar.length === MAX_CONEXOES ? pronto() : setTimeout(ver, 5));
      ver();
    });
    expect(await mandarAutenticado(ponte.pipe, token, 'estado')).toEqual({ ok: false, erro: ERRO_PONTE_OCUPADA });
    expect(await mandarAutenticado(ponte.pipe, token, 'cancelar')).toEqual({ ok: true, dados: 'cancelado' });
    for (const s of soltar.splice(0)) s();
    await Promise.all(presos);
  });

  it('quem atende passa do prazo: responde o erro e devolve a vez (os presos não travam o pipe)', async () => {
    const pasta = pastaTemporaria();
    const token = randomBytes(32).toString('hex');
    let chamadas = 0;
    const ponte = await abrirPonte({
      pasta,
      versaoApp: '1.5.0',
      token,
      // Nunca termina (a leitura do log presa num disco de rede), menos depois dos primeiros.
      tratar: () => (++chamadas <= MAX_CONEXOES ? new Promise<RespostaPonte>(() => undefined) : Promise.resolve({ ok: true, dados: 'ok' })),
      registrar: () => undefined,
      tempoConexaoMs: 1000,
      tempoAtendimentoMs: 150,
    });
    abertas.push(ponte);
    const presos = await Promise.all(Array.from({ length: MAX_CONEXOES }, () => mandarAutenticado(ponte.pipe, token, 'estado')));
    expect(presos).toEqual(Array.from({ length: MAX_CONEXOES }, () => ({ ok: false, erro: ERRO_INTERNO_PONTE })));
    // A vez voltou: o próximo é atendido (não "ocupado").
    expect(await mandarAutenticado(ponte.pipe, token, 'estado')).toEqual({ ok: true, dados: 'ok' });
  });
});
