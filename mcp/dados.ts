/**
 * v1.4.0: onde o servidor MCP acha o resumo do app e a leitura do arquivo (Node puro, sem Electron).
 * Só lê: nada aqui grava, apaga nem abre rede.
 */
import fs from 'node:fs';
import path from 'node:path';
import { ARQUIVO_RESUMO_MCP, ERRO_SEM_RESUMO, lerResumoMcp, PASTA_MCP, type LeituraResumoMcp } from '../src/domain/mcp/resumo';

/** O nome da pasta do app empacotado dentro do %APPDATA% (o `productName` do package.json). */
export const PASTA_DO_APP = 'Benchmaxxing';

/** O resumo do app passa disto: não é dele (o app grava poucos KB por rodada). */
export const LIMITE_RESUMO_BYTES = 32 * 1024 * 1024;

/**
 * A pasta dos dados do app: `--dados <pasta>` (ou `--dados=<pasta>`), senão a variável
 * `BENCHMAXXING_DADOS`, senão `%APPDATA%\Benchmaxxing` (sem `APPDATA`: `<home>\AppData\Roaming`).
 */
export function pastaDosDados(argv: readonly string[], env: Readonly<Record<string, string | undefined>>, home: string): string {
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--dados') {
      const valor = argv[i + 1];
      if (valor && valor.trim() !== '') return path.resolve(valor);
    } else if (arg?.startsWith('--dados=')) {
      const valor = arg.slice('--dados='.length);
      if (valor.trim() !== '') return path.resolve(valor);
    }
  }
  const daVariavel = env.BENCHMAXXING_DADOS;
  if (daVariavel && daVariavel.trim() !== '') return path.resolve(daVariavel);
  const appData = env.APPDATA && env.APPDATA.trim() !== '' ? env.APPDATA : path.join(home, 'AppData', 'Roaming');
  return path.join(appData, PASTA_DO_APP);
}

/** O caminho do resumo dentro da pasta dos dados: `<pasta>\mcp\resumo.json`. */
export function caminhoDoResumo(pastaDados: string): string {
  return path.join(pastaDados, PASTA_MCP, ARQUIVO_RESUMO_MCP);
}

/**
 * Lê o resumo de novo a cada chamada (sempre o mais novo que o app gravou). Sem o arquivo: a frase de
 * "abra o app uma vez"; grande demais ou ilegível: a frase do resumo quebrado. Nunca diz o caminho.
 */
export function lerResumoDaPasta(pastaDados: string): LeituraResumoMcp {
  const caminho = caminhoDoResumo(pastaDados);
  let texto: string;
  try {
    const info = fs.statSync(caminho);
    if (!info.isFile()) return { ok: false, erro: ERRO_SEM_RESUMO };
    if (info.size > LIMITE_RESUMO_BYTES) return lerResumoMcp('');
    texto = fs.readFileSync(caminho, 'utf8');
  } catch {
    return { ok: false, erro: ERRO_SEM_RESUMO };
  }
  // O BOM, se alguém salvou o arquivo num editor.
  return lerResumoMcp(texto.replace(/^\uFEFF/, ''));
}
