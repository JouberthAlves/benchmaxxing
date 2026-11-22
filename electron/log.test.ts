import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { criarLog, descreverErro, LIMITE_LOG_BYTES, limparCaminhos } from './log';

const pastas: string[] = [];

afterEach(() => {
  for (const pasta of pastas.splice(0)) fs.rmSync(pasta, { recursive: true, force: true });
});

describe('log', () => {
  it('troca a pasta do usuário por ~ (barra normal ou invertida, qualquer caixa)', () => {
    const home = 'C:\\Users\\fulano';
    expect(limparCaminhos('falhou em C:\\Users\\fulano\\AppData\\x.db', home)).toBe('falhou em ~\\AppData\\x.db');
    expect(limparCaminhos('c:/users/FULANO/AppData', home)).toBe('~/AppData');
    expect(limparCaminhos('nada aqui', '')).toBe('nada aqui');
  });

  it('descreve o erro numa linha, sem a pilha', () => {
    expect(descreverErro(new TypeError('linha 1\nlinha 2'))).toBe('TypeError: linha 1 linha 2');
    expect(descreverErro('texto')).toBe('texto');
  });

  it('escreve uma linha por evento e recomeça o arquivo passado o limite', () => {
    const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'benchmaxxing-log-'));
    pastas.push(pasta);
    const arquivo = path.join(pasta, 'logs', 'main.log');
    const registrar = criarLog(arquivo, pasta);

    registrar('app iniciado');
    registrar(`banco falhou em ${path.join(pasta, 'dados')}`, new Error('disco cheio'));
    const linhas = fs.readFileSync(arquivo, 'utf8').trimEnd().split('\n');
    expect(linhas).toHaveLength(2);
    expect(linhas[0]).toMatch(/^\d{4}-\d{2}-\d{2}T\S+Z app iniciado$/);
    expect(linhas[1]).toContain(`banco falhou em ~${path.sep}dados | Error: disco cheio`);

    fs.writeFileSync(arquivo, 'x'.repeat(LIMITE_LOG_BYTES + 1));
    registrar('depois do limite');
    // Ancorada na data ISO: com `\S+` no começo, os 'x' de antes (sem espaço até a data) também casariam.
    const conteudo = fs.readFileSync(arquivo, 'utf8');
    expect(conteudo).toMatch(/^\d{4}-\d{2}-\d{2}T\S+Z depois do limite\n$/);
    expect(conteudo).not.toContain('x');
  });
});
