/**
 * v1.4.0: o lado do app do MCP local. Grava o resumo que o servidor MCP lê (`userData/mcp/resumo.json`,
 * nome novo, fora dos formatos congelados da 1.0) e diz onde ficam o servidor e a extensão .mcpb.
 * Sem `import` de 'electron', pra rodar no Vitest: o main.ts passa o userData, o banco e as pastas.
 */
import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { ARQUIVO_RESUMO_MCP, montarResumoMcp, PASTA_MCP } from '../src/domain/mcp/resumo';
import type { Perfil, Rodada } from '../src/domain/tipos';
import { lerPerfil } from './banco';
import { listarRodadas } from './rodadas';

/** O nome da extensão e a pasta do servidor dentro do `resources/` do app (o `extraResource` do Forge). */
export const ARQUIVO_EXTENSAO_MCP = 'benchmaxxing.mcpb';
export const PASTA_SERVIDOR_MCP = 'server';
export const ARQUIVO_SERVIDOR_MCP = 'index.cjs';

/**
 * O texto do resumo, com o perfil e as rodadas de agora (lido na hora, de uma vez: quem grava depois grava
 * esta foto). O perfil vem do banco ou, sem banco, o da memória (`perfil`); as rodadas, só do banco.
 */
export function textoResumoMcp(db: DatabaseSync | null, versaoApp: string, perfil?: Perfil | null, agora: Date = new Date()): string {
  const doBanco = db ? lerPerfil(db) : null;
  const rodadas: Rodada[] = db ? listarRodadas(db) : [];
  return `${JSON.stringify(montarResumoMcp(perfil ?? doBanco, rodadas, versaoApp, agora))}\n`;
}

/**
 * (agente) As esperas entre as tentativas de trocar o resumo, em ms. No Windows o `rename` por cima falha
 * por um instante (EPERM, EACCES, EBUSY) quando outro programa está com o arquivo aberto: o próprio
 * servidor lendo, o antivírus ou o indexador (o graceful-fs tenta de novo pelo mesmo motivo).
 */
export const ESPERAS_TROCA_MS: readonly number[] = [50, 100, 200, 350, 500];

const PRESO_POR_OUTRO = new Set(['EPERM', 'EACCES', 'EBUSY']);

function presoPorOutro(erro: unknown): boolean {
  const codigo = (erro as { code?: unknown } | null)?.code;
  return typeof codigo === 'string' && PRESO_POR_OUTRO.has(codigo);
}

function esperar(ms: number): Promise<void> {
  return new Promise((pronto) => setTimeout(pronto, ms));
}

/**
 * Grava o resumo de forma atômica: um arquivo temporário na mesma pasta e o `rename` por cima (o
 * servidor nunca lê um resumo pela metade). Cria a pasta `mcp/` se faltar. Arquivo preso por outro
 * programa: tenta de novo depois de cada espera (sem travar o processo principal). Se não trocar de jeito
 * nenhum, apaga o resumo velho (quando dá) e lança: o servidor diz que não tem resumo em vez de mostrar
 * dados que já mudaram (uma rodada excluída, por exemplo). Quem chama registra a falha no log.
 */
export async function gravarResumoMcp(
  userData: string,
  texto: string,
  esperas: readonly number[] = ESPERAS_TROCA_MS,
): Promise<string> {
  const pasta = path.join(userData, PASTA_MCP);
  fs.mkdirSync(pasta, { recursive: true });
  const destino = path.join(pasta, ARQUIVO_RESUMO_MCP);
  const temporario = path.join(pasta, `${ARQUIVO_RESUMO_MCP}.${process.pid}.tmp`);
  try {
    fs.writeFileSync(temporario, texto, { encoding: 'utf8' });
    for (let tentativa = 0; ; tentativa++) {
      try {
        fs.renameSync(temporario, destino);
        return destino;
      } catch (erro) {
        const espera = esperas[tentativa];
        if (espera === undefined || !presoPorOutro(erro)) throw erro;
        await esperar(espera);
      }
    }
  } catch (erro) {
    fs.rmSync(temporario, { force: true });
    try {
      // Só um arquivo: um destino que virou pasta fica como está.
      if (ehArquivo(destino)) fs.rmSync(destino, { force: true });
    } catch {
      // Preso sem permissão de apagar: fica o velho até a próxima gravação.
    }
    throw erro;
  }
}

/** Onde ficam o servidor MCP e a extensão: no app empacotado, `resources/`; no dev, `out-mcp/`. */
export interface CaminhosMcp {
  extensao: string;
  servidor: string;
}

export function caminhosMcp(pastaBase: string): CaminhosMcp {
  return {
    extensao: path.join(pastaBase, ARQUIVO_EXTENSAO_MCP),
    servidor: path.join(pastaBase, PASTA_SERVIDOR_MCP, ARQUIVO_SERVIDOR_MCP),
  };
}

/** É um arquivo de verdade (não pasta nem link)? */
export function ehArquivo(caminho: string): boolean {
  try {
    return fs.lstatSync(caminho).isFile();
  } catch {
    return false;
  }
}

/**
 * O comando do Claude Code pro servidor (precisa de Node instalado no PC). `pastaDados`: só no dev, onde
 * os dados ficam em outra pasta (`Benchmaxxing-dev`); no app empacotado o servidor acha sozinho.
 * `aspas`: duplas (o padrão, vale no cmd, no PowerShell e no bash) ou simples, a forma do PowerShell pra
 * caminho com `$` ou crase (o `'` do caminho vira `''`).
 */
export function comandoClaudeCode(servidor: string, pastaDados?: string, aspas: 'duplas' | 'simples' = 'duplas'): string {
  const citar = (p: string) => (aspas === 'duplas' ? `"${p}"` : `'${p.replace(/'/g, "''")}'`);
  const dados = pastaDados ? ` --dados ${citar(pastaDados)}` : '';
  return `claude mcp add --transport stdio benchmaxxing -- node ${citar(servidor)}${dados}`;
}

/**
 * O que o terminal troca dentro das aspas duplas: `$` e a crase (PowerShell e bash) e `%` (cmd). Um
 * caminho com eles (ex.: a conta "Ana$Lima") vira outro caminho se colado como está.
 */
const TROCADO_NAS_ASPAS = /[$`%]/;

/**
 * O que o `mcp:info` devolve pra tela: se o servidor e a extensão existem e o comando do Claude Code;
 * `comandoPowerShell`, só quando o caminho tem `$`, crase ou `%`: a forma com aspas simples, pra colar no
 * PowerShell.
 */
export interface InfoMcp {
  extensao: boolean;
  servidor: boolean;
  comando: string | null;
  comandoPowerShell: string | null;
}

export function infoMcp(caminhos: CaminhosMcp, pastaDados?: string): InfoMcp {
  const servidor = ehArquivo(caminhos.servidor);
  const trocado = [caminhos.servidor, pastaDados ?? ''].some((p) => TROCADO_NAS_ASPAS.test(p));
  return {
    extensao: ehArquivo(caminhos.extensao),
    servidor,
    comando: servidor ? comandoClaudeCode(caminhos.servidor, pastaDados) : null,
    comandoPowerShell: servidor && trocado ? comandoClaudeCode(caminhos.servidor, pastaDados, 'simples') : null,
  };
}
