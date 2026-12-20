/**
 * v1.5.0: o MCP que conduz a bateria, a parte pura (sem fs, sem rede, sem Electron, sem DOM). O app
 * aberto e o servidor MCP usam as mesmas funções:
 * - a ponte entre os dois: o `ponte.json` que o app grava (`userData/mcp/ponte.json`) e o protocolo de
 *   uma linha JSON por pedido no named pipe (nonce, ação da lista fixa, autenticação pelo token, teto de 16 KB);
 * - o pedido de teste e os estados dele (aguardando confirmação → rodando → concluído, parado ou
 *   cancelado), como uma máquina de estados;
 * - as regras da parada por temperatura e do log do HWiNFO parado, com os limites nomeados (agente);
 * - a lista fixa de testes (só o FurMark 2 roda pelo Claude); o passo a passo dos guiados fica em
 *   `guias.ts` (só o servidor MCP usa).
 * O que o Claude recebe sai daqui com rótulos em português, sem caminho de pasta nem nome de arquivo.
 */
import { ehObjeto } from '../perfil';

/* ------------------------------------------------------------------ */
/* A ponte: o ponte.json e o protocolo do pipe                         */
/* ------------------------------------------------------------------ */

/** Versão do formato do `ponte.json` e do protocolo do pipe. */
export const VERSAO_PONTE = 1;

/** O arquivo que o app aberto grava na pasta `mcp/` do userData (e apaga ao fechar). */
export const ARQUIVO_PONTE = 'ponte.json';

/** O começo do nome do named pipe (o resto é aleatório, 32 caracteres hex). */
export const PREFIXO_PIPE = '\\\\.\\pipe\\benchmaxxing-mcp-';

/** (agente) O teto de uma linha do pipe, em bytes, nos dois sentidos do pedido. */
export const LIMITE_LINHA_PONTE = 16 * 1024;

/** O teto da resposta do app (o estado é pequeno; isto só barra um pipe que não é do app). */
export const LIMITE_RESPOSTA_PONTE = 64 * 1024;

/** O teto do `ponte.json` (o do app tem uns 200 bytes). */
export const LIMITE_ARQUIVO_PONTE = 4 * 1024;

/** As únicas ações que o app aceita pelo pipe. */
export const ACOES_PONTE = ['estado', 'pedir', 'cancelar'] as const;
export type AcaoPonte = (typeof ACOES_PONTE)[number];

/**
 * O `ponte.json`: onde o servidor MCP acha o app aberto e o token (a chave das assinaturas dos dois lados;
 * nunca vai pelo pipe).
 */
export interface Ponte {
  versao: 1;
  pipe: string;
  /** 32 bytes aleatórios em hex (64 caracteres). */
  token: string;
  pid: number;
  /** A versão do app ("1.5.0"). */
  app: string;
}

const PIPE_VALIDO = /^\\\\\.\\pipe\\benchmaxxing-mcp-[0-9a-f]{32}$/;
const TOKEN_VALIDO = /^[0-9a-f]{64}$/;
/** O número aleatório que o servidor MCP manda em cada pedido (16 bytes em hex). */
export const NONCE_VALIDO = /^[0-9a-f]{32}$/;
/** Um HMAC-SHA256 em hex (a autenticação do pedido e a prova da resposta). */
export const HMAC_VALIDO = /^[0-9a-f]{64}$/;

export function ehPonte(v: unknown): v is Ponte {
  return (
    ehObjeto(v) &&
    v.versao === VERSAO_PONTE &&
    typeof v.pipe === 'string' &&
    PIPE_VALIDO.test(v.pipe) &&
    typeof v.token === 'string' &&
    TOKEN_VALIDO.test(v.token) &&
    typeof v.pid === 'number' &&
    Number.isInteger(v.pid) &&
    v.pid > 0 &&
    typeof v.app === 'string' &&
    v.app.length <= 40
  );
}

/** O pedido que chegou pelo pipe, já conferido (a autenticação também). */
export type PedidoPonte = { acao: 'estado' } | { acao: 'pedir'; teste: string } | { acao: 'cancelar' };

/** A resposta do app: uma linha JSON por pedido. */
export type RespostaPonte = { ok: true; dados: unknown } | { ok: false; erro: string };

export const ERRO_PEDIDO_QUEBRADO = 'Pedido ilegível.';
export const ERRO_PEDIDO_GRANDE = 'Pedido grande demais.';
export const ERRO_TOKEN = 'Pedido recusado.';
export const ERRO_ACAO_DESCONHECIDA = 'Ação desconhecida.';
export const ERRO_INTERNO_PONTE = 'O Benchmaxxing não conseguiu atender o pedido. Tente de novo.';
export const ERRO_PONTE_OCUPADA = 'O Benchmaxxing está atendendo outros pedidos agora. Tente de novo daqui a pouco.';

/**
 * O token nunca vai pelo pipe (quem é dono do nome do pipe leria o token e assinaria o que quisesse): o
 * servidor MCP prova que tem o token com `auth = HMAC-SHA256(token, textoDoPedido(nonce, ação, teste))`,
 * e o app prova que é o app com `prova = HMAC-SHA256(token, textoDaProva(nonce, linha da resposta sem a
 * prova))`. Os dois textos começam diferente: a autenticação de um pedido não serve de prova de resposta.
 * Um pipe com o mesmo nome criado por outro programa (o app fechado, com um `ponte.json` velho) recebe só
 * o nonce e a autenticação, sem o token, e não consegue responder no lugar do app.
 */
export function textoDoPedido(nonce: string, acao: string, teste: string): string {
  return `benchmaxxing-pedido\n${JSON.stringify([nonce, acao, teste])}`;
}

/** O texto que a prova da resposta assina (ver `textoDoPedido`). */
export function textoDaProva(nonce: string, corpo: string): string {
  return `benchmaxxing-resposta\n${nonce}\n${corpo}`;
}

/**
 * Lê uma linha do pipe (sem o `\n`): `{ nonce, acao, teste?, auth }`. JSON quebrado ou sem a forma:
 * recusado. A autenticação é conferida antes da ação (quem não tem o token não descobre quais ações
 * existem); `autenticar(auth, texto)` é a conferência do app (o HMAC com o token e o
 * `crypto.timingSafeEqual`, fora daqui pra o domínio seguir puro). O nonce volta pra quem atende assinar
 * a resposta (`textoDaProva`).
 */
export function lerPedidoPonte(
  linha: string,
  autenticar: (auth: string, texto: string) => boolean,
): { ok: true; pedido: PedidoPonte; nonce: string } | { ok: false; erro: string } {
  let dado: unknown;
  try {
    dado = JSON.parse(linha);
  } catch {
    return { ok: false, erro: ERRO_PEDIDO_QUEBRADO };
  }
  if (!ehObjeto(dado)) return { ok: false, erro: ERRO_PEDIDO_QUEBRADO };
  const { nonce, acao, auth } = dado;
  const teste = typeof dado.teste === 'string' ? dado.teste : '';
  if (
    typeof nonce !== 'string' ||
    !NONCE_VALIDO.test(nonce) ||
    typeof acao !== 'string' ||
    acao.length > 40 ||
    typeof auth !== 'string' ||
    !HMAC_VALIDO.test(auth) ||
    !autenticar(auth, textoDoPedido(nonce, acao, teste))
  ) {
    return { ok: false, erro: ERRO_TOKEN };
  }
  switch (acao) {
    case 'estado':
      return { ok: true, pedido: { acao: 'estado' }, nonce };
    case 'cancelar':
      return { ok: true, pedido: { acao: 'cancelar' }, nonce };
    case 'pedir':
      // O teste em si é conferido por quem atende (com a frase de qual roda pelo Claude).
      return { ok: true, pedido: { acao: 'pedir', teste: teste.slice(0, 40) }, nonce };
    default:
      return { ok: false, erro: ERRO_ACAO_DESCONHECIDA };
  }
}

/**
 * A resposta que veio do pipe, conferida (o que não tem a forma vira erro). O erro só passa se for uma
 * das frases fixas do app (`FRASES_ERRO_PONTE`); qualquer outro texto vira `ERRO_INTERNO_PONTE` (o
 * Claude nunca recebe texto livre vindo do pipe). Os dados são conferidos por quem usa.
 */
export function lerRespostaPonte(linha: string): RespostaPonte {
  let dado: unknown;
  try {
    dado = JSON.parse(linha);
  } catch {
    return { ok: false, erro: ERRO_INTERNO_PONTE };
  }
  if (!ehObjeto(dado)) return { ok: false, erro: ERRO_INTERNO_PONTE };
  if (dado.ok === true) return { ok: true, dados: dado.dados ?? null };
  return { ok: false, erro: fraseDeErroConhecida(dado.erro) };
}

/* ------------------------------------------------------------------ */
/* A lista fixa de testes                                              */
/* ------------------------------------------------------------------ */

/** O único teste que o Claude pode pedir pro app rodar. */
export const TESTES_PEDIVEIS = ['furmark'] as const;
export type TestePedivel = (typeof TESTES_PEDIVEIS)[number];

/** Os testes com passo a passo (`guia_do_teste`): a pessoa roda; o Claude só passa as instruções. */
export const TESTES_GUIADOS = ['cpuz', 'crystaldiskmark', 'hwinfo'] as const;
export type TesteGuiado = (typeof TESTES_GUIADOS)[number];

export function ehTestePedivel(v: unknown): v is TestePedivel {
  return typeof v === 'string' && (TESTES_PEDIVEIS as readonly string[]).includes(v);
}

export function ehTesteGuiado(v: unknown): v is TesteGuiado {
  return typeof v === 'string' && (TESTES_GUIADOS as readonly string[]).includes(v);
}

/** A lista fixa que o `estado_da_bateria` mostra: quem roda cada teste. */
export const LISTA_DE_TESTES: readonly { teste: string; nome: string; quemRoda: string }[] = [
  {
    teste: 'furmark',
    nome: 'FurMark 2',
    quemRoda: 'O app, quando o Claude pede (pedir_teste) e a pessoa clica em Rodar na janela do app.',
  },
  {
    teste: 'hwinfo',
    nome: 'HWiNFO (log de sensores)',
    quemRoda: 'A pessoa liga o log; o app só lê o arquivo (temperatura, uso e potência). Passo a passo: guia_do_teste.',
  },
  { teste: 'cpuz', nome: 'CPU-Z', quemRoda: 'A pessoa, com o passo a passo (guia_do_teste).' },
  { teste: 'crystaldiskmark', nome: 'CrystalDiskMark', quemRoda: 'A pessoa, com o passo a passo (guia_do_teste).' },
];

/* ------------------------------------------------------------------ */
/* Parada por temperatura (agente)                                     */
/* ------------------------------------------------------------------ */

/** (agente) O FurMark pedido pelo Claude para quando a GPU chega a esta temperatura (°C). */
export const LIMITE_TEMP_GPU_C = 90;
/** (agente) O mesmo, pelo hotspot da GPU (°C). */
export const LIMITE_HOTSPOT_C = 105;
/**
 * (agente) Sem linha nova no log do HWiNFO há este tempo, o log conta como parado: o pedido não começa e,
 * durante o teste, o FurMark para (sem temperatura não tem como vigiar).
 */
export const LOG_PARADO_MS = 15_000;
/** (agente) De quanto em quanto tempo o app lê o fim do log durante o FurMark pedido pelo Claude. */
export const INTERVALO_VIGIA_MS = 2_000;

/** A última leitura do log: a temperatura da GPU e o hotspot (null = a coluna não existe ou veio vazia). */
export interface LeituraTemperatura {
  tempGpu: number | null;
  hotspot: number | null;
}

export type Parada =
  | { motivo: 'temperatura'; tempGpu: number | null; hotspot: number | null; peloHotspot: boolean }
  | { motivo: 'log-parado'; semLeituraS: number };

/**
 * Decide se o FurMark para agora. `leitura`: a temperatura mais nova do log (null sem leitura nova);
 * `ultimaLeituraMs`: quando chegou a última leitura com temperatura. Para se a GPU chegou a 90 °C ou o
 * hotspot a 105 °C (a temperatura vence o log parado), ou se faz 15 s sem leitura com temperatura.
 */
export function decidirParada(leitura: LeituraTemperatura | null, ultimaLeituraMs: number, agoraMs: number): Parada | null {
  if (leitura) {
    const gpu = leitura.tempGpu !== null && leitura.tempGpu >= LIMITE_TEMP_GPU_C;
    const hotspot = leitura.hotspot !== null && leitura.hotspot >= LIMITE_HOTSPOT_C;
    if (gpu || hotspot) return { motivo: 'temperatura', tempGpu: leitura.tempGpu, hotspot: leitura.hotspot, peloHotspot: !gpu };
  }
  const semLeitura = agoraMs - ultimaLeituraMs;
  if (semLeitura >= LOG_PARADO_MS) return { motivo: 'log-parado', semLeituraS: Math.round(semLeitura / 1000) };
  return null;
}

/** A leitura tem temperatura pra vigiar (a da GPU ou o hotspot)? */
export function temTemperatura(l: LeituraTemperatura | null): l is LeituraTemperatura {
  return l !== null && (l.tempGpu !== null || l.hotspot !== null);
}

/* ------------------------------------------------------------------ */
/* O pedido e os estados                                               */
/* ------------------------------------------------------------------ */

export const ESTADOS_PEDIDO = [
  'aguardando-confirmacao',
  'recusado',
  'rodando',
  'concluido',
  'parado-temperatura',
  'parado-log',
  'cancelado',
  'erro',
] as const;
export type EstadoPedido = (typeof ESTADOS_PEDIDO)[number];

/** Os estados de onde o pedido não sai mais. */
const TERMINAIS: readonly EstadoPedido[] = ['recusado', 'concluido', 'parado-temperatura', 'parado-log', 'cancelado', 'erro'];

export interface PedidoTeste {
  id: string;
  teste: TestePedivel;
  estado: EstadoPedido;
  /** Quando o Claude pediu (ISO). */
  pedidoEm: string;
  /** A última mudança (ISO). */
  atualizadoEm: string;
  /** Rodando: a última leitura; parado: a que fez parar. */
  tempGpu?: number | null;
  hotspot?: number | null;
  /** Concluído: a pontuação e o FPS médio lidos do `_scores.csv`. */
  pontos?: number | null;
  fpsMedio?: number | null;
  /** Erro ou parada: a frase (sem caminho). */
  motivo?: string;
}

export type EventoPedido =
  | { tipo: 'confirmado' }
  | { tipo: 'recusado' }
  | { tipo: 'leitura'; tempGpu: number | null; hotspot: number | null }
  | { tipo: 'concluido'; pontos: number | null; fpsMedio: number | null }
  | { tipo: 'parado'; parada: Parada }
  | { tipo: 'cancelado' }
  | { tipo: 'erro'; motivo: string };

export function pedidoTerminou(p: PedidoTeste): boolean {
  return TERMINAIS.includes(p.estado);
}

export function novoPedido(id: string, teste: TestePedivel, agora: Date): PedidoTeste {
  const quando = agora.toISOString();
  return { id, teste, estado: 'aguardando-confirmacao', pedidoEm: quando, atualizadoEm: quando };
}

/** A frase da parada, com o valor lido. */
export function textoDaParada(p: Parada): string {
  if (p.motivo === 'log-parado') {
    return `Parado: o log do HWiNFO parou (${p.semLeituraS} s sem linha nova com a temperatura). Sem temperatura não tem como vigiar.`;
  }
  if (p.peloHotspot) {
    return `Parado por temperatura: o hotspot da GPU chegou a ${p.hotspot} °C (o limite é ${LIMITE_HOTSPOT_C} °C).`;
  }
  return `Parado por temperatura: a GPU chegou a ${p.tempGpu} °C (o limite é ${LIMITE_TEMP_GPU_C} °C).`;
}

/**
 * A máquina de estados do pedido. Aguardando: confirmado (rodando), recusado, cancelado ou erro. Rodando:
 * leitura (continua rodando, com a temperatura nova), concluído, parado, cancelado ou erro. Um estado
 * final não muda mais; evento fora de hora: o pedido fica como está.
 */
export function avancarPedido(p: PedidoTeste, e: EventoPedido, agora: Date): PedidoTeste {
  if (pedidoTerminou(p)) return p;
  const atualizadoEm = agora.toISOString();
  if (p.estado === 'aguardando-confirmacao') {
    switch (e.tipo) {
      case 'confirmado':
        return { ...p, estado: 'rodando', atualizadoEm };
      case 'recusado':
        return { ...p, estado: 'recusado', atualizadoEm };
      case 'cancelado':
        return { ...p, estado: 'cancelado', atualizadoEm };
      case 'erro':
        return { ...p, estado: 'erro', motivo: e.motivo, atualizadoEm };
      default:
        return p;
    }
  }
  // Rodando.
  switch (e.tipo) {
    case 'leitura':
      return { ...p, tempGpu: e.tempGpu, hotspot: e.hotspot, atualizadoEm };
    case 'concluido':
      return { ...p, estado: 'concluido', pontos: e.pontos, fpsMedio: e.fpsMedio, atualizadoEm };
    case 'parado':
      return e.parada.motivo === 'temperatura'
        ? {
            ...p,
            estado: 'parado-temperatura',
            tempGpu: e.parada.tempGpu,
            hotspot: e.parada.hotspot,
            motivo: textoDaParada(e.parada),
            atualizadoEm,
          }
        : { ...p, estado: 'parado-log', motivo: textoDaParada(e.parada), atualizadoEm };
    case 'cancelado':
      return { ...p, estado: 'cancelado', atualizadoEm };
    case 'erro':
      return { ...p, estado: 'erro', motivo: e.motivo, atualizadoEm };
    default:
      return p;
  }
}

/* ------------------------------------------------------------------ */
/* O estado que o app manda e as recusas                               */
/* ------------------------------------------------------------------ */

/** O log do HWiNFO visto pelo app: está sendo gravado? E a última temperatura lida. */
export interface EstadoLog {
  /** Arquivo de hoje na pasta do log, atualizado há menos de 15 s. */
  gravando: boolean;
  /** Há quantos segundos o arquivo mais novo mudou (null: nenhum arquivo de hoje). */
  atualizadoHaS: number | null;
  tempGpu: number | null;
  hotspot: number | null;
}

/** A resposta do `estado` pelo pipe. */
export interface EstadoBateriaApp {
  chaveLigada: boolean;
  furmarkInstalado: boolean;
  log: EstadoLog;
  pedido: PedidoTeste | null;
}

export const ERRO_APP_FECHADO = 'Abra o Benchmaxxing no PC pra o Claude pedir testes.';
export const ERRO_CHAVE_DESLIGADA =
  'A pessoa ainda não deixou o Claude pedir testes: no Benchmaxxing, Configurações, cartão "Claude (MCP)", ligue a chave "O Claude pode pedir testes".';
export const ERRO_TESTE_NAO_PEDIVEL =
  'Pelo Claude, o app só roda o FurMark 2 (teste "furmark"). CPU-Z e CrystalDiskMark a pessoa roda: use guia_do_teste pra passar o passo a passo.';
export const ERRO_SEM_FURMARK =
  'O FurMark 2 não está instalado neste PC (o app procura em Arquivos de Programas\\Geeks3D). Peça pra pessoa instalar o FurMark 2.';
export const ERRO_LOG_PARADO =
  'O log do HWiNFO não está sendo gravado (nenhum arquivo de hoje na pasta do log atualizado nos últimos 15 s). Sem o log o teste não começa: é ele que dá a temperatura pra parada. Passo a passo: guia_do_teste com "hwinfo".';
export const ERRO_LOG_SEM_TEMPERATURA =
  'O log do HWiNFO não tem a temperatura da GPU nem o hotspot, e sem temperatura não tem como vigiar o teste. Confira se os sensores da placa de vídeo estão ligados no log.';
export const ERRO_JA_RODANDO = 'Já tem um FurMark rodando. Espere ele terminar (estado_da_bateria) ou cancele (cancelar_teste).';
export const ERRO_AGUARDANDO = 'Já tem um pedido esperando a pessoa clicar em Rodar ou Recusar na janela do app.';
export const ERRO_NADA_PRA_CANCELAR = 'Não há teste pedido pelo Claude em andamento.';
export const ERRO_FURMARK_FALHOU = 'O FurMark fechou sem gravar a pontuação.';
export const ERRO_FURMARK_TEMPO = 'O FurMark passou do tempo limite e foi fechado.';
export const ERRO_GPU_QUENTE = `A placa de vídeo já está perto do limite da parada por temperatura (${LIMITE_TEMP_GPU_C} °C, ou ${LIMITE_HOTSPOT_C} °C no hotspot). Espere ela esfriar e peça de novo (estado_da_bateria mostra a temperatura).`;
export const ERRO_OUTRO_TESTE = 'Já tem outro teste rodando no app (a bateria do Blender). Espere ele terminar e peça de novo.';

/**
 * (agente) Quantos °C abaixo dos limites da parada a GPU (e o hotspot) precisa estar pra o teste começar:
 * a placa que já está quente (um jogo, um FurMark que acabou de rodar) nem começa.
 */
export const MARGEM_PARTIDA_C = 5;

/** As únicas frases de erro que o app manda pelo pipe (o servidor MCP troca qualquer outra por `ERRO_INTERNO_PONTE`). */
const FRASES_ERRO_PONTE: readonly string[] = [
  ERRO_PEDIDO_QUEBRADO,
  ERRO_PEDIDO_GRANDE,
  ERRO_TOKEN,
  ERRO_ACAO_DESCONHECIDA,
  ERRO_INTERNO_PONTE,
  ERRO_PONTE_OCUPADA,
  ERRO_TESTE_NAO_PEDIVEL,
  ERRO_CHAVE_DESLIGADA,
  ERRO_AGUARDANDO,
  ERRO_JA_RODANDO,
  ERRO_SEM_FURMARK,
  ERRO_LOG_PARADO,
  ERRO_LOG_SEM_TEMPERATURA,
  ERRO_GPU_QUENTE,
  ERRO_OUTRO_TESTE,
  ERRO_NADA_PRA_CANCELAR,
];

/** As frases fixas do motivo de um pedido que deu erro (o resto do motivo o servidor MCP remonta pelos números). */
const FRASES_MOTIVO_ERRO: readonly string[] = [
  ERRO_CHAVE_DESLIGADA,
  ERRO_AGUARDANDO,
  ERRO_JA_RODANDO,
  ERRO_SEM_FURMARK,
  ERRO_LOG_PARADO,
  ERRO_LOG_SEM_TEMPERATURA,
  ERRO_GPU_QUENTE,
  ERRO_OUTRO_TESTE,
  ERRO_FURMARK_FALHOU,
  ERRO_FURMARK_TEMPO,
];

/** O erro que veio do pipe, se é uma das frases fixas do app; senão `ERRO_INTERNO_PONTE`. */
export function fraseDeErroConhecida(v: unknown): string {
  return typeof v === 'string' && FRASES_ERRO_PONTE.includes(v) ? v : ERRO_INTERNO_PONTE;
}

/** A frase do estado do pedido, pro Claude. */
const SITUACAO: Readonly<Record<EstadoPedido, string>> = {
  'aguardando-confirmacao': 'Esperando a pessoa clicar em Rodar ou Recusar na janela do Benchmaxxing.',
  recusado: 'A pessoa recusou na janela do app. Nada rodou.',
  rodando: 'O FurMark 2 está rodando (60 s em tela cheia, uns 2 minutos com a abertura). Veja o estado de novo daqui a pouco.',
  concluido:
    'Concluído: a pontuação foi lida do _scores.csv do FurMark. Nada foi salvo como rodada: a pessoa salva na Nova rodada do app.',
  'parado-temperatura': 'O app fechou o FurMark por temperatura.',
  'parado-log': 'O app fechou o FurMark porque o log do HWiNFO parou.',
  cancelado: 'Cancelado.',
  erro: 'Deu erro.',
};

function numeroOuNull(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

const ID_PEDIDO = /^[A-Za-z0-9-]{1,64}$/;
const DATA_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const PARADA_LOG = /^Parado: o log do HWiNFO parou \((\d{1,6}) s sem linha nova com a temperatura\)\./;

/**
 * O motivo do pedido como o servidor MCP repassa: nunca o texto que veio do pipe. Erro: só uma das frases
 * fixas; parado por temperatura: remontado pelos números; log parado: remontado pelos segundos. O resto
 * fica sem motivo (vale a frase fixa do estado).
 */
function motivoRemontado(estado: EstadoPedido, motivo: unknown, tempGpu: number | null, hotspot: number | null): string | undefined {
  if (typeof motivo !== 'string') return undefined;
  if (estado === 'erro') return FRASES_MOTIVO_ERRO.includes(motivo) ? motivo : undefined;
  if (estado === 'parado-temperatura') {
    const gpu = tempGpu !== null && tempGpu >= LIMITE_TEMP_GPU_C;
    const quente = hotspot !== null && hotspot >= LIMITE_HOTSPOT_C;
    return gpu || quente ? textoDaParada({ motivo: 'temperatura', tempGpu, hotspot, peloHotspot: !gpu }) : undefined;
  }
  if (estado === 'parado-log') {
    const segundos = PARADA_LOG.exec(motivo)?.[1];
    return segundos === undefined ? undefined : textoDaParada({ motivo: 'log-parado', semLeituraS: Number(segundos) });
  }
  return undefined;
}

/**
 * A resposta do `pedir` e do `cancelar` que veio do app, conferida: só `{ pedido, estado }` com o id e o
 * estado na forma (um objeto novo; o resto que veio fica de fora). null: sem a forma.
 */
export function conferirRespostaPedido(v: unknown): { pedido: string; estado: EstadoPedido } | null {
  if (!ehObjeto(v) || typeof v.pedido !== 'string' || !ID_PEDIDO.test(v.pedido)) return null;
  if (typeof v.estado !== 'string' || !(ESTADOS_PEDIDO as readonly string[]).includes(v.estado)) return null;
  return { pedido: v.pedido, estado: v.estado as EstadoPedido };
}

/** O pedido que veio do app, conferido (o servidor MCP não confia na forma). */
export function conferirPedidoTeste(v: unknown): PedidoTeste | null {
  if (!ehObjeto(v)) return null;
  if (typeof v.id !== 'string' || !ID_PEDIDO.test(v.id) || !ehTestePedivel(v.teste)) return null;
  if (typeof v.estado !== 'string' || !(ESTADOS_PEDIDO as readonly string[]).includes(v.estado)) return null;
  if (typeof v.pedidoEm !== 'string' || !DATA_ISO.test(v.pedidoEm)) return null;
  if (typeof v.atualizadoEm !== 'string' || !DATA_ISO.test(v.atualizadoEm)) return null;
  const p: PedidoTeste = {
    id: v.id,
    teste: v.teste,
    estado: v.estado as EstadoPedido,
    pedidoEm: v.pedidoEm,
    atualizadoEm: v.atualizadoEm,
  };
  if (v.tempGpu !== undefined) p.tempGpu = numeroOuNull(v.tempGpu);
  if (v.hotspot !== undefined) p.hotspot = numeroOuNull(v.hotspot);
  if (v.pontos !== undefined) p.pontos = numeroOuNull(v.pontos);
  if (v.fpsMedio !== undefined) p.fpsMedio = numeroOuNull(v.fpsMedio);
  const motivo = motivoRemontado(p.estado, v.motivo, p.tempGpu ?? null, p.hotspot ?? null);
  if (motivo !== undefined) p.motivo = motivo;
  return p;
}

/** O estado que veio do app, conferido; null se não tem a forma. */
export function conferirEstadoBateria(v: unknown): EstadoBateriaApp | null {
  if (!ehObjeto(v) || !ehObjeto(v.log)) return null;
  if (typeof v.chaveLigada !== 'boolean' || typeof v.furmarkInstalado !== 'boolean') return null;
  const log = v.log;
  return {
    chaveLigada: v.chaveLigada,
    furmarkInstalado: v.furmarkInstalado,
    log: {
      gravando: log.gravando === true,
      atualizadoHaS: numeroOuNull(log.atualizadoHaS),
      tempGpu: numeroOuNull(log.tempGpu),
      hotspot: numeroOuNull(log.hotspot),
    },
    pedido: v.pedido === null || v.pedido === undefined ? null : conferirPedidoTeste(v.pedido),
  };
}

/** A GPU já está a menos de `MARGEM_PARTIDA_C` dos limites da parada (ou acima deles)? */
export function gpuQuenteDemais(l: LeituraTemperatura): boolean {
  return (
    (l.tempGpu !== null && l.tempGpu >= LIMITE_TEMP_GPU_C - MARGEM_PARTIDA_C) ||
    (l.hotspot !== null && l.hotspot >= LIMITE_HOTSPOT_C - MARGEM_PARTIDA_C)
  );
}

/**
 * Por que o pedido não pode começar agora (a primeira recusa, na ordem: chave, outro teste (FurMark, ou
 * a bateria do Blender), FurMark instalado, log do HWiNFO vivo e com temperatura, a GPU longe dos limites
 * da parada); null = pode.
 */
export function motivoDaRecusa(e: {
  chaveLigada: boolean;
  pedidoEmAndamento: PedidoTeste | null;
  furmarkOcupado: boolean;
  /** A bateria do Blender rodando pelo app (também carrega a GPU). */
  outroTesteRodando?: boolean;
  furmarkInstalado: boolean;
  log: EstadoLog;
}): string | null {
  if (!e.chaveLigada) return ERRO_CHAVE_DESLIGADA;
  if (e.pedidoEmAndamento?.estado === 'aguardando-confirmacao') return ERRO_AGUARDANDO;
  if (e.pedidoEmAndamento?.estado === 'rodando' || e.furmarkOcupado) return ERRO_JA_RODANDO;
  if (e.outroTesteRodando === true) return ERRO_OUTRO_TESTE;
  if (!e.furmarkInstalado) return ERRO_SEM_FURMARK;
  if (!e.log.gravando) return ERRO_LOG_PARADO;
  if (!temTemperatura(e.log)) return ERRO_LOG_SEM_TEMPERATURA;
  if (gpuQuenteDemais(e.log)) return ERRO_GPU_QUENTE;
  return null;
}

/** O pedido como o Claude lê. */
export function pedidoParaClaude(p: PedidoTeste) {
  return {
    id: p.id,
    teste: 'FurMark 2',
    estado: p.estado,
    situacao: p.motivo && (p.estado === 'erro' || p.estado.startsWith('parado')) ? p.motivo : SITUACAO[p.estado],
    pedidoEm: p.pedidoEm,
    atualizadoEm: p.atualizadoEm,
    ...(p.tempGpu !== undefined ? { temperaturaGpuC: p.tempGpu } : {}),
    ...(p.hotspot !== undefined ? { hotspotGpuC: p.hotspot } : {}),
    ...(p.estado === 'concluido' ? { pontos: p.pontos ?? null, fpsMedio: p.fpsMedio ?? null } : {}),
  };
}

/** Os limites da parada, como o Claude lê. */
const PARADA_PARA_CLAUDE = {
  temperaturaGpuC: LIMITE_TEMP_GPU_C,
  hotspotGpuC: LIMITE_HOTSPOT_C,
  logParadoS: LOG_PARADO_MS / 1000,
  leituraDoLogACadaS: INTERVALO_VIGIA_MS / 1000,
};

/**
 * `estado_da_bateria`: o app aberto? (null = fechado, com a frase de abrir o app), a chave, o FurMark 2,
 * o log do HWiNFO com a última temperatura, o pedido em andamento e a lista fixa de testes.
 */
export function estadoParaClaude(e: EstadoBateriaApp | null) {
  if (!e) return { appAberto: false, aviso: ERRO_APP_FECHADO, testes: LISTA_DE_TESTES };
  return {
    appAberto: true,
    claudePodePedirTestes: e.chaveLigada,
    ...(e.chaveLigada ? {} : { comoLigar: ERRO_CHAVE_DESLIGADA }),
    furmark2Instalado: e.furmarkInstalado,
    logDoHwinfo: {
      gravando: e.log.gravando,
      atualizadoHaSegundos: e.log.atualizadoHaS,
      temperaturaGpuC: e.log.tempGpu,
      hotspotGpuC: e.log.hotspot,
      ...(e.log.gravando ? {} : { aviso: ERRO_LOG_PARADO }),
    },
    pedido: e.pedido ? pedidoParaClaude(e.pedido) : null,
    testes: LISTA_DE_TESTES,
    paradaPorTemperatura: PARADA_PARA_CLAUDE,
  };
}
