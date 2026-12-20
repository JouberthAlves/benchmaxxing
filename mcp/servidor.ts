/**
 * v1.4.0: o servidor MCP do Benchmaxxing (Node puro, sem Electron), por stdio, pro Claude Desktop (a
 * extensão .mcpb) e pro Claude Code. Só leitura: a cada chamada lê o `mcp/resumo.json` que o app grava
 * no userData (nunca o SQLite), confere com as mesmas funções do app e responde com as ferramentas de
 * `src/domain/mcp`. Nada de rede, nada de escrita. O stdout é do protocolo: o log vai pro stderr, sem
 * caminhos.
 * v1.5.0: o MCP que conduz a bateria (`bateria.ts`): `estado_da_bateria`, `pedir_teste`, `cancelar_teste`
 * e `guia_do_teste`. O servidor continua sem rodar programa nem gravar arquivo: as ações vão pelo named
 * pipe local do app aberto (`ponte.ts`), que pergunta à pessoa a cada teste e roda só o FurMark 2.
 */
import os from 'node:os';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import * as z from 'zod';
import {
  compararRodadas,
  detalhesDaRodada,
  ERRO_LIMITE,
  ERRO_TIPO_PECA,
  LIMITE_MAXIMO,
  listarRodadas,
  pecasCompativeis,
  resumoDoPc,
  TIPOS_PECA_MCP,
} from '../src/domain/mcp/ferramentas';
import type { ResumoMcp } from '../src/domain/mcp/resumo';
import { TESTES_GUIADOS, TESTES_PEDIVEIS } from '../src/domain/mcp/bateria';
import { cancelarTeste, estadoDaBateria, guiaDoTesteNaPasta, pedirTeste, type FimFerramentaBateria } from './bateria';
import { lerResumoDaPasta, pastaDosDados } from './dados';

/** As ferramentas da 1.4.0 só leem o resumo do PC: nada muda, nada sai pra internet. */
const SO_LEITURA = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

const ERRO_INESPERADO = 'O Benchmaxxing não conseguiu montar a resposta. Abra o app de novo e tente outra vez.';

const pasta = pastaDosDados(process.argv.slice(2), process.env, os.homedir());

function texto(t: string, erro = false): CallToolResult {
  return erro ? { content: [{ type: 'text', text: t }], isError: true } : { content: [{ type: 'text', text: t }] };
}

/** Lê o resumo mais novo e roda a ferramenta; o erro (do resumo ou da ferramenta) volta como texto legível. */
function responder(
  nome: string,
  ferramenta: (resumo: ResumoMcp) => { ok: true; dados: unknown } | { ok: false; erro: string },
): CallToolResult {
  try {
    const lido = lerResumoDaPasta(pasta);
    if (!lido.ok) return texto(lido.erro, true);
    const fim = ferramenta(lido.resumo);
    return fim.ok ? texto(JSON.stringify(fim.dados, null, 2)) : texto(fim.erro, true);
  } catch (erro) {
    // Só o nome da ferramenta e o tipo do erro (a mensagem pode trazer caminho do disco).
    process.stderr.write(`benchmaxxing-mcp: ${nome} falhou (${erro instanceof Error ? erro.name : 'erro'})\n`);
    return texto(ERRO_INESPERADO, true);
  }
}

const servidor = new McpServer({ name: 'benchmaxxing', title: 'Benchmaxxing', version: __VERSAO__ });

servidor.registerTool(
  'resumo_do_pc',
  {
    title: 'Resumo do PC',
    description:
      'As peças do PC, a nota atual do Benchmaxxing (0 a 10.000, a da última rodada da bateria escolhida, como no Ranking), a nota de cada item com peso e selo, a posição no placar, quantas rodadas e a data da última.',
    annotations: { title: 'Resumo do PC', ...SO_LEITURA },
  },
  () => responder('resumo_do_pc', resumoDoPc),
);

servidor.registerTool(
  'listar_rodadas',
  {
    title: 'Listar rodadas',
    description:
      'As rodadas de benchmark salvas, da mais nova pra mais velha: id, data, nome, bateria (Clássica ou Blender), se está completa, a nota geral e o que mudou desde a anterior.',
    inputSchema: {
      limite: z
        .number()
        .int(ERRO_LIMITE)
        .min(1, ERRO_LIMITE)
        .max(LIMITE_MAXIMO, ERRO_LIMITE)
        .optional()
        .describe('Quantas rodadas, de 1 a 50 (padrão 20).'),
    },
    annotations: { title: 'Listar rodadas', ...SO_LEITURA },
  },
  ({ limite }) => responder('listar_rodadas', (r) => listarRodadas(r, limite)),
);

servidor.registerTool(
  'comparar_rodadas',
  {
    title: 'Comparar rodadas',
    description:
      'Compara duas rodadas (id_a = antes, id_b = depois; sem os ids, a primeira e a última da mesma bateria): cada teste com a variação em %, a nota de cada item e a geral. Rodadas de baterias diferentes saem com o aviso e só o que dá pra comparar.',
    inputSchema: {
      id_a: z.string().min(1).max(64).optional().describe('O id da rodada de antes (listar_rodadas).'),
      id_b: z.string().min(1).max(64).optional().describe('O id da rodada de depois (listar_rodadas).'),
    },
    annotations: { title: 'Comparar rodadas', ...SO_LEITURA },
  },
  ({ id_a, id_b }) => responder('comparar_rodadas', (r) => compararRodadas(r, id_a, id_b)),
);

servidor.registerTool(
  'detalhes_da_rodada',
  {
    title: 'Detalhes da rodada',
    description:
      'Os detalhes de uma rodada (padrão: a mais nova): os números de cada teste, as condições, o que mudou, a nota de cada item, os avisos, as ressalvas e as diferenças pra rodada anterior. É o mesmo contexto das dicas com IA do app.',
    inputSchema: {
      id: z.string().min(1).max(64).optional().describe('O id da rodada (listar_rodadas); sem ele, a mais nova.'),
    },
    annotations: { title: 'Detalhes da rodada', ...SO_LEITURA },
  },
  ({ id }) => responder('detalhes_da_rodada', (r) => detalhesDaRodada(r, id)),
);

servidor.registerTool(
  'pecas_compativeis',
  {
    title: 'Peças compatíveis',
    description:
      'Os candidatos de upgrade da base do Benchmaxxing para este PC (processador do mesmo soquete, placa de vídeo que cabe na fonte, NVMe no lugar de SATA ou HD, RAM em dois pentes), com o motivo e os números da base.',
    inputSchema: {
      tipo: z
        .enum(TIPOS_PECA_MCP, { error: ERRO_TIPO_PECA })
        .optional()
        .describe('Só um tipo de peça: cpu, gpu, ram ou disco.'),
    },
    annotations: { title: 'Peças compatíveis', ...SO_LEITURA },
  },
  ({ tipo }) => responder('pecas_compativeis', (r) => pecasCompativeis(r, tipo)),
);

/* v1.5.0: o MCP que conduz a bateria. */

/** Pede ao app aberto: muda algo no PC (abre a janela de confirmação), sem apagar nada e sem internet. */
const ACAO_NO_APP = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false } as const;
/** Pergunta ao app aberto (ou só monta o texto): nada muda. */
const SO_LEITURA_NO_APP = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;

/** Roda a ferramenta da bateria; o erro inesperado volta como a frase de sempre (sem caminho no log). */
async function responderBateria(nome: string, ferramenta: () => Promise<FimFerramentaBateria> | FimFerramentaBateria): Promise<CallToolResult> {
  try {
    const fim = await ferramenta();
    return texto(fim.texto, fim.erro);
  } catch (erro) {
    process.stderr.write(`benchmaxxing-mcp: ${nome} falhou (${erro instanceof Error ? erro.name : 'erro'})\n`);
    return texto(ERRO_INESPERADO, true);
  }
}

servidor.registerTool(
  'estado_da_bateria',
  {
    title: 'Estado da bateria',
    description:
      'Pergunta ao Benchmaxxing aberto no PC: se a pessoa deixou o Claude pedir testes, se o FurMark 2 está instalado, se o log do HWiNFO está sendo gravado (com a última temperatura da GPU e o hotspot), o pedido em andamento (aguardando confirmação, recusado, rodando com a temperatura atual, concluído com os pontos, parado por temperatura, cancelado ou erro) e a lista fixa de testes: quais o app roda e quais a pessoa roda com o passo a passo.',
    annotations: { title: 'Estado da bateria', ...SO_LEITURA_NO_APP },
  },
  () => responderBateria('estado_da_bateria', () => estadoDaBateria(pasta)),
);

servidor.registerTool(
  'pedir_teste',
  {
    title: 'Pedir teste',
    description:
      'Pede ao Benchmaxxing aberto pra rodar um teste da lista fixa: só o FurMark 2 ("furmark", 60 s em tela cheia, com os argumentos fixos do app). O app confere a chave "O Claude pode pedir testes", o FurMark instalado, o log do HWiNFO sendo gravado e que não há outro teste rodando, e abre uma janela pra pessoa clicar em Rodar ou Recusar. Responde na hora com o id do pedido; acompanhe com estado_da_bateria. Durante o teste o app para o FurMark sozinho se a GPU chegar a 90 °C (hotspot 105 °C) ou se o log parar.',
    inputSchema: {
      teste: z.enum(TESTES_PEDIVEIS).describe('O teste: "furmark" (FurMark 2), o único que o app roda pelo Claude.'),
    },
    annotations: { title: 'Pedir teste', ...ACAO_NO_APP },
  },
  ({ teste }) => responderBateria('pedir_teste', () => pedirTeste(pasta, teste)),
);

servidor.registerTool(
  'cancelar_teste',
  {
    title: 'Cancelar teste',
    description:
      'Cancela o teste pedido pelo Claude: fecha a janela de confirmação, ou fecha o FurMark 2 que está rodando (como o botão Cancelar do app).',
    annotations: { title: 'Cancelar teste', ...ACAO_NO_APP },
  },
  () => responderBateria('cancelar_teste', () => cancelarTeste(pasta)),
);

servidor.registerTool(
  'guia_do_teste',
  {
    title: 'Guia do teste',
    description:
      'O passo a passo fixo do Benchmaxxing pra pessoa rodar um teste guiado (o app não abre estes programas): CPU-Z, CrystalDiskMark ou o log do HWiNFO, com as opções e a versão que precisam ser iguais entre rodadas.',
    inputSchema: {
      teste: z.enum(TESTES_GUIADOS).describe('O teste: "cpuz", "crystaldiskmark" ou "hwinfo".'),
    },
    annotations: { title: 'Guia do teste', ...SO_LEITURA },
  },
  ({ teste }) => responderBateria('guia_do_teste', () => guiaDoTesteNaPasta(pasta, teste)),
);

async function iniciar(): Promise<void> {
  const transporte = new StdioServerTransport();
  await servidor.connect(transporte);
  process.stderr.write(`benchmaxxing-mcp ${__VERSAO__}: pronto\n`);
}

iniciar().catch((erro: unknown) => {
  process.stderr.write(`benchmaxxing-mcp: não iniciou (${erro instanceof Error ? erro.name : 'erro'})\n`);
  process.exit(1);
});
