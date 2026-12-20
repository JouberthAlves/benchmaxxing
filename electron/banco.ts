/**
 * Banco local do app de desktop (v0.6.0): SQLite pelo `node:sqlite` do Electron, sem módulo nativo.
 * v0.7.0: migração 2, a tabela das rodadas (ler e gravar as rodadas fica em rodadas.ts).
 * Sem `import` de 'electron', pra rodar no Vitest (o Node do sistema também tem `node:sqlite`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { limparAvisosDispensados, limparSpecsPerfil, migrarPerfil, VERSAO_PERFIL } from '../src/domain/perfil';
import type { Perfil, Preparacao } from '../src/domain/tipos';

/**
 * v1.0.0: onde o banco fica, dentro do `userData`: `dados/benchmaxxing.db`. Congelado (formatos.test.ts):
 * trocar o nome abre um banco novo e vazio, e o perfil e as rodadas da pessoa ficam pra trás.
 */
export const PASTA_BANCO = 'dados';
export const ARQUIVO_BANCO = 'benchmaxxing.db';

/**
 * Migrações em ordem: a de índice i leva o banco à versão i + 1 (`PRAGMA user_version`).
 * v1.0.0: exportada pro teste dos formatos congelados (formatos.test.ts): migração que já saiu nunca
 * muda (o texto de cada uma tem hash fixo); mudança no banco é sempre uma migração nova no fim.
 */
export const MIGRACOES: readonly string[] = [
  // 1: o perfil, uma linha só, como JSON no mesmo formato versionado do navegador.
  `CREATE TABLE perfil (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    dados TEXT NOT NULL,
    atualizado_em TEXT NOT NULL
  )`,
  // 2 (v0.7.0): as rodadas salvas. `dados` = JSON da Rodada; `pasta` = só o nome da pasta, dentro de
  // userData/rodadas (o caminho completo nunca vai pro banco).
  `CREATE TABLE rodadas (
    id TEXT PRIMARY KEY,
    data TEXT NOT NULL,
    nome TEXT NOT NULL,
    pasta TEXT NOT NULL,
    completa INTEGER NOT NULL,
    dados TEXT NOT NULL,
    criada_em TEXT NOT NULL
  );
  CREATE INDEX rodadas_por_data ON rodadas (data)`,
];

/** Versão mais nova do banco que este app conhece. */
export const VERSAO_BANCO = MIGRACOES.length;

/** Resultado de `migrar`: `banco-mais-novo` = app velho abrindo banco de um app mais novo (não mexe nele). */
export type ResultadoMigracao =
  | { estado: 'ok'; versaoAntes: number; versao: number }
  | { estado: 'banco-mais-novo'; versao: number };

/**
 * Abre (ou cria) o banco e liga as opções. `:memory:` serve pros testes. Banco de um app mais novo
 * (`user_version` maior que a conhecida) não troca de modo do diário: trocar pro WAL grava no arquivo.
 */
export function abrirBanco(caminho: string): DatabaseSync {
  if (caminho !== ':memory:') fs.mkdirSync(path.dirname(caminho), { recursive: true });
  const db = new DatabaseSync(caminho);
  try {
    // A espera vem antes do WAL: trocar o modo do diário pede a trava do arquivo.
    db.exec('PRAGMA busy_timeout = 2000');
    if (versaoDoBanco(db) <= VERSAO_BANCO) db.exec('PRAGMA journal_mode = WAL');
    db.exec('PRAGMA foreign_keys = ON');
  } catch (erro) {
    db.close();
    throw erro;
  }
  return db;
}

/** O `node:sqlite` não tem `transaction()`: BEGIN IMMEDIATE … COMMIT, com ROLLBACK se `fn` falhar. */
export function emTransacao<T>(db: DatabaseSync, fn: () => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const resultado = fn();
    db.exec('COMMIT');
    return resultado;
  } catch (erro) {
    if (db.isTransaction) db.exec('ROLLBACK');
    throw erro;
  }
}

export function versaoDoBanco(db: DatabaseSync): number {
  const linha = db.prepare('PRAGMA user_version').get() as { user_version?: unknown } | undefined;
  return typeof linha?.user_version === 'number' ? linha.user_version : 0;
}

/**
 * Roda as migrações que faltam, cada uma na sua transação, terminando com `PRAGMA user_version = N`.
 * Banco com versão maior que a conhecida não é tocado.
 */
export function migrar(db: DatabaseSync): ResultadoMigracao {
  const versaoAntes = versaoDoBanco(db);
  if (versaoAntes > VERSAO_BANCO) return { estado: 'banco-mais-novo', versao: versaoAntes };
  for (let n = versaoAntes + 1; n <= VERSAO_BANCO; n++) {
    const sql = MIGRACOES[n - 1];
    if (sql === undefined) break;
    emTransacao(db, () => {
      // Confere de novo dentro da trava: outra abertura pode ter migrado no meio do caminho.
      if (versaoDoBanco(db) >= n) return;
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${n}`);
    });
  }
  return { estado: 'ok', versaoAntes, versao: versaoDoBanco(db) };
}

/** Perfil gravado, ou null se não há, se o JSON está quebrado ou se não passa no `migrarPerfil`. */
export function lerPerfil(db: DatabaseSync): Perfil | null {
  const linha = db.prepare('SELECT dados FROM perfil WHERE id = 1').get() as { dados?: unknown } | undefined;
  if (typeof linha?.dados !== 'string') return null;
  try {
    return migrarPerfil(JSON.parse(linha.dados));
  } catch {
    return null;
  }
}

/** Teto do perfil gravado, em caracteres do JSON (um perfil de verdade fica em poucos KB). */
export const LIMITE_PERFIL_BYTES = 256 * 1024;

function limparPreparacao(p: Preparacao): Preparacao {
  return {
    feitos: [...new Set(p.feitos)],
    concluida: p.concluida,
    ...(p.pastaLogHwinfo === undefined ? {} : { pastaLogHwinfo: p.pastaLogHwinfo }),
  };
}

/**
 * Cópia só com os campos do `Perfil`: o `migrarPerfil` confere a forma, mas mantém os campos
 * desconhecidos, e o que vem do renderer não pode levar extras pro banco. Quem chama já conferiu.
 */
export function limparPerfil(perfil: Perfil): Perfil {
  return {
    versao: VERSAO_PERFIL,
    iniciais: perfil.iniciais,
    boasVindasConcluida: perfil.boasVindasConcluida,
    ...(perfil.specsDeExemplo === undefined ? {} : { specsDeExemplo: perfil.specsDeExemplo }),
    ...(perfil.preparacao === undefined ? {} : { preparacao: limparPreparacao(perfil.preparacao) }),
    // v0.10.0: o tema escolhido no Meu PC (sem o campo: o padrão).
    ...(perfil.tema === undefined ? {} : { tema: perfil.tema }),
    // v0.12.0: a bateria escolhida em Configurações (sem o campo: a Clássica).
    ...(perfil.bateria === undefined ? {} : { bateria: perfil.bateria }),
    // v0.14.0: os avisos da classe B dispensados neste PC.
    ...(perfil.avisosDispensados === undefined
      ? {}
      : { avisosDispensados: limparAvisosDispensados(perfil.avisosDispensados) }),
    // v0.15.0: a IA escolhida pras dicas (sem o campo: a Anthropic).
    ...(perfil.provedorIa === undefined ? {} : { provedorIa: perfil.provedorIa }),
    // v1.5.0: a chave "O Claude pode pedir testes" (sem o campo: desligada).
    ...(perfil.claudePodePedirTestes === undefined ? {} : { claudePodePedirTestes: perfil.claudePodePedirTestes }),
    jogos: perfil.jogos.map(({ id, nome, resolucao, preset, trecho }) => ({ id, nome, resolucao, preset, trecho })),
    // v0.9.0: as peças levam o `baseId` (limparSpecsPerfil copia).
    specs: limparSpecsPerfil(perfil.specs),
  };
}

/** Grava o perfil (upsert da linha única), só com os campos do `Perfil`. Quem chama já conferiu com `migrarPerfil`. */
export function salvarPerfil(db: DatabaseSync, perfil: Perfil): void {
  const dados = JSON.stringify(limparPerfil(perfil));
  db.prepare(
    `INSERT INTO perfil (id, dados, atualizado_em) VALUES (1, ?, ?)
     ON CONFLICT (id) DO UPDATE SET dados = excluded.dados, atualizado_em = excluded.atualizado_em`,
  ).run(dados, new Date().toISOString());
}
