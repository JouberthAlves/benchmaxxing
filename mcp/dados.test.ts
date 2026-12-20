import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import perfilJson from '../src/domain/fixtures/formatos-1.0/perfil.json';
import rodadaClassica from '../src/domain/fixtures/formatos-1.0/rodada-classica.json';
import { ERRO_RESUMO_QUEBRADO, ERRO_SEM_RESUMO, montarResumoMcp } from '../src/domain/mcp/resumo';
import type { Perfil, Rodada } from '../src/domain/tipos';
import { caminhoDoResumo, lerResumoDaPasta, pastaDosDados } from './dados';

const temporarias: string[] = [];

function pastaTemporaria(): string {
  const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmaxxing mcp á-'));
  temporarias.push(pasta);
  return pasta;
}

afterEach(() => {
  for (const p of temporarias.splice(0)) fs.rmSync(p, { recursive: true, force: true });
});

describe('v1.4.0: pastaDosDados', () => {
  const home = path.resolve('/casa/pessoa');

  it('--dados vence a variável, que vence o %APPDATA%', () => {
    const env = { BENCHMAXXING_DADOS: path.resolve('/var/bm'), APPDATA: path.resolve('/roaming') };
    expect(pastaDosDados(['--dados', 'dados-teste'], env, home)).toBe(path.resolve('dados-teste'));
    expect(pastaDosDados(['--dados=outra'], env, home)).toBe(path.resolve('outra'));
    expect(pastaDosDados([], env, home)).toBe(path.resolve('/var/bm'));
    expect(pastaDosDados([], { APPDATA: path.resolve('/roaming') }, home)).toBe(path.join(path.resolve('/roaming'), 'Benchmaxxing'));
  });

  it('sem APPDATA: <home>/AppData/Roaming/Benchmaxxing; --dados vazio não conta', () => {
    expect(pastaDosDados([], {}, home)).toBe(path.join(home, 'AppData', 'Roaming', 'Benchmaxxing'));
    expect(pastaDosDados(['--dados'], { APPDATA: '  ' }, home)).toBe(path.join(home, 'AppData', 'Roaming', 'Benchmaxxing'));
    expect(pastaDosDados(['--dados='], { BENCHMAXXING_DADOS: '' }, home)).toBe(path.join(home, 'AppData', 'Roaming', 'Benchmaxxing'));
  });
});

describe('v1.4.0: lerResumoDaPasta', () => {
  it('sem o resumo: a frase de abrir o app uma vez (sem o caminho)', () => {
    const pasta = pastaTemporaria();
    const lido = lerResumoDaPasta(pasta);
    expect(lido).toEqual({ ok: false, erro: ERRO_SEM_RESUMO });
  });

  it('lê o resumo que o app grava, de novo a cada chamada (sempre o mais novo)', () => {
    const pasta = pastaTemporaria();
    const caminho = caminhoDoResumo(pasta);
    fs.mkdirSync(path.dirname(caminho), { recursive: true });
    const perfil = perfilJson as unknown as Perfil;
    fs.writeFileSync(caminho, JSON.stringify(montarResumoMcp(perfil, [], '1.4.0', new Date())));
    const antes = lerResumoDaPasta(pasta);
    expect(antes.ok && antes.resumo.rodadas).toHaveLength(0);
    // Com BOM, como um editor do Windows salvaria.
    const resumo = montarResumoMcp(perfil, [rodadaClassica as unknown as Rodada], '1.4.0', new Date());
    fs.writeFileSync(caminho, `\uFEFF${JSON.stringify(resumo)}`);
    const depois = lerResumoDaPasta(pasta);
    expect(depois.ok && depois.resumo.rodadas).toHaveLength(1);
  });

  it('resumo quebrado ou que é pasta: a frase de cada caso', () => {
    const pasta = pastaTemporaria();
    const caminho = caminhoDoResumo(pasta);
    fs.mkdirSync(caminho, { recursive: true });
    expect(lerResumoDaPasta(pasta)).toEqual({ ok: false, erro: ERRO_SEM_RESUMO });
    fs.rmSync(caminho, { recursive: true });
    fs.writeFileSync(caminho, '{"versao":');
    expect(lerResumoDaPasta(pasta)).toEqual({ ok: false, erro: ERRO_RESUMO_QUEBRADO });
  });
});
