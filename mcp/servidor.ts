/**
 * v1.4.0: o servidor MCP do Benchmaxxing (Node puro, sem Electron), por stdio, pro Claude Desktop (a
 * extensão .mcpb) e pro Claude Code. Só leitura: a cada chamada lê o `mcp/resumo.json` que o app grava
 * no userData (nunca o SQLite), confere com as mesmas funções do app e responde com as ferramentas de
 * `src/domain/mcp`. Nada de rede, nada de escrita. O stdout é do protocolo: o log vai pro stderr, sem
 * caminhos.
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
import { lerResumoDaPasta, pastaDosDados } from './dados';

/** Todas as ferramentas só leem o resumo do PC: nada muda, nada sai pra internet. */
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

async function iniciar(): Promise<void> {
  const transporte = new StdioServerTransport();
  await servidor.connect(transporte);
  process.stderr.write(`benchmaxxing-mcp ${__VERSAO__}: pronto (só leitura)\n`);
}

iniciar().catch((erro: unknown) => {
  process.stderr.write(`benchmaxxing-mcp: não iniciou (${erro instanceof Error ? erro.name : 'erro'})\n`);
  process.exit(1);
});
