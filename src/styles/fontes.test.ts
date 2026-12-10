import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * O japonês dos temas (v0.10.0) vem de fatias do Fontsource (styles/fontes.css), cada uma com o
 * unicode-range limitado ao que o app usa. Caractere japonês novo nos temas sem a fatia dele cairia
 * na fonte do sistema: este teste avisa.
 */

const PASTA = import.meta.dirname;
const FONTES = readFileSync(path.join(PASTA, 'fontes.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

interface Face {
  familia: string;
  arquivo: string;
  faixas: [number, number][];
}

function faces(): Face[] {
  return [...FONTES.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(([, corpo = '']) => {
    const familia = /font-family:\s*'([^']+)'/.exec(corpo)?.[1] ?? '';
    const arquivo = /url\('([^']+)'\)/.exec(corpo)?.[1] ?? '';
    const faixas = (/unicode-range:\s*([^;]+);/.exec(corpo)?.[1] ?? '').split(',').map((f) => {
      const [de = '', ate = de] = f.trim().replace(/^U\+/i, '').split('-');
      return [parseInt(de, 16), parseInt(ate, 16)] as [number, number];
    });
    return { familia, arquivo, faixas };
  });
}

/** Os caracteres japoneses (kana e ideogramas) que os temas mostram. */
function japonesDosTemas(): string[] {
  const pastaTema = path.join(PASTA, '..', 'components', 'tema');
  const textos = [
    readFileSync(path.join(PASTA, 'temas.css'), 'utf8'),
    ...readdirSync(pastaTema)
      .filter((f) => f.endsWith('.tsx') && !f.includes('.test.'))
      .map((f) => readFileSync(path.join(pastaTema, f), 'utf8')),
  ];
  return [...new Set(textos.join('').match(/[぀-ヿ一-鿿]/g) ?? [])];
}

describe('fontes japonesas dos temas (v0.10.0)', () => {
  it('cada arquivo citado existe no Fontsource', () => {
    for (const { arquivo } of faces()) expect(existsSync(path.resolve(PASTA, arquivo)), arquivo).toBe(true);
  });

  it('todo caractere japonês dos temas tem uma fatia que o cobre', () => {
    const lista = faces();
    const chars = japonesDosTemas();
    expect(chars.length).toBeGreaterThan(0);
    for (const c of chars) {
      const cp = c.codePointAt(0) ?? 0;
      const coberto = lista.some((f) => f.faixas.some(([de, ate]) => cp >= de && cp <= ate));
      expect(coberto, `${c} (U+${cp.toString(16).toUpperCase()})`).toBe(true);
    }
  });
});
