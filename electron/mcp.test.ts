import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { DatabaseSync } from 'node:sqlite';
import { afterEach, describe, expect, it, vi } from 'vitest';
import perfilJson from '../src/domain/fixtures/formatos-1.0/perfil.json';
import rodadaBlender from '../src/domain/fixtures/formatos-1.0/rodada-blender.json';
import rodadaClassica from '../src/domain/fixtures/formatos-1.0/rodada-classica.json';
import { lerResumoMcp } from '../src/domain/mcp/resumo';
import type { Perfil, Rodada } from '../src/domain/tipos';
import { abrirBanco, migrar, salvarPerfil } from './banco';
import { caminhosMcp, comandoClaudeCode, gravarResumoMcp, infoMcp, textoResumoMcp } from './mcp';
import { salvarRodada } from './rodadas';

const perfil = perfilJson as unknown as Perfil;
const classica = rodadaClassica as unknown as Rodada;
const blender = rodadaBlender as unknown as Rodada;

const temporarias: string[] = [];
const bancos: DatabaseSync[] = [];

function pastaTemporaria(): string {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmaxxing mcp á-'));
  temporarias.push(pasta);
  return pasta;
}

function banco(): DatabaseSync {
  const db = abrirBanco(':memory:');
  migrar(db);
  bancos.push(db);
  return db;
}

afterEach(() => {
  vi.restoreAllMocks();
  for (const db of bancos.splice(0)) db.close();
  for (const p of temporarias.splice(0)) fs.rmSync(p, { recursive: true, force: true });
});

describe('v1.4.0: gravarResumoMcp', () => {
  it('cria a pasta mcp/ e grava o perfil e as rodadas do banco, legíveis pelo servidor', async () => {
    const userData = pastaTemporaria();
    const db = banco();
    salvarPerfil(db, perfil);
    const raiz = path.join(userData, 'rodadas');
    salvarRodada(db, raiz, classica, [], '1.3.0');
    salvarRodada(db, raiz, blender, [], '1.3.0');
    const destino = await gravarResumoMcp(userData, textoResumoMcp(db, '1.4.0', null, new Date('2026-12-19T12:00:00.000Z')));
    expect(destino).toBe(path.join(userData, 'mcp', 'resumo.json'));
    const lido = lerResumoMcp(fs.readFileSync(destino, 'utf8'));
    expect(lido.ok).toBe(true);
    if (!lido.ok) return;
    expect(lido.resumo.app).toBe('1.4.0');
    expect(lido.resumo.geradoEm).toBe('2026-12-19T12:00:00.000Z');
    expect(lido.resumo.perfil?.iniciais).toBe('JBA');
    expect(lido.resumo.perfil?.preparacao).toBeUndefined();
    expect(lido.resumo.rodadas.map((r) => r.id).sort()).toEqual([classica.id, blender.id].sort());
    // Sem nomes de arquivo.
    expect(fs.readFileSync(destino, 'utf8')).not.toContain('sensores.csv');
  });

  it('atômico: troca o resumo anterior inteiro e não deixa o temporário na pasta', async () => {
    const userData = pastaTemporaria();
    const pasta = path.join(userData, 'mcp');
    fs.mkdirSync(pasta);
    fs.writeFileSync(path.join(pasta, 'resumo.json'), 'x'.repeat(100_000));
    const db = banco();
    salvarPerfil(db, perfil);
    await gravarResumoMcp(userData, textoResumoMcp(db, '1.4.0'));
    expect(fs.readdirSync(pasta)).toEqual(['resumo.json']);
    expect(lerResumoMcp(fs.readFileSync(path.join(pasta, 'resumo.json'), 'utf8')).ok).toBe(true);
  });

  it('falhou ao trocar (o destino é uma pasta): lança, e o temporário não fica', async () => {
    const userData = pastaTemporaria();
    const pasta = path.join(userData, 'mcp');
    fs.mkdirSync(path.join(pasta, 'resumo.json'), { recursive: true });
    await expect(gravarResumoMcp(userData, textoResumoMcp(null, '1.4.0', perfil), [1, 1])).rejects.toThrow();
    expect(fs.readdirSync(pasta)).toEqual(['resumo.json']);
    expect(fs.statSync(path.join(pasta, 'resumo.json')).isDirectory()).toBe(true);
  });

  function erroFs(code: string): Error {
    return Object.assign(new Error(`${code}: arquivo preso`), { code });
  }

  it('arquivo preso por um instante (EPERM do Windows): tenta de novo e troca', async () => {
    const userData = pastaTemporaria();
    const original = fs.renameSync.bind(fs);
    let falhas = 0;
    vi.spyOn(fs, 'renameSync').mockImplementation((de, para) => {
      if (falhas < 2) {
        falhas++;
        throw erroFs(falhas === 1 ? 'EPERM' : 'EBUSY');
      }
      original(de, para);
    });
    const destino = await gravarResumoMcp(userData, textoResumoMcp(null, '1.4.0', perfil), [1, 1, 1]);
    expect(falhas).toBe(2);
    expect(lerResumoMcp(fs.readFileSync(destino, 'utf8')).ok).toBe(true);
    expect(fs.readdirSync(path.dirname(destino))).toEqual(['resumo.json']);
  });

  it('preso o tempo todo: apaga o resumo velho (nada de rodada excluída pro Claude) e lança', async () => {
    const userData = pastaTemporaria();
    const pasta = path.join(userData, 'mcp');
    fs.mkdirSync(pasta);
    fs.writeFileSync(path.join(pasta, 'resumo.json'), '{"velho":true}');
    const troca = vi.spyOn(fs, 'renameSync').mockImplementation(() => {
      throw erroFs('EPERM');
    });
    await expect(gravarResumoMcp(userData, textoResumoMcp(null, '1.4.0', perfil), [1, 1, 1])).rejects.toThrow('EPERM');
    expect(troca).toHaveBeenCalledTimes(4);
    expect(fs.readdirSync(pasta)).toEqual([]);
  });

  it('erro que não é de arquivo preso: não tenta de novo', async () => {
    const userData = pastaTemporaria();
    const troca = vi.spyOn(fs, 'renameSync').mockImplementation(() => {
      throw erroFs('ENOSPC');
    });
    await expect(gravarResumoMcp(userData, textoResumoMcp(null, '1.4.0', perfil), [1, 1, 1])).rejects.toThrow('ENOSPC');
    expect(troca).toHaveBeenCalledTimes(1);
  });

  it('sem banco: o perfil da memória e nenhuma rodada', async () => {
    const userData = pastaTemporaria();
    const destino = await gravarResumoMcp(userData, textoResumoMcp(null, '1.4.0', perfil));
    const lido = lerResumoMcp(fs.readFileSync(destino, 'utf8'));
    expect(lido.ok && lido.resumo.perfil?.specs.cpu.nome).toBe('Ryzen 7 5700X');
    expect(lido.ok && lido.resumo.rodadas).toEqual([]);
  });
});

describe('v1.4.0: caminhos e comando do MCP', () => {
  it('a extensão e o servidor dentro da pasta base (resources/ ou out-mcp/)', () => {
    const base = path.resolve('/app/resources');
    expect(caminhosMcp(base)).toEqual({
      extensao: path.join(base, 'benchmaxxing.mcpb'),
      servidor: path.join(base, 'server', 'index.cjs'),
    });
  });

  it('o comando do Claude Code, com a pasta dos dados só quando passada (dev)', () => {
    expect(comandoClaudeCode('C:\\App\\resources\\server\\index.cjs')).toBe(
      'claude mcp add --transport stdio benchmaxxing -- node "C:\\App\\resources\\server\\index.cjs"',
    );
    expect(comandoClaudeCode('C:\\x\\index.cjs', 'C:\\dados')).toBe(
      'claude mcp add --transport stdio benchmaxxing -- node "C:\\x\\index.cjs" --dados "C:\\dados"',
    );
  });

  it('infoMcp: só diz que existe o que é arquivo de verdade; sem servidor, sem comando', () => {
    const base = pastaTemporaria();
    expect(infoMcp(caminhosMcp(base))).toEqual({ extensao: false, servidor: false, comando: null, comandoPowerShell: null });
    fs.mkdirSync(path.join(base, 'server'));
    fs.writeFileSync(path.join(base, 'server', 'index.cjs'), '');
    fs.mkdirSync(path.join(base, 'benchmaxxing.mcpb'));
    const info = infoMcp(caminhosMcp(base));
    expect(info.extensao).toBe(false);
    expect(info.servidor).toBe(true);
    expect(info.comando).toContain(path.join(base, 'server', 'index.cjs'));
    expect(info.comandoPowerShell).toBeNull();
  });

  it('caminho com $, crase ou %: também a forma do PowerShell, com aspas simples (o \' vira \'\')', () => {
    expect(comandoClaudeCode("C:\\Users\\Ana$Lima\\O'Brien\\index.cjs", 'C:\\d$', 'simples')).toBe(
      "claude mcp add --transport stdio benchmaxxing -- node 'C:\\Users\\Ana$Lima\\O''Brien\\index.cjs' --dados 'C:\\d$'",
    );
    for (const nome of ['Ana$Lima', 'Bench $(1+1)', 'cra`se', '100%Apps%']) {
      const base = path.join(pastaTemporaria(), nome);
      fs.mkdirSync(path.join(base, 'server'), { recursive: true });
      fs.writeFileSync(path.join(base, 'server', 'index.cjs'), '');
      const info = infoMcp(caminhosMcp(base));
      expect(info.comando).toContain(`"${path.join(base, 'server', 'index.cjs')}"`);
      expect(info.comandoPowerShell).toBe(comandoClaudeCode(path.join(base, 'server', 'index.cjs'), undefined, 'simples'));
    }
    // Só a pasta dos dados (dev) com $: também.
    const base = pastaTemporaria();
    fs.mkdirSync(path.join(base, 'server'));
    fs.writeFileSync(path.join(base, 'server', 'index.cjs'), '');
    expect(infoMcp(caminhosMcp(base), 'C:\\Users\\Ana$Lima\\AppData').comandoPowerShell).toContain("--dados 'C:\\Users\\Ana$Lima\\AppData'");
  });
});
