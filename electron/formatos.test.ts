/**
 * v1.0.0: os formatos gravados no desktop ficam congelados. O schema do SQLite é comparado com o
 * snapshot `fixtures/formatos-1.0/banco-schema.json`, o texto de cada migração tem hash fixo, e um banco
 * e um resumo.json da 1.0 (fixtures) têm de ser lidos pela versão de hoje sem mudar nada. Depois da 1.0
 * um formato só muda com migração (ou leitor) que ainda aceita os dados da 1.0: estes testes conferem.
 * Os nomes das pastas e arquivos dentro do `userData` (banco, rodadas, chaves da IA) também ficam fixos.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it } from 'vitest';
import { conferirRodada } from '../src/domain/rodada';
import type { Perfil, Rodada } from '../src/domain/tipos';
import {
  abrirBanco,
  ARQUIVO_BANCO,
  lerPerfil,
  MIGRACOES,
  migrar,
  PASTA_BANCO,
  salvarPerfil,
  VERSAO_BANCO,
  versaoDoBanco,
} from './banco';
import { ARQUIVO_CHAVE, arquivoDaChave, PASTA_IA } from './ia';
import { atualizarRodada, listarRodadas, nomeDaPasta, PASTA_RODADAS } from './rodadas';

/**
 * O sha256 do texto de cada migração que já saiu, por índice (versão = índice + 1). Nunca troque um
 * hash daqui: migração nova entra no fim de `MIGRACOES` e o hash dela entra no fim desta lista.
 */
const HASHES_MIGRACOES: readonly string[] = [
  '0588d3539545c5b05da40fffa9f462ef020fb10433888411bbeb6fa146968023',
  'e1111c19d688e0eefcd9a4e2a26a693f1d3a4a64f70c5d588776d465909796ef',
];

/** Versão do banco da 1.0 (as migrações 1 e 2). */
const VERSAO_BANCO_1_0 = 2;

const PASTA_FIXTURES_SRC = path.join(import.meta.dirname, '..', 'src', 'domain', 'fixtures', 'formatos-1.0');
const PASTA_FIXTURES = path.join(import.meta.dirname, 'fixtures', 'formatos-1.0');

function lerTexto(pasta: string, nome: string): string {
  return fs.readFileSync(path.join(pasta, nome), 'utf8');
}

function lerJson<T>(pasta: string, nome: string): T {
  return JSON.parse(lerTexto(pasta, nome)) as T;
}

interface ObjetoDoSchema {
  type: string;
  name: string;
  tbl_name: string;
  sql: string | null;
}

interface SnapshotSchema {
  versao: number;
  objetos: ObjetoDoSchema[];
}

/** O schema do banco como o snapshot guarda: tabelas antes dos índices, por nome, SQL com os espaços juntados. */
function schemaDe(db: DatabaseSync): ObjetoDoSchema[] {
  const linhas = db
    .prepare(
      "SELECT type, name, tbl_name, sql FROM sqlite_master ORDER BY CASE type WHEN 'table' THEN 0 ELSE 1 END, name",
    )
    .all() as { type: string; name: string; tbl_name: string; sql: string | null }[];
  return linhas.map((o) => ({
    type: o.type,
    name: o.name,
    tbl_name: o.tbl_name,
    sql: typeof o.sql === 'string' ? o.sql.replace(/\s+/g, ' ').trim() : null,
  }));
}

const perfil10 = lerJson<Perfil>(PASTA_FIXTURES_SRC, 'perfil.json');
const classica10 = lerJson<Rodada>(PASTA_FIXTURES_SRC, 'rodada-classica.json');
const blender10 = lerJson<Rodada>(PASTA_FIXTURES_SRC, 'rodada-blender.json');
/**
 * As formas mínimas da 1.0: o perfil de quem respondeu "não sei" na placa e na fonte (null), e a primeira
 * rodada (linha de base) com essas peças e dicas da 0.14.0 (sem provedor, sem gargalo nem upgrade).
 */
const perfilMinimo10 = lerJson<Perfil>(PASTA_FIXTURES_SRC, 'perfil-minimo.json');
const minima10 = lerJson<Rodada>(PASTA_FIXTURES_SRC, 'rodada-minima.json');
/** As rodadas do banco da 1.0, da mais antiga pra mais nova (a primeira é a linha de base). */
const rodadas10: readonly Rodada[] = [minima10, classica10, blender10];

const abertos: DatabaseSync[] = [];
const pastas: string[] = [];

function pastaTemporaria(): string {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmaxxing formatos á-'));
  pastas.push(pasta);
  return pasta;
}

function abrir(caminho: string): DatabaseSync {
  const db = abrirBanco(caminho);
  abertos.push(db);
  return db;
}

/**
 * Um banco como a 1.0 deixa, num arquivo: só as migrações 1 e 2 (o texto delas tem hash fixo, então é o
 * banco da 1.0 mesmo depois de outras migrações entrarem), com o perfil e as rodadas das fixtures.
 */
function bancoDa10(caminho: string, perfil: Perfil = perfil10): void {
  fs.mkdirSync(path.dirname(caminho), { recursive: true });
  const db = new DatabaseSync(caminho);
  try {
    for (const sql of MIGRACOES.slice(0, VERSAO_BANCO_1_0)) db.exec(sql);
    db.exec(`PRAGMA user_version = ${VERSAO_BANCO_1_0}`);
    db.prepare('INSERT INTO perfil (id, dados, atualizado_em) VALUES (1, ?, ?)').run(
      JSON.stringify(perfil),
      '2026-12-12T22:05:41.118Z',
    );
    const inserir = db.prepare(
      'INSERT INTO rodadas (id, data, nome, pasta, completa, dados, criada_em) VALUES (?, ?, ?, ?, ?, ?, ?)',
    );
    for (const r of rodadas10) {
      inserir.run(r.id, r.data, r.nome, nomeDaPasta(r), r.completa ? 1 : 0, JSON.stringify(r), '2026-12-12T22:06:00.000Z');
    }
  } finally {
    db.close();
  }
}

afterEach(() => {
  for (const db of abertos.splice(0)) if (db.isOpen) db.close();
  for (const pasta of pastas.splice(0)) fs.rmSync(pasta, { recursive: true, force: true });
});

describe('v1.0.0: banco SQLite congelado', () => {
  it('as migrações num banco novo dão o schema do snapshot (banco-schema.json)', () => {
    const snapshot = lerJson<SnapshotSchema>(PASTA_FIXTURES, 'banco-schema.json');
    const aviso =
      'O schema do banco mudou. Depois da 1.0, mudança no banco é sempre uma migração NOVA no fim de MIGRACOES ' +
      '(electron/banco.ts); atualize electron/fixtures/formatos-1.0/banco-schema.json só junto com essa migração nova, ' +
      'nunca sozinho.';
    for (const caminho of [':memory:', path.join(pastaTemporaria(), PASTA_BANCO, ARQUIVO_BANCO)]) {
      const db = abrir(caminho);
      expect(migrar(db)).toEqual({ estado: 'ok', versaoAntes: 0, versao: VERSAO_BANCO });
      expect(versaoDoBanco(db), `${aviso} (o user_version não bate com a versão do snapshot)`).toBe(snapshot.versao);
      expect(schemaDe(db), aviso).toEqual(snapshot.objetos);
    }
  });

  it('o texto de cada migração que já saiu nunca muda (hash por índice)', () => {
    HASHES_MIGRACOES.forEach((hash, i) => {
      const sql = MIGRACOES[i];
      expect(
        sql === undefined ? null : crypto.createHash('sha256').update(sql, 'utf8').digest('hex'),
        `A migração ${i + 1} mudou (ou sumiu). Migração que já saiu nunca muda: os bancos das pessoas já rodaram ` +
          `ela. Volte o texto original e faça a mudança numa migração NOVA no fim de MIGRACOES.`,
      ).toBe(hash);
    });
    expect(
      MIGRACOES.length,
      'Migração nova sem hash fixo: acrescente o sha256 dela no fim de HASHES_MIGRACOES (nunca troque os de antes) ' +
        'e atualize electron/fixtures/formatos-1.0/banco-schema.json junto com ela.',
    ).toBe(HASHES_MIGRACOES.length);
    expect(VERSAO_BANCO).toBe(MIGRACOES.length);
  });

  it('banco da 1.0 com perfil e rodadas abre na versão de hoje sem perder nada', () => {
    const caminho = path.join(pastaTemporaria(), PASTA_BANCO, ARQUIVO_BANCO);
    bancoDa10(caminho);
    const db = abrir(caminho);
    const aviso =
      'Um banco da 1.0 não é mais lido igual. Depois da 1.0 o leitor (e as migrações novas) tem de aceitar os dados ' +
      'da 1.0 como estão: conserte o leitor ou a migração, não as fixtures.';
    expect(migrar(db), aviso).toEqual({ estado: 'ok', versaoAntes: VERSAO_BANCO_1_0, versao: VERSAO_BANCO });
    expect(lerPerfil(db), aviso).toEqual(perfil10);
    // Da mais antiga pra mais nova, como a aba Rodadas lista.
    expect(listarRodadas(db), aviso).toEqual(rodadas10);
    // Gravar de novo o perfil da 1.0 e ler devolve o mesmo perfil.
    salvarPerfil(db, perfil10);
    expect(lerPerfil(db), aviso).toEqual(perfil10);
  });

  it('banco da 1.0 com o perfil mínimo (placa e fonte "não sei") devolve o mesmo perfil e a linha de base', () => {
    expect(perfilMinimo10.specs.placa).toBeNull();
    expect(perfilMinimo10.specs.fonte).toBeNull();
    expect(minima10.mudancas).toEqual({ tipo: 'linhaDeBase' });
    expect(minima10.dicasIa?.provedor).toBeUndefined();
    const caminho = path.join(pastaTemporaria(), PASTA_BANCO, ARQUIVO_BANCO);
    bancoDa10(caminho, perfilMinimo10);
    const db = abrir(caminho);
    const aviso =
      'Um banco da 1.0 com placa ou fonte "não sei" (null), linha de base ou dicas sem provedor não é mais lido ' +
      'igual: conserte o leitor ou a migração, não as fixtures (o perfil e as rodadas recusados somem pra pessoa).';
    expect(migrar(db), aviso).toEqual({ estado: 'ok', versaoAntes: VERSAO_BANCO_1_0, versao: VERSAO_BANCO });
    expect(lerPerfil(db), aviso).toEqual(perfilMinimo10);
    expect(listarRodadas(db)[0], aviso).toEqual(minima10);
    salvarPerfil(db, perfilMinimo10);
    expect(lerPerfil(db), aviso).toEqual(perfilMinimo10);
  });
});

describe('v1.0.0: resumo.json da pasta da rodada congelado', () => {
  interface Resumo10 extends Rodada {
    arquivos: Record<string, string[]>;
    versaoApp: string;
  }
  const textoResumo = lerTexto(PASTA_FIXTURES, 'resumo.json');
  const resumo10 = JSON.parse(textoResumo) as Resumo10;

  it('o nome da pasta continua <AAAA-MM-DD_HH-mm>_<8 primeiros do id>', () => {
    expect(nomeDaPasta(classica10)).toBe('2026-12-10_21-42_5b0c3e7a');
    expect(nomeDaPasta(blender10)).toBe('2026-12-12_19-05_c4f1a2b3');
    expect(nomeDaPasta(minima10)).toBe('2026-12-05_20-15_1d2e3f40');
  });

  it('a rodada do resumo.json da 1.0 passa na conferência igual (os extras arquivos e versaoApp ficam de fora)', () => {
    const { arquivos, versaoApp, ...rodada } = resumo10;
    expect(versaoApp).toBe('1.0.0');
    expect(Object.keys(arquivos).length).toBeGreaterThan(0);
    expect(rodada, 'o resumo.json da 1.0 leva a rodada inteira (fixture)').toEqual(classica10);
    expect(
      conferirRodada(resumo10),
      'O resumo.json da 1.0 não é mais lido igual: o leitor tem de aceitar o formato da 1.0 como está.',
    ).toEqual(classica10);
  });

  it('atualizar uma rodada com o resumo.json da 1.0 mantém o `arquivos` dele', () => {
    const base = pastaTemporaria();
    const caminhoBanco = path.join(base, PASTA_BANCO, ARQUIVO_BANCO);
    bancoDa10(caminhoBanco);
    const db = abrir(caminhoBanco);
    migrar(db);
    const raiz = path.join(base, PASTA_RODADAS);
    const pasta = path.join(raiz, nomeDaPasta(classica10));
    fs.mkdirSync(path.join(pasta, 'originais'), { recursive: true });
    fs.writeFileSync(path.join(pasta, 'resumo.json'), textoResumo, 'utf8');

    const nova: Rodada = { ...classica10, nome: 'Rodada 3 · renomeada' };
    atualizarRodada(db, raiz, nova, '1.0.1');
    const escrito = JSON.parse(fs.readFileSync(path.join(pasta, 'resumo.json'), 'utf8')) as Resumo10;
    expect(
      escrito.arquivos,
      'O `arquivos` do resumo.json da 1.0 se perdeu ao regravar: o leitor tem de aceitar o formato da 1.0.',
    ).toEqual(resumo10.arquivos);
    expect(escrito.versaoApp).toBe('1.0.1');
    expect(escrito.nome).toBe('Rodada 3 · renomeada');
    expect(listarRodadas(db).find((r) => r.id === classica10.id)?.nome).toBe('Rodada 3 · renomeada');
  });
});

describe('v1.0.0: pastas do userData congeladas', () => {
  it('o banco fica em dados/benchmaxxing.db, as rodadas em rodadas/ e as chaves da IA em ia/', () => {
    const aviso =
      'O lugar dos dados dentro do userData mudou: o app da 1.0 abre um banco (ou uma pasta) novo e vazio, e o ' +
      'perfil, as rodadas e as chaves da pessoa ficam pra trás. Mantenha os nomes da 1.0 ou mova os dados antigos.';
    expect(PASTA_BANCO, aviso).toBe('dados');
    expect(ARQUIVO_BANCO, aviso).toBe('benchmaxxing.db');
    expect(PASTA_RODADAS, aviso).toBe('rodadas');
    expect(PASTA_IA, aviso).toBe('ia');
  });
});

describe('v1.0.0: arquivos das chaves da IA congelados', () => {
  it('cada provedor tem o seu chave-<provedor>.bin, e o chave.bin da 0.14.0 continua sendo lido', () => {
    const aviso =
      'O nome do arquivo da chave mudou: a chave salva na 1.0 some. Mantenha o nome da 1.0 ou migre o arquivo antigo ' +
      '(como o chave.bin da 0.14.0 vira o da Anthropic).';
    expect(arquivoDaChave('anthropic'), aviso).toBe('chave-anthropic.bin');
    expect(arquivoDaChave('openai'), aviso).toBe('chave-openai.bin');
    expect(arquivoDaChave('google'), aviso).toBe('chave-google.bin');
    expect(ARQUIVO_CHAVE, aviso).toBe('chave.bin');
  });
});
