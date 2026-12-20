import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Perfil, Rodada } from '../src/domain/tipos';
import {
  abrirBanco,
  emTransacao,
  lerPerfil,
  limparPerfil,
  migrar,
  salvarPerfil,
  VERSAO_BANCO,
  versaoDoBanco,
} from './banco';
import { listarRodadas, salvarRodada } from './rodadas';

function perfilValido(): Perfil {
  return {
    versao: 1,
    iniciais: 'JBA',
    boasVindasConcluida: true,
    jogos: [{ id: 'cyberpunk-2077', nome: 'Cyberpunk 2077', resolucao: '1080p', preset: 'Alto', trecho: 'benchmark do jogo' }],
    specs: {
      cpu: { tipo: 'cpu', nome: 'Ryzen 7 5700X', detalhes: { detalhe: '8 núcleos, 16 threads' } },
      gpu: { tipo: 'gpu', nome: 'Radeon RX 9060 XT 16 GB', detalhes: {} },
      placa: null,
      fonte: { watts: 600, certificacao: '80 Plus' },
      ram: { gb: 32, mhz: 3200, modulos: 2, ddr: 'DDR4' },
      armazenamento: [{ nome: 'Kingston NV3 1 TB', tipo: 'NVMe', gb: 1000 }],
    },
  };
}

const abertos: DatabaseSync[] = [];
const pastas: string[] = [];

function bancoEmMemoria(): DatabaseSync {
  const db = abrirBanco(':memory:');
  abertos.push(db);
  return db;
}

/** Arquivo `benchmaxxing.db` numa pasta temporária (com espaço e acento), apagada no fim do teste. */
function arquivoTemporario(): string {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmaxxing banco á-'));
  pastas.push(pasta);
  return path.join(pasta, 'dados', 'benchmaxxing.db');
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  for (const db of abertos.splice(0)) if (db.isOpen) db.close();
  for (const pasta of pastas.splice(0)) fs.rmSync(pasta, { recursive: true, force: true });
});

describe('banco', () => {
  it('banco novo chega a user_version = 2 (perfil e rodadas)', () => {
    const db = bancoEmMemoria();
    expect(versaoDoBanco(db)).toBe(0);
    expect(migrar(db)).toEqual({ estado: 'ok', versaoAntes: 0, versao: 2 });
    expect(VERSAO_BANCO).toBe(2);
    const tabelas = db.prepare("SELECT name FROM sqlite_master WHERE type IN ('table', 'index') ORDER BY name").all();
    expect(tabelas.map((t) => t.name)).toEqual(expect.arrayContaining(['perfil', 'rodadas', 'rodadas_por_data']));
  });

  it('migração 2: banco da 0.6.0 (versão 1, com perfil) chega à 2 sem perder o perfil', () => {
    const db = bancoEmMemoria();
    // Banco como a 0.6.0 deixava: só a migração 1.
    db.exec(`CREATE TABLE perfil (id INTEGER PRIMARY KEY CHECK (id = 1), dados TEXT NOT NULL, atualizado_em TEXT NOT NULL)`);
    db.exec('PRAGMA user_version = 1');
    salvarPerfil(db, perfilValido());
    expect(migrar(db)).toEqual({ estado: 'ok', versaoAntes: 1, versao: 2 });
    expect(lerPerfil(db)).toEqual(perfilValido());
    expect(db.prepare('SELECT COUNT(*) AS n FROM rodadas').get()).toEqual({ n: 0 });
  });

  it('migrar duas vezes não quebra', () => {
    const db = bancoEmMemoria();
    migrar(db);
    expect(migrar(db)).toEqual({ estado: 'ok', versaoAntes: 2, versao: 2 });
  });

  it('sem perfil gravado, lê null', () => {
    const db = bancoEmMemoria();
    migrar(db);
    expect(lerPerfil(db)).toBeNull();
  });

  it('perfil grava e lê igual (e a segunda gravação substitui a primeira)', () => {
    const db = bancoEmMemoria();
    migrar(db);
    salvarPerfil(db, perfilValido());
    expect(lerPerfil(db)).toEqual(perfilValido());
    salvarPerfil(db, { ...perfilValido(), iniciais: 'ABC' });
    expect(lerPerfil(db)?.iniciais).toBe('ABC');
    expect(db.prepare('SELECT count(*) AS n FROM perfil').get()).toEqual({ n: 1 });
  });

  it('JSON corrompido na tabela dá null, e perfil que não passa no migrarPerfil também', () => {
    const db = bancoEmMemoria();
    migrar(db);
    const gravar = db.prepare('INSERT OR REPLACE INTO perfil (id, dados, atualizado_em) VALUES (1, ?, ?)');
    gravar.run('{"iniciais": "JB', new Date().toISOString());
    expect(lerPerfil(db)).toBeNull();
    gravar.run(JSON.stringify({ ...perfilValido(), versao: 2 }), new Date().toISOString());
    expect(lerPerfil(db)).toBeNull();
  });

  it('user_version maior que o conhecido não é tocado', () => {
    const db = bancoEmMemoria();
    db.exec(`PRAGMA user_version = ${VERSAO_BANCO + 1}`);
    expect(migrar(db)).toEqual({ estado: 'banco-mais-novo', versao: VERSAO_BANCO + 1 });
    expect(versaoDoBanco(db)).toBe(VERSAO_BANCO + 1);
    expect(db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'perfil'").get()).toBeUndefined();
  });

  it('emTransacao desfaz tudo se a função falhar', () => {
    const db = bancoEmMemoria();
    migrar(db);
    expect(() =>
      emTransacao(db, () => {
        salvarPerfil(db, perfilValido());
        throw new Error('falhou no meio');
      }),
    ).toThrow('falhou no meio');
    expect(db.isTransaction).toBe(false);
    expect(lerPerfil(db)).toBeNull();
  });

  it('em arquivo: cria a pasta, usa WAL e o perfil sobrevive a fechar e abrir', () => {
    const caminho = arquivoTemporario();
    // O DatabaseSync já abre com as chaves estrangeiras ligadas: ler o PRAGMA não provaria nada,
    // então confere que o abrirBanco pediu.
    const exec = vi.spyOn(DatabaseSync.prototype, 'exec');

    const primeiro = abrirBanco(caminho);
    abertos.push(primeiro);
    expect(exec).toHaveBeenCalledWith('PRAGMA foreign_keys = ON');
    exec.mockRestore();
    expect(primeiro.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'wal' });
    expect(primeiro.prepare('PRAGMA foreign_keys').get()).toEqual({ foreign_keys: 1 });
    expect(primeiro.prepare('PRAGMA busy_timeout').get()).toEqual({ timeout: 2000 });
    migrar(primeiro);
    salvarPerfil(primeiro, perfilValido());
    primeiro.close();

    const segundo = abrirBanco(caminho);
    abertos.push(segundo);
    expect(migrar(segundo)).toEqual({ estado: 'ok', versaoAntes: 2, versao: 2 });
    expect(lerPerfil(segundo)).toEqual(perfilValido());
  });

  it('em arquivo: banco de um app mais novo, fora do WAL, não muda nenhum byte', () => {
    const caminho = arquivoTemporario();
    fs.mkdirSync(path.dirname(caminho), { recursive: true });
    const criador = new DatabaseSync(caminho);
    criador.exec('PRAGMA journal_mode = DELETE');
    criador.exec('CREATE TABLE coisa_nova (x TEXT)');
    criador.exec(`PRAGMA user_version = ${VERSAO_BANCO + 1}`);
    criador.close();
    const antes = fs.readFileSync(caminho);

    const db = abrirBanco(caminho);
    abertos.push(db);
    expect(migrar(db)).toEqual({ estado: 'banco-mais-novo', versao: VERSAO_BANCO + 1 });
    expect(db.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'delete' });
    db.close();
    expect(fs.readFileSync(caminho).equals(antes)).toBe(true);
  });

  it('cada migração roda em BEGIN IMMEDIATE … COMMIT e termina com o user_version', () => {
    const db = bancoEmMemoria();
    const exec = vi.spyOn(db, 'exec');
    migrar(db);
    expect(exec.mock.calls.map(([sql]) => sql)).toEqual([
      'BEGIN IMMEDIATE',
      expect.stringContaining('CREATE TABLE perfil'),
      'PRAGMA user_version = 1',
      'COMMIT',
      'BEGIN IMMEDIATE',
      expect.stringContaining('CREATE TABLE rodadas'),
      'PRAGMA user_version = 2',
      'COMMIT',
    ]);
  });

  it('emTransacao pega a trava de escrita na hora: outra conexão não começa a escrever', () => {
    const caminho = arquivoTemporario();
    const a = abrirBanco(caminho);
    abertos.push(a);
    migrar(a);
    // Sem busy_timeout (padrão 0): falha na hora em vez de esperar.
    const b = new DatabaseSync(caminho);
    abertos.push(b);
    emTransacao(a, () => {
      expect(() => b.exec('BEGIN IMMEDIATE')).toThrow(/database is locked/);
    });
    expect(() => emTransacao(b, () => undefined)).not.toThrow();
  });

  it('migração confere a versão de novo dentro da trava (outra abertura pode ter migrado antes)', () => {
    const caminho = arquivoTemporario();
    const a = abrirBanco(caminho);
    const b = abrirBanco(caminho);
    abertos.push(a, b);
    const execOriginal = a.exec.bind(a);
    let outraMigrou = false;
    vi.spyOn(a, 'exec').mockImplementation((sql: string) => {
      // `a` já leu user_version 0; antes de ele pegar a trava, `b` migra.
      if (sql === 'BEGIN IMMEDIATE' && !outraMigrou) {
        outraMigrou = true;
        migrar(b);
      }
      execOriginal(sql);
    });
    expect(migrar(a)).toEqual({ estado: 'ok', versaoAntes: 0, versao: 2 });
    expect(outraMigrou).toBe(true);
  });

  it('arquivo que não é SQLite: abrirBanco lança e não deixa o arquivo aberto', () => {
    const caminho = arquivoTemporario();
    fs.mkdirSync(path.dirname(caminho), { recursive: true });
    fs.writeFileSync(caminho, 'isto não é um banco SQLite '.repeat(200));
    expect(() => abrirBanco(caminho)).toThrow(/not a database/);
    // No Windows, apagar arquivo com handle aberto falha.
    expect(() => fs.rmSync(caminho)).not.toThrow();
  });

  it('a segunda gravação atualiza o atualizado_em', () => {
    const db = bancoEmMemoria();
    migrar(db);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-01T10:00:00.000Z'));
    salvarPerfil(db, perfilValido());
    vi.setSystemTime(new Date('2026-01-02T10:00:00.000Z'));
    salvarPerfil(db, perfilValido());
    expect(db.prepare('SELECT atualizado_em FROM perfil').get()).toEqual({ atualizado_em: '2026-01-02T10:00:00.000Z' });
  });

  it('grava só os campos do Perfil (o que vier a mais fica de fora)', () => {
    const db = bancoEmMemoria();
    migrar(db);
    const comExtras = {
      ...perfilValido(),
      campoExtra: 'x'.repeat(1000),
      jogos: [{ ...perfilValido().jogos[0], extra: 1 }],
      specs: { ...perfilValido().specs, extra: true, ram: { ...perfilValido().specs.ram, extra: 'a' } },
    } as unknown as Perfil;
    salvarPerfil(db, comExtras);
    const linha = db.prepare('SELECT dados FROM perfil').get() as { dados: string };
    expect(linha.dados.toLowerCase()).not.toContain('extra');
    expect(JSON.parse(linha.dados)).toEqual(perfilValido());
    expect(limparPerfil(comExtras)).toEqual(perfilValido());
  });

  it('v0.8.0: a preparação da bateria grava e volta igual, só com os campos dela', () => {
    const db = bancoEmMemoria();
    migrar(db);
    const preparacao = { feitos: ['hwinfo', 'furmark2'], concluida: true, pastaLogHwinfo: 'D:\\logs' } as const;
    const comPreparacao = {
      ...perfilValido(),
      preparacao: { ...preparacao, feitos: [...preparacao.feitos, 'hwinfo'], extra: 1 },
    } as unknown as Perfil;
    salvarPerfil(db, comPreparacao);
    expect(lerPerfil(db)?.preparacao).toEqual({ ...preparacao, feitos: ['hwinfo', 'furmark2'] });
  });

  it('v0.9.0: o baseId das peças e dos discos grava e volta igual', () => {
    const db = bancoEmMemoria();
    migrar(db);
    const base = perfilValido();
    const comBaseId: Perfil = {
      ...base,
      specs: {
        ...base.specs,
        cpu: { ...base.specs.cpu, baseId: 'amd-ryzen-7-5700x' },
        gpu: { ...base.specs.gpu, baseId: 'amd-radeon-rx-9060-xt-16gb', detalhes: { deviceId: '1002:7590' } },
        armazenamento: [{ nome: 'Kingston NV3 1 TB', tipo: 'NVMe', gb: 1000, baseId: 'kingston-nv3-1tb' }],
      },
    };
    salvarPerfil(db, comBaseId);
    expect(lerPerfil(db)).toEqual(comBaseId);
  });

  it('v0.10.0: o tema grava e volta igual; perfil sem tema continua sem o campo', () => {
    const db = bancoEmMemoria();
    migrar(db);
    salvarPerfil(db, { ...perfilValido(), tema: 'garagem' });
    expect(lerPerfil(db)?.tema).toBe('garagem');
    salvarPerfil(db, perfilValido());
    const lido = lerPerfil(db);
    expect(lido && 'tema' in lido).toBe(false);
  });

  it('v0.10.0: tema desconhecido gravado (app mais novo) volta ao padrão sem perder o perfil', () => {
    const db = bancoEmMemoria();
    migrar(db);
    db.prepare('INSERT INTO perfil (id, dados, atualizado_em) VALUES (1, ?, ?)').run(
      JSON.stringify({ ...perfilValido(), tema: 'vaporwave' }),
      new Date().toISOString(),
    );
    const lido = lerPerfil(db);
    expect(lido).toMatchObject({ iniciais: perfilValido().iniciais });
    expect(lido && 'tema' in lido).toBe(false);
  });

  it('v0.10.0: limparPerfil copia o tema', () => {
    expect(limparPerfil({ ...perfilValido(), tema: 'manga' }).tema).toBe('manga');
  });

  it('v0.12.0: a bateria grava e volta igual; perfil sem bateria continua sem o campo', () => {
    const db = bancoEmMemoria();
    migrar(db);
    expect(limparPerfil({ ...perfilValido(), bateria: 'blender' }).bateria).toBe('blender');
    expect('bateria' in limparPerfil(perfilValido())).toBe(false);
    salvarPerfil(db, { ...perfilValido(), bateria: 'blender' });
    expect(lerPerfil(db)).toEqual({ ...perfilValido(), bateria: 'blender' });
    salvarPerfil(db, { ...perfilValido(), bateria: 'classica' });
    expect(lerPerfil(db)?.bateria).toBe('classica');
    salvarPerfil(db, perfilValido());
    const lido = lerPerfil(db);
    expect(lido && 'bateria' in lido).toBe(false);
  });

  it('v0.15.0: o provedor da IA grava e volta igual; perfil sem ele continua sem o campo', () => {
    const db = bancoEmMemoria();
    migrar(db);
    expect(limparPerfil({ ...perfilValido(), provedorIa: 'google' }).provedorIa).toBe('google');
    expect('provedorIa' in limparPerfil(perfilValido())).toBe(false);
    salvarPerfil(db, { ...perfilValido(), provedorIa: 'openai' });
    expect(lerPerfil(db)).toEqual({ ...perfilValido(), provedorIa: 'openai' });
    // Um provedor que esta versão não conhece (gravado por um app mais novo) sai; o perfil fica.
    db.prepare('UPDATE perfil SET dados = ? WHERE id = 1').run(JSON.stringify({ ...perfilValido(), provedorIa: 'mistral' }));
    const lido = lerPerfil(db);
    expect(lido).toMatchObject({ iniciais: perfilValido().iniciais });
    expect(lido && 'provedorIa' in lido).toBe(false);
  });

  it('v1.5.0: a chave "O Claude pode pedir testes" grava e volta igual; sem ela, sem o campo (desligada)', () => {
    const db = bancoEmMemoria();
    migrar(db);
    expect(limparPerfil({ ...perfilValido(), claudePodePedirTestes: true }).claudePodePedirTestes).toBe(true);
    expect(limparPerfil({ ...perfilValido(), claudePodePedirTestes: false }).claudePodePedirTestes).toBe(false);
    expect('claudePodePedirTestes' in limparPerfil(perfilValido())).toBe(false);
    salvarPerfil(db, { ...perfilValido(), claudePodePedirTestes: true });
    expect(lerPerfil(db)).toEqual({ ...perfilValido(), claudePodePedirTestes: true });
    // Um valor que não é booleano (editado à mão) sai; o perfil fica e a chave volta a desligada.
    db.prepare('UPDATE perfil SET dados = ? WHERE id = 1').run(JSON.stringify({ ...perfilValido(), claudePodePedirTestes: 'sim' }));
    const lido = lerPerfil(db);
    expect(lido).toMatchObject({ iniciais: perfilValido().iniciais });
    expect(lido && 'claudePodePedirTestes' in lido).toBe(false);
  });

  it('v0.12.0: bateria desconhecida gravada (app mais novo) volta à Clássica sem perder o perfil', () => {
    const db = bancoEmMemoria();
    migrar(db);
    db.prepare('INSERT INTO perfil (id, dados, atualizado_em) VALUES (1, ?, ?)').run(
      JSON.stringify({ ...perfilValido(), bateria: 'vulkan' }),
      new Date().toISOString(),
    );
    const lido = lerPerfil(db);
    expect(lido).toMatchObject({ iniciais: perfilValido().iniciais });
    expect(lido && 'bateria' in lido).toBe(false);
  });
});

describe('rodadas no banco com a bateria (v0.12.0)', () => {
  const condicoes = {
    gabineteFechado: true,
    planoEnergia: 'Alto desempenho',
    versaoDriverGpu: 'Adrenalin 25.11.1',
    perfilBios: 'Padrão',
    programasFechados: true,
  };

  /** Rodada da bateria Blender (números SINTÉTICOS), com o dispositivo, o backend e a versão do Blender. */
  const blender: Rodada = {
    id: 'a1b2c3d4-0000-4000-8000-000000000001',
    data: '2026-12-10T21:30:00-03:00',
    nome: 'Rodada 2',
    condicoes,
    resultados: [
      { bench: 'hwinfo', origem: 'digitado', valores: { tempMaxCpu: 80 } },
      {
        bench: 'blender-cpu',
        origem: 'importado',
        valores: { monster: 84.6, junkshop: 57.9, classroom: 47.8, pontos: 190.3 },
        blender: { dispositivo: 'AMD Ryzen 7 5700X 8-Core Processor', backend: 'CPU', versao: '4.5.0' },
      },
      {
        bench: 'blender-gpu',
        origem: 'importado',
        valores: { monster: 900.12, junkshop: 450.5, classroom: 264.53, pontos: 1615.15 },
        blender: { dispositivo: 'AMD Radeon RX 9060 XT', backend: 'HIP', versao: '4.5.0' },
      },
      { bench: 'crystaldiskmark', origem: 'digitado', valores: { leituraSeq: 5388 } },
    ],
    completa: true,
    jogos: [],
    mudancas: { tipo: 'nada' },
    bateria: 'blender',
  };

  /** Rodada de antes da 0.12.0: sem o campo `bateria` (Clássica). */
  const antiga: Rodada = {
    id: 'a1b2c3d4-0000-4000-8000-000000000002',
    data: '2026-12-01T21:30:00-03:00',
    nome: 'Rodada 1',
    condicoes,
    resultados: [{ bench: 'cpuz', origem: 'digitado', valores: { single: 641, multi: 6040 } }],
    completa: false,
    jogos: [],
    mudancas: { tipo: 'linhaDeBase' },
  };

  function pastaDasRodadas(): string {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmaxxing rodadas á-'));
    pastas.push(pasta);
    return pasta;
  }

  it('a rodada Blender e a antiga gravam e voltam iguais (a antiga continua sem a bateria)', () => {
    const db = bancoEmMemoria();
    migrar(db);
    const raiz = pastaDasRodadas();
    salvarRodada(db, raiz, blender, [], '0.12.0');
    salvarRodada(db, raiz, antiga, [], '0.11.0');
    const lidas = listarRodadas(db);
    expect(lidas).toEqual([antiga, blender]);
    expect(lidas[0]).not.toHaveProperty('bateria');
    expect(lidas[1]?.resultados[1]?.blender).toEqual({
      dispositivo: 'AMD Ryzen 7 5700X 8-Core Processor',
      backend: 'CPU',
      versao: '4.5.0',
    });
  });

  it('rodada gravada que mistura as baterias (editada à mão) fica de fora da lista', () => {
    const db = bancoEmMemoria();
    migrar(db);
    const misturada = { ...blender, resultados: [...blender.resultados, antiga.resultados[0]] };
    db.prepare(
      'INSERT INTO rodadas (id, data, nome, pasta, completa, dados, criada_em) VALUES (?, ?, ?, ?, ?, ?, ?)',
    ).run(misturada.id, misturada.data, misturada.nome, 'x', 1, JSON.stringify(misturada), new Date().toISOString());
    expect(listarRodadas(db)).toEqual([]);
  });
});
