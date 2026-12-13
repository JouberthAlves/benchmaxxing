import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const CSS = readFileSync(path.resolve(import.meta.dirname, 'RelatorioPdf.css'), 'utf8');

/** As regras do CSS: seletores (um por item) → corpo. */
function regras(css: string): { seletores: string[]; corpo: string }[] {
  const semComentario = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...semComentario.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    seletores: (m[1] ?? '').split(',').map((s) => s.trim()),
    corpo: m[2] ?? '',
  }));
}

function quebraEm(seletor: string): boolean {
  return regras(CSS).some((r) => r.seletores.includes(seletor) && /overflow-wrap:\s*anywhere/.test(r.corpo));
}

describe('RelatorioPdf.css (v0.13.0: texto longo sem espaço não passa da folha A4)', () => {
  it('quebra o texto livre da pessoa: nome da rodada, condições, resumo, modelo e histórico', () => {
    for (const s of ['.rel-geral-texto', '.rel-bloco p', '.rel-condicoes dd', '.rel-modelo', '.rel-historico td:not(.rel-num)']) {
      expect(quebraEm(s), s).toBe(true);
    }
  });

  it('não quebra a nota grande nem os números (o "7.161" fica inteiro)', () => {
    const numeroQuebra = (s: string) => s === '.relatorio' || (s.includes('rel-num') && !s.includes(':not('));
    expect(regras(CSS).some((r) => /overflow-wrap/.test(r.corpo) && r.seletores.some(numeroQuebra))).toBe(false);
    expect(quebraEm('.rel-geral-num')).toBe(false);
  });
});
