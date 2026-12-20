/**
 * v1.4.0: o resumo que o app grava pro servidor MCP (`userData/mcp/resumo.json`, nome novo, fora dos
 * formatos congelados da 1.0): o perfil e as rodadas, já conferidos, num JSON só. O servidor MCP lê
 * este arquivo a cada chamada (nunca abre o SQLite). Funções puras: sem fs, sem Electron, sem DOM; o
 * processo principal monta (`montarResumoMcp`) e o servidor lê (`lerResumoMcp`).
 */
import { ehObjeto, ehListaDensa, migrarPerfil } from '../perfil';
import { ehRodada } from '../rodada';
import type { MedicaoJogo, Perfil, ResultadoBench, Rodada } from '../tipos';

/** Versão do formato do resumo do MCP. */
export const VERSAO_RESUMO_MCP = 1;

/** A pasta do resumo dentro do `userData` e o nome do arquivo: `mcp/resumo.json`. */
export const PASTA_MCP = 'mcp';
export const ARQUIVO_RESUMO_MCP = 'resumo.json';

/** O que o servidor responde quando o resumo ainda não existe (o app nunca abriu neste PC). */
export const ERRO_SEM_RESUMO = 'Abra o Benchmaxxing uma vez no PC para o Claude ver os dados.';
export const ERRO_RESUMO_QUEBRADO =
  'O resumo do Benchmaxxing está ilegível. Abra o app de novo (ele grava o resumo ao abrir) e tente outra vez.';
export const ERRO_RESUMO_VERSAO =
  'O resumo foi gravado por outra versão do Benchmaxxing. Atualize o app e a extensão do Claude para a mesma versão.';

export interface ResumoMcp {
  versao: 1;
  /** A versão do app que gravou ("1.4.0"). */
  app: string;
  /** Quando o app gravou (ISO). */
  geradoEm: string;
  /** O perfil conferido (`migrarPerfil`), sem a pasta do log; null antes da boas-vindas ou se não passou. */
  perfil: Perfil | null;
  /** As rodadas salvas que passam no `ehRodada`, sem nomes de arquivo nem a série do HWiNFO. */
  rodadas: Rodada[];
}

/** Um resultado sem o nome do arquivo, a série nem os trechos do log (o MCP só usa os números). */
function resultadoSemArquivo(r: ResultadoBench): ResultadoBench {
  const copia: ResultadoBench = { ...r };
  delete copia.arquivo;
  delete copia.serie;
  delete copia.trechos;
  return copia;
}

function medicaoSemArquivo(m: MedicaoJogo): MedicaoJogo {
  const copia: MedicaoJogo = { ...m };
  delete copia.arquivo;
  return copia;
}

/** A rodada como vai pro resumo: sem nomes de arquivo, série do HWiNFO, trechos e as dicas guardadas. */
export function rodadaParaResumo(r: Rodada): Rodada {
  const copia: Rodada = {
    ...r,
    resultados: r.resultados.map(resultadoSemArquivo),
    ...(r.jogos ? { jogos: r.jogos.map(medicaoSemArquivo) } : {}),
  };
  delete copia.dicasIa;
  return copia;
}

/** O perfil como vai pro resumo: sem a `preparacao` (tem o caminho da pasta do log). */
export function perfilParaResumo(p: Perfil): Perfil {
  const copia: Perfil = { ...p };
  delete copia.preparacao;
  return copia;
}

/**
 * v1.4.0: o resumo que o processo principal grava. Só o perfil e as rodadas que passam na conferência
 * (as mesmas funções da leitura), sem caminhos nem nomes de arquivo.
 */
export function montarResumoMcp(perfil: Perfil | null, rodadas: readonly Rodada[], app: string, agora: Date): ResumoMcp {
  const conferido = perfil ? migrarPerfil(perfil) : null;
  return {
    versao: VERSAO_RESUMO_MCP,
    app,
    geradoEm: agora.toISOString(),
    perfil: conferido ? perfilParaResumo(conferido) : null,
    rodadas: rodadas.filter(ehRodada).map(rodadaParaResumo),
  };
}

export type LeituraResumoMcp = { ok: true; resumo: ResumoMcp } | { ok: false; erro: string };

/**
 * v1.4.0: lê o texto do `resumo.json`. JSON quebrado ou sem a forma de cima: erro legível. Versão
 * desconhecida: erro (o app e a extensão de versões diferentes). Perfil que não passa no `migrarPerfil`:
 * vira null (as ferramentas usam as peças das rodadas). Rodada que não passa no `ehRodada`: fica de fora.
 */
export function lerResumoMcp(texto: string): LeituraResumoMcp {
  let dado: unknown;
  try {
    dado = JSON.parse(texto);
  } catch {
    return { ok: false, erro: ERRO_RESUMO_QUEBRADO };
  }
  if (!ehObjeto(dado)) return { ok: false, erro: ERRO_RESUMO_QUEBRADO };
  if (dado.versao !== VERSAO_RESUMO_MCP) return { ok: false, erro: ERRO_RESUMO_VERSAO };
  if (!ehListaDensa(dado.rodadas)) return { ok: false, erro: ERRO_RESUMO_QUEBRADO };
  const app = typeof dado.app === 'string' ? dado.app.slice(0, 40) : '';
  const geradoEm = typeof dado.geradoEm === 'string' && !Number.isNaN(Date.parse(dado.geradoEm)) ? dado.geradoEm : '';
  return {
    ok: true,
    resumo: {
      versao: VERSAO_RESUMO_MCP,
      app,
      geradoEm,
      perfil: migrarPerfil(dado.perfil),
      rodadas: dado.rodadas.filter(ehRodada),
    },
  };
}
